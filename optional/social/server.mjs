import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { WebSocketServer } from '../app/resources/app/node_modules/ws/wrapper.mjs';
import { SocialEngine } from './engine.mjs';

const root = path.dirname(fileURLToPath(import.meta.url));
const read = name => JSON.parse(fs.readFileSync(path.resolve(root, name), 'utf8').replace(/^\uFEFF/, ''));
const settings = read('settings.json');
const secretFile = path.join(root, 'secret.json');
if (!fs.existsSync(secretFile)) fs.writeFileSync(secretFile, JSON.stringify({ token: randomBytes(32).toString('hex') }), { flag: 'wx' });
const { token } = read('secret.json');
const origin = `http://127.0.0.1:${settings.port}`;
const peers = new Map();
const log = msg => fs.appendFileSync(path.join(root, 'social.log'), `${new Date().toISOString()} ${msg}\n`);
const engine = new SocialEngine({ settings,
  send(id, frame) { const ws = peers.get(id); if (ws?.readyState === 1) ws.send(JSON.stringify(frame)); },
  audioBusy(id) {
    try {
      const state = read(settings.peers.find(p => p.id === id).voiceStatus);
      return Date.now() - Date.parse(state.updatedAt) < 15000 && ['synthesizing', 'playing'].includes(state.state);
    } catch { return false; }
  },
});
const authorized = supplied => typeof supplied === 'string' && /^[a-f0-9]{64}$/.test(supplied) && timingSafeEqual(Buffer.from(supplied), Buffer.from(token));
function json(res, status, data) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(JSON.stringify(data));
}
const server = http.createServer(async (req, res) => {
  try {
    if (req.headers.host !== `127.0.0.1:${settings.port}`) return json(res, 403, { error: 'Invalid host' });
    const url = new URL(req.url, origin);
    if (req.method === 'GET' && url.pathname === '/') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'content-security-policy': "default-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'", 'x-content-type-options': 'nosniff' });
      return res.end(fs.readFileSync(path.join(root, 'control.html'), 'utf8').replace('__TOKEN__', token));
    }
    if (req.method === 'GET' && url.pathname === '/health') return json(res, 200, { service: 'coopanion-social', pid: process.pid });
    if (!authorized(req.headers['x-social-token']) || (req.headers.origin && req.headers.origin !== origin)) return json(res, 403, { error: 'Forbidden' });
    if (req.method === 'GET' && url.pathname === '/status') return json(res, 200, { ...engine.snapshot(), settings });
    if (req.method !== 'POST') return json(res, 404, { error: 'Not found' });
    let raw = '';
    for await (const chunk of req) { raw += chunk; if (raw.length > 4096) { json(res, 413, { error: 'Too large' }); return; } }
    const body = JSON.parse(raw || '{}');
    if (url.pathname === '/command') {
      const pair = body.pair;
      if (pair !== undefined && (!Array.isArray(pair) || pair.length !== 2 || pair[0] === pair[1] || !pair.every(id => settings.peers.some(p => p.id === id)))) throw Error('请选择两位不同的桌宠');
      engine.command(String(body.action), String(body.topic || ''), pair);
      log(`command ${body.action}`);
    }
    else if (url.pathname === '/settings') {
      for (const key of ['enabled', 'autoChat', 'reactToTouch']) if (typeof body[key] === 'boolean') settings[key] = body[key];
      if (Number.isInteger(body.maxTurns)) settings.maxTurns = Math.max(2, Math.min(6, body.maxTurns));
      if (Number.isInteger(body.intervalSeconds)) settings.intervalSeconds = Math.max(120, Math.min(3600, body.intervalSeconds));
      fs.writeFileSync(path.join(root, 'settings.json'), JSON.stringify(settings, null, 2));
      if (!settings.enabled) engine.stop('双人互动已关闭');
    } else return json(res, 404, { error: 'Not found' });
    json(res, 200, { ok: true, ...engine.snapshot() });
  } catch (err) { json(res, 400, { error: err.message }); }
});
const wss = new WebSocketServer({ noServer: true, maxPayload: 16384 });
server.on('upgrade', (req, socket, head) => {
  const url = new URL(req.url, origin), id = url.searchParams.get('id');
  if (url.pathname !== '/peer' || !authorized(url.searchParams.get('token')) || !settings.peers.some(p => p.id === id) || req.headers.origin) { socket.destroy(); return; }
  wss.handleUpgrade(req, socket, head, ws => {
    peers.get(id)?.close();
    peers.set(id, ws);
    log(`connected ${id}`);
    ws.on('message', data => {
      if (peers.get(id) !== ws) return;
      try {
        const m = JSON.parse(String(data));
        if (m.t === 'state') engine.update(id, m.state);
        else if (m.t === 'complete') engine.complete(id, m);
        else if (m.t === 'ask-peer') engine.ask(id, m);
        else if (m.t === 'cancel-ask-peer') engine.cancelQuestion(id, m.id);
        else if (m.t === 'human') engine.human(id);
        else if (m.t === 'touch') engine.touch(id, m.kind);
      } catch (err) { log(`frame-error ${id} ${err.message}`); }
    });
    ws.on('error', err => log(`socket-error ${id} ${err.message}`));
    ws.on('close', () => { if (peers.get(id) === ws) { peers.delete(id); engine.disconnect(id); log(`disconnected ${id}`); } });
  });
});
const timer = setInterval(() => {
  try { engine.tick(); } catch (err) { engine.stop(`互动出错：${err.message}`); log(`tick-error ${err.message}`); }
}, 500);
server.on('error', err => { clearInterval(timer); if (err.code !== 'EADDRINUSE') log(`server-error ${err.message}`); process.exit(err.code === 'EADDRINUSE' ? 0 : 1); });
server.listen(settings.port, '127.0.0.1', () => { log('started'); fs.writeFileSync(path.join(root, 'server.pid'), String(process.pid)); });
function close() { engine.stop(); clearInterval(timer); for (const ws of peers.values()) ws.terminate(); server.close(() => process.exit(0)); }
process.on('SIGINT', close);
process.on('SIGTERM', close);

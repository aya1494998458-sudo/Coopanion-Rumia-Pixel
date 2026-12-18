import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { once } from 'node:events';
import { WebSocketServer } from '../app/resources/app/node_modules/ws/wrapper.mjs';
import { createSocialClient } from '../app/resources/app/node_modules/cortico-world-desktop-pet/src/social-client.mjs';
const until = async fn => { const end = Date.now() + 6000; while (!fn()) { if (Date.now() > end) throw Error('Timed out'); await new Promise(r => setTimeout(r, 20)); } };

test('real WebSocket client delivers a distinct peer event, completes once and relays motion', async () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'coopanion-social-'));
  const wss = new WebSocketServer({ host: '127.0.0.1', port: 0 });
  await once(wss, 'listening');
  fs.writeFileSync(path.join(folder, 'settings.json'), JSON.stringify({ port: wss.address().port, peers: [{ id: 'test', petPort: 1234 }] }));
  fs.writeFileSync(path.join(folder, 'secret.json'), JSON.stringify({ token: 'test-secret' }));
  const frames = [], orders = [], prompts = [];
  const connected = once(wss, 'connection');
  let client;
  try {
    client = createSocialClient({ port: 1234, settingsDir: folder, state: () => ({ busy: false, paused: false }),
      prompt: async text => { prompts.push(text); return true; }, order: m => orders.push(m) });
    client.page({ visible: true, typing: false });
    const [ws, req] = await connected;
    assert.ok(req.url.includes('id=test')); assert.ok(req.url.includes('token=test-secret'));
    ws.on('message', raw => frames.push(JSON.parse(String(raw))));
    ws.send(JSON.stringify({ t: 'prompt', id: 'r1', peer: '同伴', text: '一起喝茶吗？' }));
    await until(() => prompts.length === 1);
    assert.match(prompts[0], /不是用户/);
    client.said('好呀！'); client.ended(); client.ended();
    await until(() => frames.some(f => f.t === 'complete'));
    assert.deepEqual(frames.find(f => f.t === 'complete'), { t: 'complete', id: 'r1', text: '好呀！', failed: false });
    assert.equal(frames.filter(f => f.t === 'complete').length, 1);
    ws.send(JSON.stringify({ t: 'motion', x: 600, facing: -1 }));
    await until(() => orders.some(m => m.t === 'social-motion'));
    client.human(); await until(() => frames.some(f => f.t === 'human'));
    assert.ok(orders.some(m => m.t === 'social-cancel'));
    client.page({ visible: true, typing: true });
    ws.send(JSON.stringify({ t: 'prompt', id: 'r2', peer: '同伴', text: '再聊一句' }));
    await until(() => frames.some(f => f.id === 'r2'));
    assert.equal(frames.find(f => f.id === 'r2').failed, true); assert.equal(prompts.length, 1);
  } finally {
    client?.stop(); for (const ws of wss.clients) ws.terminate(); await new Promise(r => wss.close(r));
    fs.rmSync(folder, { recursive: true, force: true });
  }
});

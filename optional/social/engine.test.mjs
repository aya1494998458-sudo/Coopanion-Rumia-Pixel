import test from 'node:test';
import assert from 'node:assert/strict';
import { SocialEngine } from './engine.mjs';

function fixture() {
  let now = 100000, audio = false;
  const frames = [], settings = { enabled: true, autoChat: false, reactToTouch: true, maxTurns: 4, intervalSeconds: 300, peers: [{ id: 'a' }, { id: 'b' }] };
  const engine = new SocialEngine({ settings, now: () => now, audioBusy: () => audio, send: (id, m) => frames.push({ peer: id, ...m }) });
  const state = { visible: true, x: 400, width: 100, screen: { x: 0, y: 0, w: 1920, h: 1080 } };
  function refresh() { for (const id of ['a', 'b']) engine.update(id, { ...state, ...engine.peers.get(id)?.state }); }
  refresh();
  return { engine, frames, settings, refresh, advance(ms) { now += ms; refresh(); }, audio(value) { audio = value; } };
}
test('four bounded turns, no overlapping voice, no replay or unsolicited relay', () => {
  const f = fixture(), e = f.engine;
  e.command('chat', '下午茶');
  for (let i = 0; i < 4; i++) {
    e.tick(); const r = e.session.request;
    assert.equal(r.peer, i % 2 ? 'b' : 'a');
    e.complete(r.peer, { id: 'stale', text: '旧台词' }); assert.equal(r.done, false);
    e.complete(r.peer, { id: r.id, text: `第${i}句` });
    f.advance(2100); f.audio(true); e.tick(); assert.equal(e.session.request.id, r.id);
    f.audio(false); e.tick();
  }
  assert.equal(e.session, null);
  assert.equal(f.frames.filter(m => m.t === 'prompt').length, 4);
  f.advance(5000); e.tick(); assert.equal(e.session, null);
});
test('user input cancels future turns, obsolete completions cannot revive them', () => {
  const f = fixture(); f.engine.command('chat'); f.engine.tick(); const request = f.engine.session.request;
  f.engine.human('a'); f.engine.complete(request.peer, { id: request.id, text: '晚到的台词' }); f.engine.tick();
  assert.equal(f.engine.session, null);
  assert.ok(f.frames.some(m => m.t === 'cancel'));
});
test('typing, hidden peer, disconnection and different displays stop interaction', () => {
  for (const change of [{ typing: true }, { visible: false }, { screen: { x: 1920, y: 0, w: 1920, h: 1080 } }]) {
    const f = fixture(); f.engine.command('chase'); f.engine.peers.get('a').state = { ...f.engine.peers.get('a').state, ...change }; f.engine.tick();
    assert.equal(f.engine.motion, null);
  }
  const f = fixture(); f.engine.command('chat'); f.engine.disconnect('b'); assert.equal(f.engine.session, null);
});
test('touch waits for original response and is rate limited', () => {
  const f = fixture(), e = f.engine;
  e.touch('a', 'pet'); assert.equal(e.session.pair[0], 'b'); e.tick(); assert.equal(e.session.request, null);
  e.touch('a', 'poke'); assert.equal(e.session.topic.includes('摸'), true);
  f.advance(4000); e.peers.get('a').state.talking = true; e.tick(); assert.equal(e.session.request, null);
  e.peers.get('a').state.talking = false; e.tick(); const r = e.session.request;
  e.complete('b', { id: r.id, text: '也摸摸我嘛' }); f.advance(2100); e.tick(); assert.equal(e.session, null);
});
test('chase is finite, meeting faces inward, timeout and disabled settings stop loops', () => {
  const f = fixture(), e = f.engine;
  e.command('meet'); const moves = f.frames.filter(m => m.t === 'motion');
  assert.equal(moves.length, 2); assert.ok(moves[0].x < moves[1].x); assert.equal(moves[0].facing, 1); assert.equal(moves[1].facing, -1);
  e.command('chase'); e.tick(); f.advance(15000); e.tick(); assert.equal(e.motion, null);
  e.command('chat'); e.tick(); f.advance(121000); e.tick(); assert.equal(e.session, null);
  e.command('chat'); f.settings.enabled = false; e.tick(); assert.equal(e.session, null);
});
test('automatic chat respects cooldown, paused models and maximum turn count', () => {
  const f = fixture(), e = f.engine; f.settings.autoChat = true;
  f.advance(301000); e.peers.get('a').state.paused = true; e.tick(); assert.equal(e.session, null);
  e.peers.get('a').state.paused = false; e.tick(); assert.equal(e.session.left, 4);
  e.human(); f.advance(59000); e.tick(); assert.equal(e.session, null);
});
test('a busy requester can delegate one exact question and receives only its partner’s reply', () => {
  const f = fixture(), e = f.engine;
  e.peers.get('a').state.busy = true;
  e.peers.get('b').state.canAnswerQuestion = true;
  const question = '请问她今晚更想吃什么？只能在蛋糕和布丁中选。';
  e.ask('a', { id: 'q1', question });
  e.tick();
  assert.deepEqual(f.frames.find(m => m.t === 'prompt'), {
    t: 'prompt', id: 'q1', mode: 'question', peer: 'a', text: question,
  });
  e.complete('a', { id: 'q1', text: '不应转发的回复' });
  assert.ok(e.question);
  e.complete('b', { id: 'q1', text: '布丁。' });
  assert.deepEqual(f.frames.at(-1), { t: 'answer-result', id: 'q1', peer: 'b', answer: '布丁。' });
  assert.equal(e.question, null);
});
test('a delegated question reports interruption and ignores replies that arrive late', () => {
  const f = fixture(), e = f.engine;
  e.peers.get('b').state.canAnswerQuestion = true;
  e.ask('a', { id: 'q2', question: '要不要喝茶？' });
  e.tick();
  e.cancelQuestion('a', 'q2');
  assert.deepEqual(f.frames.at(-2), { t: 'cancel-question', id: 'q2', peer: 'b' });
  assert.match(f.frames.at(-1).error, /取消/);
  const frameCount = f.frames.length;
  e.complete('b', { id: 'q2', text: '要。' });
  assert.equal(f.frames.length, frameCount);
});
test('named messages and discussions reach the matching companion, and unknown names fail', () => {
  const f = fixture(), e = f.engine;
  f.settings.peers[1].aliases = ['小伙伴'];
  e.peers.get('b').state.canAnswerQuestion = true;
  e.ask('a', { id: 'unknown', kind: 'tell', recipient: '第三位', question: '晚上见。' });
  assert.match(f.frames.at(-1).error, /找不到/);
  for (const [kind, mode, content] of [
    ['tell', 'message', '我晚点回来。'],
    ['discuss', 'discussion', '我提议晚上喝红茶，你觉得呢？'],
  ]) {
    e.ask('a', { id: kind, kind, recipient: '小伙伴', question: content });
    e.tick();
    assert.deepEqual(f.frames.at(-1), { t: 'prompt', id: kind, mode, peer: 'a', text: content });
    e.complete('b', { id: kind, text: '好呀。' });
    assert.equal(f.frames.at(-1).answer, '好呀。');
  }
});
test('an unnamed request goes to the only online companion even with offline profiles', () => {
  const { engine, settings, frames } = fixture();
  settings.peers.push({ id: 'offline', name: '离线同伴' });
  engine.peers.get('b').state.canAnswerQuestion = true;
  engine.ask('a', { id: 'online-only', question: '一起喝茶吗？' });
  engine.tick();
  assert.equal(engine.question.target, 'b');
  assert.equal(frames.at(-1).t, 'prompt');
});
test('a selected pair can move and chat while a third pet stays online', () => {
  const f = fixture(), e = f.engine;
  f.settings.peers.push({ id: 'c', name: '琪露诺' });
  const state = e.peers.get('a').state;
  e.update('c', { ...state, x: 700, canAnswerQuestion: true, screen: { ...state.screen, w: 1919, h: 1040 } });
  e.command('meet', '', ['a', 'c']);
  assert.deepEqual(f.frames.filter(m => m.t === 'motion').map(m => m.peer), ['a', 'c']);
  e.command('chat', '打招呼', ['a', 'c']);
  e.disconnect('b');
  e.tick();
  assert.deepEqual(e.session.pair, ['a', 'c']);
  assert.ok(e.session.request);
  e.stop();
  e.peers.get('c').state.modelReady = false;
  e.ask('a', { id: 'needs-model', question: '你好？', recipient: '琪露诺' });
  assert.match(f.frames.at(-1).error, /配置聊天模型/);
  e.ask('a', { id: 'can-tell', kind: 'tell', question: '你好！', recipient: '琪露诺' });
  e.tick();
  assert.equal(f.frames.at(-1).mode, 'message');
});

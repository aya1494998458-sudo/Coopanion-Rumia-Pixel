import test from 'node:test';
import assert from 'node:assert/strict';
import { mountSocial } from '../app/resources/app/node_modules/cortico-world-desktop-pet/web/social.js';

test('body adapter walks within bounds, faces its partner, uses supported expressions and releases on cancel', () => {
  const saved = new Map(['window', 'innerWidth', 'innerHeight', 'addEventListener', 'setInterval', 'clearInterval'].map(k => [k, globalThis[k]]));
  let tick, pagehide;
  Object.assign(globalThis, { window: { screenX: 0, screenY: 0 }, innerWidth: 1920, innerHeight: 1080,
    addEventListener: (name, fn) => { if (name === 'pagehide') pagehide = fn; },
    setInterval: fn => { tick = fn; return 1; }, clearInterval() {} });
  const calls = [], frames = [], layout = { x: 400, y: 1070, box: { w: 100 }, mode: 'idle', facing: 1, moving: false, pressing: false };
  const body = Object.fromEntries(['walk', 'stopWalk', 'set', 'place', 'do'].map(k => [k, (...args) => calls.push([k, ...args])]));
  try {
    const adapter = mountSocial({ host: {}, layout: () => layout, body: () => body, words: () => new Map([['happy', {}]]),
      send: f => frames.push(f), hold: s => calls.push(['hold', s]), visible: () => true, active: () => ({ talking: false, typing: false, listening: false }) });
    adapter.order({ t: 'social-motion', x: 800, facing: -1, close: true, hold: 8 });
    assert.equal(calls.find(c => c[0] === 'walk')[1], 800);
    layout.x = 800; tick();
    assert.deepEqual(calls.find(c => c[0] === 'place'), ['place', 800, -1, 1070]);
    assert.deepEqual(calls.find(c => c[0] === 'do'), ['do', 'happy']);
    assert.equal(frames[0].t, 'social-state');
    adapter.order({ t: 'social-cancel' }); assert.ok(calls.some(c => c[0] === 'stopWalk'));
    adapter.order({ t: 'social-motion', x: -100, facing: 1 });
    assert.equal(calls.filter(c => c[0] === 'walk').at(-1)[1], 58);
    const count = calls.filter(c => c[0] === 'walk').length;
    layout.pressing = true; adapter.order({ t: 'social-motion', x: 500 });
    assert.equal(calls.filter(c => c[0] === 'walk').length, count);
    tick(); assert.equal(calls.at(-1)[0], 'set');
    pagehide();
  } finally { for (const [k, value] of saved) { if (value === undefined) delete globalThis[k]; else globalThis[k] = value; } }
});

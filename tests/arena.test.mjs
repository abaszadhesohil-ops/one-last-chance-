import test from 'node:test';
import assert from 'node:assert/strict';
import { Arena, noControls, FLOOR_Y } from '../www/js/game/arena.js';

const run = (a, s, c = [noControls(), noControls()]) => { for (let i = 0; i < s * 60; i++) a.step(1 / 60, c); };
const close = (a) => { run(a, 2.5); a.s.f[0].x = 400; a.s.f[1].x = 440; };

test('round starts after the countdown', () => { const a = new Arena(); assert.equal(a.s.phase, 'ready'); run(a, 2.5); assert.equal(a.s.phase, 'fight'); });
test('an attack in range hurts, one out of range does not', () => {
  const a = new Arena(); run(a, 2.5);
  a.step(1 / 60, [{ ...noControls(), attack: 1 }, noControls()]); assert.equal(a.s.f[1].hp, 100);
  run(a, 1); a.s.f[0].x = 400; a.s.f[1].x = 440;
  a.step(1 / 60, [{ ...noControls(), attack: 2 }, noControls()]); assert.equal(a.s.f[1].hp, 92);
});
test('a held counter is one press', () => {
  const a = new Arena(); close(a);
  run(a, 2, [{ ...noControls(), attack: 1 }, noControls()]); assert.equal(a.s.f[1].hp, 92);
});
test('dashing avoids damage', () => {
  const a = new Arena(); close(a);
  a.step(1 / 60, [noControls(), { ...noControls(), dash: 1 }]); a.s.f[1].x = 440;
  a.step(1 / 60, [{ ...noControls(), attack: 1 }, { ...noControls(), dash: 1 }]); assert.equal(a.s.f[1].hp, 100);
});
test('best of three ends the match, and rematch resets', () => {
  const a = new Arena(); let n = 0;
  for (let r = 0; r < 2; r++) {
    while (a.s.phase !== 'fight') run(a, 0.5);
    a.s.f[0].x = 400; a.s.f[1].x = 440; a.s.f[1].hp = 1;
    a.step(1 / 60, [{ ...noControls(), attack: ++n }, noControls()]);
    assert.equal(a.s.f[0].wins, r + 1);
  }
  assert.equal(a.s.phase, 'match'); a.rematch(); assert.equal(a.s.f[0].wins, 0); assert.equal(a.s.phase, 'ready');
});
test('time out with equal health is a draw and the match goes on', () => {
  const a = new Arena(); run(a, 63); assert.equal(a.s.winner, -1); run(a, 3); assert.equal(a.s.round, 2);
});
test('fighters stay on the floor and inside the arena', () => {
  const a = new Arena(); run(a, 8, [{ ...noControls(), left: true }, { ...noControls(), right: true }]);
  assert.equal(a.s.f[0].x, 0); assert.equal(a.s.f[1].x, 938); for (const f of a.s.f) assert.equal(f.y, FLOOR_Y - 54);
});

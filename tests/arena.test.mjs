import test from 'node:test';
import assert from 'node:assert/strict';
import { Arena, noControls, FLOOR_Y, ULT_DMG } from '../www/js/game/arena.js';
import { AI, aiParams } from '../www/js/game/ai.js';
import { ARSENAL } from '../www/js/data/arsenal.js';
import { moveData } from '../www/js/game/arena.js';

const run = (a, s, c = [noControls(), noControls()]) => { for (let i = 0; i < s * 60; i++) a.step(1 / 60, c); };
const close = (a) => { run(a, 2.5); a.s.f[0].x = 400; a.s.f[1].x = 440; };
/** One press, then let the attack animation reach its active window. */
const hit = (a, ctrl, seconds = 0.3) => { a.step(1 / 60, ctrl); run(a, seconds, ctrl); };

test('round starts after the countdown', () => { const a = new Arena(); assert.equal(a.s.phase, 'ready'); run(a, 2.5); assert.equal(a.s.phase, 'fight'); });
test('a punch in range hurts, one out of range does not', () => {
  const a = new Arena(); run(a, 2.5);
  a.step(1 / 60, [{ ...noControls(), punch: 1 }, noControls()]); run(a, 0.3); assert.equal(a.s.f[1].hp, 100);
  a.s.f[0].x = 400; a.s.f[1].x = 440;
  hit(a, [{ ...noControls(), punch: 2 }, noControls()]); assert.equal(a.s.f[1].hp, 92);
});
test('a held counter is one press', () => {
  const a = new Arena(); close(a);
  run(a, 2, [{ ...noControls(), punch: 1 }, noControls()]); assert.equal(a.s.f[1].hp, 92);
});
test('dashing avoids damage', () => {
  const a = new Arena(); close(a);
  a.step(1 / 60, [noControls(), { ...noControls(), dash: 1 }]); a.s.f[1].x = 440;
  hit(a, [{ ...noControls(), punch: 1 }, { ...noControls(), dash: 1 }]); assert.equal(a.s.f[1].hp, 100);
});
test('block reduces damage and a heavy attack shatters the guard', () => {
  const a = new Arena(); close(a);
  const blk = { ...noControls(), blockHeld: true };
  run(a, 0.3, [noControls(), blk]); // guard held: perfect window has passed
  hit(a, [{ ...noControls(), punch: 2 }, blk]);
  assert.equal(a.s.f[1].hp, 98); // 20% chip of 8
  const c = new Arena(); close(c);
  const blk3 = { ...noControls(), blockHeld: true };
  run(c, 0.3, [noControls(), blk3]);
  hit(c, [{ ...noControls(), heavy: 1 }, blk3]);
  assert.equal(c.s.f[1].hp, 96); // 2 chip
  assert.ok(c.s.f[1].hurt > 0.6, 'guard break stuns');
});
test('a perfect block stuns the attacker without damage', () => {
  const a = new Arena(); close(a);
  const ctrl = [{ ...noControls(), punch: 1 }, { ...noControls(), blockHeld: true }];
  a.step(1 / 60, ctrl); run(a, 0.1, ctrl); // block starts with the punch: inside the perfect window
  assert.equal(a.s.f[1].hp, 100);
  assert.ok(a.s.f[0].hurt > 0.25, 'attacker recoils');
});
test('grab beats block, punch does not', () => {
  const a = new Arena(); close(a);
  const blk = { ...noControls(), blockHeld: true };
  run(a, 0.3, [noControls(), blk]);
  hit(a, [{ ...noControls(), grab: 1 }, blk]);
  assert.ok(a.s.f[1].hp <= 88, 'grab deals full damage through the guard');
});
test('kick hits from further away than a punch', () => {
  const a = new Arena(); run(a, 2.5); a.s.f[0].x = 380; a.s.f[1].x = 468; // 88px apart: outside punch reach, inside kick reach
  hit(a, [{ ...noControls(), punch: 1 }, noControls()]);
  assert.equal(a.s.f[1].hp, 100);
  a.step(1 / 60, [{ ...noControls(), kick: 1 }, noControls()]); run(a, 0.4);
  assert.equal(a.s.f[1].hp, 90);
});
test('punch punch kick chains a named combo', () => {
  const a = new Arena(); close(a);
  let n = 0;
  const redo = () => { a.s.f[0].x = 400; a.s.f[1].x = 440; a.s.f[0].vx = 0; a.s.f[1].vx = 0; };
  redo(); hit(a, [{ ...noControls(), punch: ++n }, noControls()]);
  redo(); hit(a, [{ ...noControls(), punch: ++n }, noControls()]);
  redo(); hit(a, [{ ...noControls(), kick: 1 }, noControls()]);
  const combo = a.s.events.find((e) => e.type === 'combo');
  assert.ok(combo, 'combo event fired');
  assert.equal(combo.s, 'TRIPLE EDGE');
  assert.equal(a.s.f[0].chain, 3);
});
test('three of the same move resets the chain', () => {
  const a = new Arena(); close(a);
  let n = 0;
  const redo = () => { a.s.f[0].x = 400; a.s.f[1].x = 440; a.s.f[0].vx = 0; a.s.f[1].vx = 0; };
  redo(); hit(a, [{ ...noControls(), punch: ++n }, noControls()]);
  redo(); hit(a, [{ ...noControls(), punch: ++n }, noControls()]);
  redo(); hit(a, [{ ...noControls(), punch: ++n }, noControls()], 0.4);
  assert.equal(a.s.f[0].chain, 1);
});
test('the ultimate needs charge, bursts once and is reduced by blocking', () => {
  const a = new Arena(); close(a);
  a.step(1 / 60, [{ ...noControls(), ult: 1 }, noControls()]); run(a, 0.3);
  assert.equal(a.s.f[0].ultT, 0, 'no ultimate without charge');
  a.s.f[0].ult = 1;
  a.step(1 / 60, [{ ...noControls(), ult: 2 }, noControls()]);
  assert.ok(a.s.f[0].ultT > 0, 'cinematic started');
  assert.equal(a.s.f[1].hp, 100, 'no damage during windup');
  run(a, 1.2); // windup + burst
  assert.equal(a.s.f[1].hp, 100 - ULT_DMG);
  // blocked version
  const b = new Arena(); close(b);
  b.s.f[0].ult = 1;
  const blk = { ...noControls(), blockHeld: true };
  run(b, 0.3, [noControls(), blk]);
  b.step(1 / 60, [{ ...noControls(), ult: 1 }, blk]); run(b, 1.2, [noControls(), blk]);
  assert.equal(b.s.f[1].hp, 88, 'block reduces the ultimate to 12');
});
test('best of three ends the match, and rematch resets', () => {
  const a = new Arena(); let n = 0;
  for (let r = 0; r < 2; r++) {
    while (a.s.phase !== 'fight') run(a, 0.5);
    a.s.f[0].x = 400; a.s.f[1].x = 440; a.s.f[1].hp = 1;
    hit(a, [{ ...noControls(), punch: ++n }, noControls()], 0.2);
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
test('the AI returns valid monotonic controls on every difficulty', () => {
  for (const diff of ['easy', 'normal', 'hard', 'expert']) {
    const a = new Arena(); close(a);
    const ai = new AI(diff, 'rusher', 1);
    let prev = noControls(); let attacked = false;
    for (let i = 0; i < 600; i++) {
      // keep the rivals inside strike range so the decision to attack is always available
      if (Math.abs(a.s.f[1].x - a.s.f[0].x) > 70) { a.s.f[0].x = 400; a.s.f[1].x = 440; a.s.f[0].vx = 0; a.s.f[1].vx = 0; }
      const c = ai.controls(a.s, 1 / 60);
      for (const k of ['jump', 'punch', 'kick', 'heavy', 'dash', 'special', 'ult', 'grab']) assert.ok(c[k] >= prev[k], `${diff} ${k} monotonic`);
      if (c.punch > prev.punch || c.kick > prev.kick || c.heavy > prev.heavy || c.grab > prev.grab) attacked = true;
      prev = c;
      a.step(1 / 60, [noControls(), c]);
    }
    assert.ok(attacked, `${diff} AI attacks when in range`);
  }
});
test('an expert AI can win a full match against an idle player', () => {
  const a = new Arena(); const ai = new AI('expert', 'assassin', 1);
  for (let i = 0; i < 60 * 130 && a.s.phase !== 'match'; i++) a.step(1 / 60, [noControls(), ai.controls(a.s, 1 / 60)]);
  assert.equal(a.s.phase, 'match');
  assert.equal(a.s.f[1].wins, 2);
});
test('difficulty parameters scale', () => {
  const easy = aiParams('easy', 'rusher'), expert = aiParams('expert', 'rusher');
  assert.ok(expert.aggr > easy.aggr && expert.block > easy.block && expert.react < easy.react);
  const tank = aiParams('normal', 'tank'), rusher = aiParams('normal', 'rusher');
  assert.ok(tank.spacing > rusher.spacing && tank.block > rusher.block);
});
test('the eight added weapons have distinct heavy and special actions', () => {
  const ids = ['cyberkatana', 'infernoblade', 'voidreaper', 'quakehammer', 'pulsebow', 'frostspear', 'toxicclaws', 'plasmacannon'];
  assert.ok(ids.every((id) => ARSENAL.some((w) => w.id === id)), 'all requested weapons are selectable in the arsenal');
  for (const id of ids) {
    for (let trial = 0; trial < 100; trial++) {
      const heavy = new Arena({ weapons: [id, 'sword'] });
      close(heavy);
      const direction = trial % 2 ? -1 : 1;
      const ranged = moveData(heavy.s.f[0], 'heavy').ranged;
      const gap = ranged ? 70 + trial % 5 * 30 : 42 + trial % 4 * 3;
      heavy.s.f[0].x = direction > 0 ? 300 : 600;
      heavy.s.f[1].x = heavy.s.f[0].x + direction * gap;
      heavy.s.f[0].face = direction;
      heavy.s.f[1].face = -direction;
      const values = moveData(heavy.s.f[0], 'heavy');
      assert.ok(values.dmg > 0 && values.reach > 0 && values.cool > 0, `${id} heavy is configured`);
      hit(heavy, [{ ...noControls(), heavy: 1 }, noControls()], 1.5);
      assert.ok(heavy.s.f[1].hp < 100, `${id} heavy hits on trial ${trial + 1}`);

      const special = new Arena({ weapons: [id, 'sword'] });
      close(special);
      special.s.f[0].x = 400; special.s.f[1].x = trial % 2 ? 444 : 456;
      special.s.f[0].energy = 1;
      special.step(1 / 60, [{ ...noControls(), special: 1 }, noControls()]);
      assert.ok(special.s.f[0].energy < 1, `${id} special consumes energy on trial ${trial + 1}`);
      assert.ok(special.s.events.some((event) => event.type === 'special' && event.s === id), `${id} special event emitted`);
      assert.ok(special.s.shots.length > 0 || special.s.f[1].hp < 100 || special.s.f[1].pullT > 0, `${id} special has a combat effect`);
    }
  }
});

/** Headless gameplay tests: runs the compiled simulation in Node (run `npm run build` first). */
import test from 'node:test';
import assert from 'node:assert/strict';
const { World } = await import('../www/js/game/world.js');
const { input } = await import('../www/js/services/input.js');
const store = await import('../www/js/services/save.js');
const { awardXP, levelForXP, parseSave, resetSave } = store;
const DT = 1 / 60;

let held = new Set();
input.held = (a) => held.has(a);
function step(w, keys, taps) { held = new Set(keys); taps.forEach((a) => input.press(a)); input.step(); w.update(DT); }

const MOVES = [[['right'], []], [['right', 'jump'], ['jump']], [['right', 'jump'], []], [['right'], ['down']], [[], []], [['left'], []], [['left', 'jump'], ['jump']]];
const KEYS = ['p', 'L', 'time', 'leverOn', 'shards', 'coins', 'checkpoint', 'result', 'messageT', 'puzzleProgress', 'puzzleDone', 'puzzleTaken'];
const snap = (w) => structuredClone(Object.fromEntries(KEYS.map((k) => [k, w[k]])));
const load = (w, s) => Object.assign(w, structuredClone(s));

function progress(w) {
  const p = w.p, next = w.L.items.find((i) => i.kind === 'shard' && !i.got);
  const aim = next ? next.x - Math.abs(next.x - p.x) - Math.abs(next.y - p.y - 27) : p.x;
  let score = aim + w.shards * 3000 + (w.leverOn ? 3000 : 0) + (w.puzzleDone ? 3000 : 0) + w.puzzleProgress * 500;
  // Steer the search toward the next pad in the mural's order.
  const pz = w.L.puzzle;
  if (pz && !w.puzzleDone) {
    const want = pz.pads[pz.seq[w.puzzleProgress] ?? 0];
    if (want) score += 1500 - Math.min(1500, Math.abs(want.x - p.x));
  }
  return score;
}
/** Best-first search over inputs. Spikes, lasers, icicles and pits are live: only damage-free paths count. Enemies are removed. */
function solve(level) {
  resetSave();
  const w = new World({ mode: 'story', level });
  w.enemies = []; w.bossIntroPending = false;
  if (w.L.objective === 'hunt') w.L.objective = 'exit';
  const goal = w.L.objective === 'boss' ? w.L.arena.x : w.L.exitX;
  const open = [{ s: snap(w), score: 0 }], seen = new Set();
  let best = 0, nodes = 0;
  while (open.length && nodes < 90000) {
    let bi = 0; for (let i = 1; i < open.length; i++) if (open[i].score > open[bi].score) bi = i;
    const { s } = open.splice(bi, 1)[0];
    for (const [keys, taps] of MOVES) {
      load(w, s); nodes++;
      const hp = w.p.hp;
      const pad = w.L.puzzle && !w.puzzleDone ? w.L.puzzle.pads[w.L.puzzle.seq[w.puzzleProgress] ?? 0] : null;
      const use = !pad || Math.abs(pad.x - (w.p.x + 11)) < 46;
      for (let f = 0; f < 9; f++) step(w, keys, f === 0 ? [...taps, ...(use ? ['interact'] : [])] : []);
      if (w.p.hp < hp) continue; // fell
      if (w.puzzleProgress < s.puzzleProgress && !w.puzzleDone) continue; // wrong-seal resets are dead branches
      if (w.result?.won || (w.L.objective === 'boss' && w.p.x > goal)) return { ok: true, best: goal, goal };
      const p = w.p;
      const key = [p.x >> 3, p.y >> 3, p.jumps, p.onGround, Math.round(p.vx / 120), p.rope ? Math.round(p.rope.angle * 8) + ':' + Math.round(p.rope.vel * 3) : '', w.shards, w.leverOn, w.puzzleProgress, w.puzzleDone, p.slide > 0, Math.floor((w.time % 2.6) * 3)].join();
      if (seen.has(key)) continue;
      seen.add(key); best = Math.max(best, p.x);
      open.push({ s: snap(w), score: progress(w) });
    }
  }
  return { ok: false, best: Math.round(best), goal, segment: w.L.solids.filter((q) => Math.abs(q.x - best) < 300).map((q) => `${q.kind}@${q.x},${q.y},${q.w}x${q.h}`) };
}

for (let i = 0; i < 32; i++) test(`level ${i + 1} can be completed`, () => { const r = solve(i); assert.ok(r.ok, JSON.stringify(r)); });

for (let wi = 0; wi < 8; wi++) test(`boss ${wi + 1} attacks and can be defeated`, () => {
  resetSave();
  const w = new World({ mode: 'story', level: wi * 4 + 3 });
  w.startBoss();
  const used = new Set();
  for (let f = 0; f < 60 * 300 && !w.result; f++) {
    w.p.shield = 1;
    const b = w.boss; if (b.state === 'act') used.add(b.move);
    const d = b.x + b.w / 2 - w.p.x;
    // stand off until the boss has shown every move, then fight
    const fight = used.size >= Math.min(b.def.moves.length, 3) && f > 60 * 25;
    step(w, fight && Math.abs(d) > 50 ? [d > 0 ? 'right' : 'left'] : [], fight && f % 24 === 0 ? (Math.abs(b.y + b.h - 360) > 30 ? ['jump', 'attack'] : ['attack']) : fight && f % 24 === 2 ? ['special'] : []);
  }
  assert.ok(w.result?.won, `boss hp left ${w.boss.hp}`);
  assert.ok(used.size >= 2, 'boss used several attacks');
  assert.equal(store.save.unlocked, Math.min(32, wi * 4 + 5));
});

test('a boss damages an idle hero until game over', () => {
  resetSave(); const w = new World({ mode: 'story', level: 3 }); w.startBoss();
  for (let f = 0; f < 3600 && !w.result; f++) step(w, [], []);
  assert.equal(w.result?.won, false);
});
test('endless keeps generating and frees old objects', () => {
  resetSave(); const w = new World({ mode: 'endless', level: 0 });
  let peak = 0;
  for (let i = 1; i < 200; i++) { w.p.x = i * 400; w.p.y = -200; w.p.vy = 0; w.p.rope = null; w.p.ropeCd = 9; w.p.shield = 9; step(w, [], []); peak = Math.max(peak, w.L.solids.length); }
  assert.ok(peak < 80, `solids peaked at ${peak}`); assert.ok(w.score > 3000, `score ${w.score} ${w.result?.reason}`);
});
test('survival advances waves', () => {
  resetSave(); const w = new World({ mode: 'survival', level: 0 });
  for (let n = 0; n < 9; n++) { w.p.shield = 9; step(w, [], []); w.enemies = []; }
  step(w, [], []); assert.ok(w.wave >= 9); assert.ok(store.save.stats.waveBest >= 9);
});
test('zombie mode spawns undead waves and awards run XP', () => {
  resetSave();
  const w = new World({ mode: 'zombie', level: 0 });
  step(w, [], []);
  assert.equal(w.wave, 1);
  assert.ok(w.enemies.some((e) => e.kind === 'zombie'));
  assert.ok(w.enemies.every((e) => e.kind === 'zombie' || e.kind === 'shooter'));
  w.enemies = [];
  step(w, [], []);
  assert.equal(w.wave, 2);
  const previousXP = store.save.xp;
  w.finish(false, 'test');
  assert.ok(store.save.xp > previousXP);
  assert.equal(w.result?.score, 2);
});
test('story mode has eight readable enemy archetypes with distinct combat patterns', () => {
  const kinds = ['walker', 'jumper', 'shooter', 'flyer', 'zombie', 'brute', 'assassin', 'sniper'];
  const w = new World({ mode: 'story', level: 0 });
  w.enemies = [];
  for (const [i, kind] of kinds.entries()) w.spawn(kind, 120 + i * 70, 320);
  assert.deepEqual(w.enemies.map((e) => e.kind), kinds);
  assert.ok(w.enemies.find((e) => e.kind === 'brute').hp > w.enemies.find((e) => e.kind === 'walker').hp);
  assert.ok(w.enemies.find((e) => e.kind === 'assassin').w < w.enemies.find((e) => e.kind === 'walker').w);

  w.enemies = [];
  w.p.x = 500;
  w.spawn('assassin', 300, 320);
  w.enemies[0].t = 1.49;
  w.updateEnemies(DT);
  assert.ok(w.enemies[0].vx > 250, 'assassin commits to a visible, fast dash');

  w.enemies = [];
  w.spawn('sniper', 600, 320);
  w.enemies[0].t = 2.49;
  w.updateEnemies(DT);
  assert.ok(w.shots.some((s) => !s.friendly), 'sniper fires a dodgeable aimed shot after its windup');
});
test('attacking kills an enemy and rewards coins', () => {
  resetSave(); const w = new World({ mode: 'story', level: 0 });
  const e = w.enemies[0]; w.enemies = [e]; e.y = 320;
  for (let f = 0; f < 600 && w.enemies.length; f++) { w.p.shield = 9; w.p.x = e.x - 40; w.p.face = 1; step(w, [], f % 25 === 0 ? ['attack'] : []); }
  assert.equal(w.enemies.length, 0); assert.ok(w.coins >= 5); assert.equal(store.save.stats.kills, 1);
});
test('corrupted or hostile save data falls back safely', () => {
  for (const bad of [null, '', '{', '5', '[]', '{"coins":"lots","skins":7,"upgrades":null}']) {
    const s = parseSave(bad); assert.equal(s.coins, 0); assert.deepEqual(s.skins, ['classic']); assert.equal(s.upgrades.blade, 0);
  }
  const s = parseSave('{"version":1,"coins":50,"unlocked":999,"stars":{"0":3}}');
  assert.equal(s.coins, 50); assert.equal(s.unlocked, 32); assert.equal(s.stars['0'], 3); assert.equal(s.version, 3);
});
test('older saves migrate progression and level thresholds award skill points', () => {
  const migrated = parseSave('{"version":2,"coins":50,"xp":250,"skills":["momentum"]}');
  assert.equal(migrated.version, 3);
  assert.equal(migrated.coins, 50);
  assert.equal(migrated.xp, 250);
  assert.deepEqual(migrated.skills, ['momentum']);
  assert.equal(migrated.skillPoints, 0);

  resetSave();
  assert.equal(levelForXP(99), 1);
  assert.equal(awardXP(99), 0);
  assert.equal(awardXP(1), 1);
  assert.equal(store.save.skillPoints, 1);
  assert.equal(awardXP(-20), 0);
  assert.equal(store.save.xp, 100);
});

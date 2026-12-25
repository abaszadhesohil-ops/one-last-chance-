import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { FA } from '../www/js/i18n.js';
import { WORLDS, OBJECTIVE_TEXT } from '../www/js/data/worlds.js';
import { SKINS, SKILL_TREE, WEAPONS, UPGRADES, ABILITIES, ACHIEVEMENTS, DAILY_POOL, CHALLENGES } from '../www/js/data/items.js';

const missing = (keys) => keys.filter((k) => !FA[k]);
test('all game data has a Persian text', () => {
  const keys = [...WORLDS.flatMap((w) => [w.name, w.hint, w.boss.name, w.boss.title]), ...Object.values(OBJECTIVE_TEXT),
    ...SKINS.flatMap((s) => [s.name, s.perk]), ...SKILL_TREE.flatMap((s) => [s.name, s.desc]),
    ...WEAPONS.map((w) => w.name), ...[...UPGRADES, ...ABILITIES, ...ACHIEVEMENTS].flatMap((a) => [a.name, a.desc]),
    ...DAILY_POOL.map((d) => d.name), ...CHALLENGES.flatMap((c) => [c.name, c.desc])];
  assert.deepEqual(missing(keys), []);
});
test('the expanded skin roster has distinct selectable identities', () => {
  assert.ok(SKINS.length >= 20);
  assert.equal(new Set(SKINS.map((s) => s.id)).size, SKINS.length);
  assert.ok(SKINS.every((s) => s.body && s.outline && s.eye && s.motif));
});
test('every literal passed to tr() has a Persian text', () => {
  const files = readdirSync('src', { recursive: true }).filter((f) => f.endsWith('.ts'));
  const keys = files.flatMap((f) => [...readFileSync('src/' + f, 'utf8').matchAll(/\btr\('((?:[^'\\]|\\.)*)'[,)]/g)].map((m) => m[1].replaceAll("\\'", "'")));
  assert.ok(keys.length > 80);
  assert.deepEqual(missing(keys.filter((k) => !k.startsWith('privacy.'))), []);
});

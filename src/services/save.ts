/** Versioned local save with safe fallback for missing or corrupted data. */
import type { Stat, UpgradeId, AbilityId } from '../data/items.js';
export const SAVE_KEY = 'olc.save';
export const SAVE_VERSION = 3;

const defaults = () => ({
  version: SAVE_VERSION,
  xp: 0,
  skillPoints: 0,
  skills: [] as string[],
  unlocked: 1,
  stars: {} as Record<string, number>,
  secrets: [] as number[],
  coins: 0,
  skins: ['classic'], skin: 'classic', scarf: 'crimson',
  weapons: ['edge'], weapon: 'edge',
  abilities: ['shockwave'] as AbilityId[], ability: 'shockwave' as AbilityId,
  upgrades: { vitality: 0, blade: 0, dash: 0, energy: 0, magnet: 0 } as Record<UpgradeId, number>,
  // M2 arena: kit / weapon / arena selection and unlocks, wheel economy, combat trials
  kit: 'volt', arenaWeapon: 'sword', arena: 'training',
  kits: ['volt', 'ember'], arenaWeapons: ['sword'], arenas: ['training', 'dark'],
  spins: 1, spinDate: '',
  wheelLog: [] as { what: string; date: string }[],
  trialsWon: [] as string[],
  stats: { coins: 0, kills: 0, levels: 0, nohit: 0, bosses: 0, secrets: 0, airKills: 0, endlessBest: 0, waveBest: 0, challenges: 0, jumps: 0, stars: 0, arenaWins: 0, arenaLosses: 0, bestCombo: 0, ults: 0, perfects: 0, counters: 0, trials: 0, spins: 0, tourney: 0, bossrush: 0 } as Record<Stat, number>,
  claimed: [] as string[],
  challengesWon: [] as string[],
  daily: { date: '', base: {} as Record<string, number>, claimed: [] as string[] },
  settings: { master: 0.8, music: 0.6, sfx: 0.9, shake: true, vibrate: true, buttonScale: 1, touchSensitivity: 1, touchLayout: 'classic' as 'classic' | 'compact', lang: '', dmg: true, fxq: true, rivalWeapon: 'sword' },
});
export type SaveData = ReturnType<typeof defaults>;

/** Keeps only values whose type matches the default, so bad data cannot crash the game. */
function merge<T>(base: T, raw: unknown): T {
  if (Array.isArray(base)) {
    const sample = typeof (base[0] ?? '');
    return (Array.isArray(raw) ? raw.filter((v) => typeof v === sample || typeof v === 'number') : base) as T;
  }
  if (base && typeof base === 'object') {
    const src = (raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}) as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    const keys = Object.keys(base as object);
    if (!keys.length) { // open dictionaries: keep numeric entries only
      for (const [k, v] of Object.entries(src)) if (typeof v === 'number' && Number.isFinite(v)) out[k] = v;
      return out as T;
    }
    for (const k of keys) out[k] = merge((base as Record<string, unknown>)[k], src[k]);
    return out as T;
  }
  if (typeof raw !== typeof base || (typeof raw === 'number' && !Number.isFinite(raw))) return base;
  return raw as T;
}

export function parseSave(text: string | null): SaveData {
  try {
    const raw = JSON.parse(text ?? 'null') as Record<string, unknown> | null;
    if (raw && typeof raw['version'] === 'number' && raw['version'] < SAVE_VERSION) raw['version'] = SAVE_VERSION;
    const data = merge(defaults(), raw);
    data.version = SAVE_VERSION;
    data.unlocked = Math.min(32, Math.max(1, Math.floor(data.unlocked)));
    data.xp = Math.max(0, Math.floor(data.xp));
    data.skillPoints = Math.max(0, Math.floor(data.skillPoints));
    return data;
  } catch { return defaults(); }
}
function read(): string | null { try { return localStorage.getItem(SAVE_KEY); } catch { return null; } }
export let save: SaveData = parseSave(read());
export function persist(): void { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* storage unavailable */ } }
export function resetSave(): void { save = defaults(); persist(); }
export const totalStars = (): number => Object.values(save.stars).reduce((a, b) => a + b, 0);
export function addStat(stat: Stat, n = 1): void { save.stats[stat] += n; }
export function maxStat(stat: Stat, v: number): void { save.stats[stat] = Math.max(save.stats[stat], v); }

/** Level thresholds grow quadratically so early unlocks arrive quickly without capping progression. */
export const xpForLevel = (level: number): number => 100 * Math.max(0, level - 1) ** 2;
export const levelForXP = (xp: number): number => Math.floor(Math.sqrt(Math.max(0, xp) / 100)) + 1;
export function awardXP(amount: number): number {
  const earned = Math.max(0, Math.floor(Number.isFinite(amount) ? amount : 0));
  const before = levelForXP(save.xp);
  save.xp += earned;
  const levels = levelForXP(save.xp) - before;
  save.skillPoints += levels;
  persist();
  return levels;
}

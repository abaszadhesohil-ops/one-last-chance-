export interface Skin { id: string; name: string; price: number; body: string; outline: string; eye: string; perk: string; }
export const SKINS: Skin[] = [
  { id: 'classic', name: 'Crimson Classic', price: 0, body: '#05060a', outline: '#4f8eff', eye: '#ffffff', perk: 'The original hero' },
  { id: 'ronin', name: 'Neon Ronin', price: 1200, body: '#0b0620', outline: '#e879f9', eye: '#f0abfc', perk: '+10% move speed' },
  { id: 'frost', name: 'Frost Phantom', price: 1800, body: '#0c2740', outline: '#bae6fd', eye: '#a5f3fc', perk: 'No sliding on ice' },
  { id: 'ember', name: 'Ember Knight', price: 2400, body: '#2a0a05', outline: '#fb923c', eye: '#fde047', perk: '+20% attack damage' },
  { id: 'void', name: 'Void Walker', price: 3500, body: '#14052e', outline: '#8d4fff', eye: '#c4b5fd', perk: '+1 heart' },
];
export const SCARVES: Record<string, string> = { crimson: '#de3730', cobalt: '#0071f4', violet: '#8d4fff', solar: '#f8be00' };
export interface Weapon { id: string; name: string; price: number; dmg: number; range: number; cool: number; color: string; ranged?: boolean; }
export const WEAPONS: Weapon[] = [
  { id: 'edge', name: 'Plasma Edge', price: 0, dmg: 20, range: 56, cool: 0.34, color: '#7dd3fc' },
  { id: 'katana', name: 'Crimson Katana', price: 1500, dmg: 30, range: 64, cool: 0.34, color: '#f87171' },
  { id: 'spear', name: 'Thunder Spear', price: 2100, dmg: 30, range: 96, cool: 0.45, color: '#fde047' },
  { id: 'scythe', name: 'Void Scythe', price: 2600, dmg: 48, range: 78, cool: 0.52, color: '#c084fc' },
  { id: 'pistol', name: 'Pulse Pistol', price: 3200, dmg: 18, range: 30, cool: 0.3, color: '#67e8f9', ranged: true },
];
export type UpgradeId = 'vitality' | 'blade' | 'dash' | 'energy' | 'magnet';
export const UPGRADES: { id: UpgradeId; name: string; desc: string; base: number }[] = [
  { id: 'vitality', name: 'Vitality Core', desc: '+1 heart per rank (ranks 1, 3, 5)', base: 300 },
  { id: 'blade', name: 'Sharpened Steel', desc: '+10% attack damage per rank', base: 300 },
  { id: 'dash', name: 'Crimson Dash', desc: 'Faster dodge recharge per rank', base: 250 },
  { id: 'energy', name: 'Flow State', desc: 'Special charges faster per rank', base: 300 },
  { id: 'magnet', name: 'Coin Magnet', desc: 'Pull coins from farther per rank', base: 200 },
];
export const MAX_RANK = 5;
export const upgradeCost = (base: number, rank: number): number => base * (rank + 1);
export type AbilityId = 'shockwave' | 'blades' | 'shield';
export const ABILITIES: { id: AbilityId; name: string; desc: string; price: number }[] = [
  { id: 'shockwave', name: 'Shockwave', desc: 'Damage everything nearby', price: 0 },
  { id: 'blades', name: 'Blade Storm', desc: 'Throw a fan of blades', price: 1400 },
  { id: 'shield', name: 'Aegis', desc: '5 seconds of invulnerability', price: 2000 },
];
export type Stat = 'coins' | 'kills' | 'levels' | 'nohit' | 'bosses' | 'secrets' | 'airKills' | 'endlessBest' | 'waveBest' | 'challenges' | 'jumps' | 'stars' | 'arenaWins' | 'arenaLosses' | 'bestCombo' | 'ults' | 'perfects' | 'counters' | 'trials' | 'spins' | 'tourney' | 'bossrush';
export interface Achievement { id: string; name: string; desc: string; stat: Stat; goal: number; reward: number; }
export const ACHIEVEMENTS: Achievement[] = [
  ['first', 'First Step', 'Clear a level', 'levels', 1, 100], ['ten', 'Trailblazer', 'Clear 10 levels', 'levels', 10, 300],
  ['all', 'Zero Hour', 'Clear all 32 levels', 'levels', 32, 2000], ['boss1', 'Giant Slayer', 'Defeat a boss', 'bosses', 1, 200],
  ['boss8', 'Titanfall', 'Defeat 8 bosses', 'bosses', 8, 800], ['hunter', 'Hunter', 'Defeat 50 enemies', 'kills', 50, 250],
  ['air', 'Scarf Dancer', 'Defeat 15 enemies mid-air', 'airKills', 15, 300], ['nohit', 'Untouchable', 'Clear 5 levels unhurt', 'nohit', 5, 500],
  ['rich', 'Treasure Run', 'Collect 1000 coins', 'coins', 1000, 300], ['secret', 'Curious', 'Find 8 secrets', 'secrets', 8, 400],
  ['stars', 'Constellation', 'Earn 48 stars', 'stars', 48, 600], ['endless', 'Marathon', 'Run 1000 m in Endless', 'endlessBest', 1000, 400],
  ['wave', 'Last Stand', 'Reach wave 8 in Survival', 'waveBest', 8, 400], ['chal', 'Against the Clock', 'Win 4 challenges', 'challenges', 4, 500],
].map(([id, name, desc, stat, goal, reward]) => ({ id, name, desc, stat, goal, reward }) as Achievement);
export const DAILY_POOL: { id: string; name: string; stat: Stat; goal: number; reward: number }[] = [
  { id: 'dc', name: 'Collect 150 coins', stat: 'coins', goal: 150, reward: 200 },
  { id: 'dk', name: 'Defeat 20 enemies', stat: 'kills', goal: 20, reward: 250 },
  { id: 'dl', name: 'Clear 3 levels', stat: 'levels', goal: 3, reward: 300 },
  { id: 'dn', name: 'Clear 1 level unhurt', stat: 'nohit', goal: 1, reward: 300 },
  { id: 'dj', name: 'Jump 100 times', stat: 'jumps', goal: 100, reward: 150 },
  { id: 'da', name: 'Defeat 5 enemies mid-air', stat: 'airKills', goal: 5, reward: 250 },
];
export interface Challenge { id: string; name: string; desc: string; level: number; time: number; rule: 'time' | 'noattack' | 'nohit' | 'coins'; reward: number; }
export const CHALLENGES: Challenge[] = [
  { id: 'c1', name: 'Rooftop Sprint', desc: 'Finish 1-1 within 40 seconds', level: 0, time: 40, rule: 'time', reward: 200 },
  { id: 'c2', name: 'Pacifist', desc: 'Finish 2-1 without attacking', level: 4, time: 90, rule: 'noattack', reward: 300 },
  { id: 'c3', name: 'Glass Scarf', desc: 'Finish 3-1 with one heart', level: 8, time: 90, rule: 'nohit', reward: 400 },
  { id: 'c4', name: 'Gold Rush', desc: 'Finish 4-1 with 30 coins in 60 seconds', level: 12, time: 60, rule: 'coins', reward: 400 },
];

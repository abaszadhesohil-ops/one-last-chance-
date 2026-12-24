/** Campaign definition: 8 worlds x 4 levels. */
export type Mechanic = 'spring' | 'conveyor' | 'crumble' | 'sand' | 'water' | 'laser' | 'ice' | 'mixed';
export type Objective = 'exit' | 'shards' | 'lever' | 'symbols' | 'hunt' | 'boss';
export type Move = 'charge' | 'leap' | 'slam' | 'fan' | 'orb' | 'rain' | 'laser' | 'summon' | 'teleport' | 'spikes';
export interface BossDef { name: string; title: string; hp: number; color: string; glow: string; size: number; moves: Move[]; shape: number; phases?: number; }
export interface WorldDef { name: string; mechanic: Mechanic; hint: string; bg: string; tint: string; ground: string; edge: string; boss: BossDef; }

export const WORLDS: WorldDef[] = [
  { name: 'Peace Town', mechanic: 'spring', hint: 'Awnings launch you high.', bg: 'gameplay_hud', tint: 'rgba(40,160,120,0.10)', ground: '#26324a', edge: '#6ee7a8',
    boss: { name: 'BIG BRUISER', title: 'The town bully, upgraded', hp: 260, color: '#7c2d12', glow: '#fb923c', size: 1.0, moves: ['charge', 'leap'], shape: 0 } },
  { name: 'Robot Factory', mechanic: 'conveyor', hint: 'Conveyor belts push you.', bg: 'gameplay_hud', tint: 'rgba(120,70,20,0.38)', ground: '#33343d', edge: '#f8be00',
    boss: { name: 'FORGE TITAN', title: 'Foundry overseer', hp: 340, color: '#475569', glow: '#f8be00', size: 1.15, moves: ['slam', 'summon', 'charge'], shape: 1 } },
  { name: 'Dark Forest', mechanic: 'crumble', hint: 'Cracked branches crumble. Keep moving.', bg: 'story_mode_map', tint: 'rgba(4,40,30,0.70)', ground: '#13251c', edge: '#34d399',
    boss: { name: 'THORNMOTHER', title: 'Roots rise beneath you', hp: 400, color: '#14532d', glow: '#a3e635', size: 1.1, moves: ['spikes', 'fan', 'leap'], shape: 2 } },
  { name: 'Lost Desert', mechanic: 'sand', hint: 'Quicksand drags. Jump out. Wind gusts push.', bg: 'story_mode_map', tint: 'rgba(255,170,60,0.12)', ground: '#5b3a1e', edge: '#fcd34d',
    boss: { name: 'SAND PHARAOH', title: 'Keeper of the buried sun', hp: 460, color: '#92400e', glow: '#fde047', size: 1.05, moves: ['fan', 'summon', 'teleport', 'rain'], shape: 3 } },
  { name: 'Underwater City', mechanic: 'water', hint: 'Low gravity. Jump repeatedly to swim.', bg: 'night_city', tint: 'rgba(0,120,170,0.50)', ground: '#0f3a4d', edge: '#22d3ee',
    boss: { name: 'ABYSS MAW', title: 'Hunter of the drowned streets', hp: 520, color: '#155e75', glow: '#67e8f9', size: 1.25, moves: ['charge', 'orb', 'fan'], shape: 4 } },
  { name: 'Neon City', mechanic: 'laser', hint: 'Time your run between laser pulses.', bg: 'night_city', tint: 'rgba(120,20,160,0.14)', ground: '#1a1f30', edge: '#e879f9',
    boss: { name: 'NEON WRAITH', title: 'A glitch with a grudge', hp: 580, color: '#701a75', glow: '#f0abfc', size: 0.95, moves: ['teleport', 'laser', 'orb', 'charge'], shape: 5 } },
  { name: 'Ice Mountain', mechanic: 'ice', hint: 'Ice is slippery. Watch for icicles.', bg: 'story_mode_map', tint: 'rgba(120,190,255,0.62)', ground: '#31506b', edge: '#e0f2fe',
    boss: { name: 'FROST COLOSSUS', title: 'The mountain wakes', hp: 660, color: '#1e3a8a', glow: '#bae6fd', size: 1.35, moves: ['rain', 'slam', 'leap'], shape: 6 } },
  { name: 'ZERO Tower', mechanic: 'mixed', hint: 'Every trial at once.', bg: 'boss_introduction', tint: 'rgba(8,4,24,0.62)', ground: '#14102a', edge: '#8d4fff',
    boss: { name: 'ZERO PRIME', title: 'Your one last chance', hp: 900, color: '#1e1b4b', glow: '#c084fc', size: 1.4, moves: ['slam', 'laser', 'fan', 'teleport', 'rain', 'orb', 'summon', 'charge'], shape: 7, phases: 3 } },
];

export const LEVEL_COUNT = 32;
export const worldOf = (level: number): number => Math.floor(level / 4);
/** Level objectives: worlds 5–8 replace the lever/hunt slot with the three-seal puzzle. */
export const objectiveOf = (level: number): Objective => {
  const slot = level % 4;
  if (slot === 2 && worldOf(level) >= 4) return 'symbols';
  return (['exit', 'shards', slot === 2 ? 'lever' : 'hunt', 'boss'] as Objective[])[slot]!;
};
export const levelName = (level: number): string => `${worldOf(level) + 1}-${(level % 4) + 1}`;
export const OBJECTIVE_TEXT: Record<Objective, string> = {
  exit: 'Reach the exit portal', shards: 'Collect 3 data shards, then exit', lever: 'Pull the lever (USE) to open the exit',
  symbols: 'Puzzle: press the three seals in the mural\'s order',
  hunt: 'Defeat every red-marked enemy, then exit', boss: 'Defeat the boss',
};

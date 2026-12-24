/** Deterministic level construction. Every segment stays within the hero's jump reach. */
import { WORLDS, worldOf, objectiveOf, Mechanic, Objective } from '../data/worlds.js';

export const FLOOR = 360;
export type SolidKind = 'ground' | 'block' | 'conveyor' | 'ice' | 'crumble' | 'spring' | 'moving' | 'hidden' | 'gate';
export interface Solid { x: number; y: number; w: number; h: number; kind: SolidKind; dir?: number; t?: number; ox?: number; gone?: boolean; dx?: number; }
export interface Hazard { x: number; y: number; w: number; h: number; kind: 'spike' | 'laser' | 'icicle' | 'sand'; phase?: number; vy?: number; y0?: number; }
export interface Item { x: number; y: number; kind: 'coin' | 'shard' | 'gem' | 'heart' | 'checkpoint' | 'lever' | 'crate'; got?: boolean; }
export type EnemyKind = 'walker' | 'jumper' | 'shooter' | 'flyer' | 'zombie' | 'brute' | 'assassin' | 'sniper';
export interface Spawn { x: number; y: number; kind: EnemyKind; marked?: boolean; }
export interface Level {
  solids: Solid[]; hazards: Hazard[]; items: Item[]; spawns: Spawn[]; ropes: { x: number; y: number; len: number }[];
  length: number; exitX: number; objective: Objective; mechanic: Mechanic; arena?: { x: number; w: number };
  /** Seal puzzle: press the pads in the mural's order to open the exit gate. */
  puzzle?: { seq: number[]; pads: { x: number }[]; muralX: number };
}

export function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export type Segment = 'flat' | 'gap' | 'platforms' | 'slide' | 'wall' | 'rope' | 'moving' | 'spikes' | 'special';
export const SEGMENTS: Segment[] = ['flat', 'gap', 'platforms', 'slide', 'wall', 'rope', 'moving', 'spikes', 'special'];

export function emptyLevel(objective: Objective, mechanic: Mechanic): Level {
  return { solids: [], hazards: [], items: [], spawns: [], ropes: [], length: 0, exitX: 0, objective, mechanic };
}
const ground = (L: Level, x: number, w: number, kind: SolidKind = 'ground', extra: Partial<Solid> = {}) => { L.solids.push({ x, y: FLOOR, w, h: 200, kind, ...extra }); };
const coins = (L: Level, x: number, y: number, n: number, gap = 36) => { for (let i = 0; i < n; i++) L.items.push({ x: x + i * gap, y, kind: 'coin' }); };

/** Appends one segment at x and returns the new right edge. */
export function addSegment(L: Level, seg: Segment, x: number, r: () => number, difficulty: number): number {
  const enemy = (ex: number) => {
    const pool: EnemyKind[] = ['walker', 'walker', 'jumper', 'shooter', 'flyer', 'brute', 'assassin', 'sniper'];
    const kind = pool[Math.floor(r() * Math.min(pool.length, 2 + difficulty))]!;
    L.spawns.push({ x: ex, y: kind === 'flyer' ? FLOOR - 120 : FLOOR - 40, kind });
  };
  switch (seg) {
    case 'flat': { ground(L, x, 480); coins(L, x + 80, FLOOR - 30, 5); enemy(x + 340); if (difficulty > 3) enemy(x + 440); return x + 480; }
    case 'gap': { const g = 90 + Math.floor(r() * 50); ground(L, x, 160); coins(L, x + 170, FLOOR - 110, 3, g / 3); ground(L, x + 160 + g, 200); return x + 360 + g; }
    case 'platforms': {
      ground(L, x, 640);
      L.solids.push({ x: x + 100, y: FLOOR - 80, w: 110, h: 18, kind: 'block' }, { x: x + 290, y: FLOOR - 150, w: 110, h: 18, kind: 'block' }, { x: x + 470, y: FLOOR - 90, w: 100, h: 18, kind: 'block' });
      coins(L, x + 310, FLOOR - 185, 3); coins(L, x + 120, FLOOR - 112, 3);
      enemy(x + 420); return x + 640;
    }
    case 'slide': { // ceiling leaves 36px: stand is 54, slide is 30
      ground(L, x, 460);
      L.solids.push({ x: x + 170, y: FLOOR - 300, w: 120, h: 264, kind: 'block' });
      coins(L, x + 190, FLOOR - 18, 3); return x + 460;
    }
    case 'wall': { ground(L, x, 480); L.solids.push({ x: x + 200, y: FLOOR - 140, w: 80, h: 140, kind: 'block' }); coins(L, x + 214, FLOOR - 175, 2); return x + 480; }
    case 'rope': {
      ground(L, x, 160); L.ropes.push({ x: x + 320, y: 90, len: 200 }); coins(L, x + 260, FLOOR - 100, 4);
      ground(L, x + 480, 180); return x + 660;
    }
    case 'moving': {
      ground(L, x, 150); L.solids.push({ x: x + 210, ox: x + 210, y: FLOOR - 10, w: 100, h: 18, kind: 'moving', t: r() * 6 });
      coins(L, x + 240, FLOOR - 80, 3); ground(L, x + 450, 180); return x + 630;
    }
    case 'spikes': {
      ground(L, x, 440); L.hazards.push({ x: x + 180, y: FLOOR - 16, w: 70, h: 16, kind: 'spike' });
      coins(L, x + 185, FLOOR - 110, 3, 30); return x + 440;
    }
    case 'special': return addMechanic(L, L.mechanic, x, r, difficulty, enemy);
  }
}

function addMechanic(L: Level, m: Mechanic, x: number, r: () => number, difficulty: number, enemy: (x: number) => void): number {
  switch (m) {
    case 'spring':
      ground(L, x, 200); ground(L, x + 200, 70, 'spring'); ground(L, x + 270, 330);
      L.solids.push({ x: x + 330, y: FLOOR - 190, w: 150, h: 18, kind: 'block' }); coins(L, x + 345, FLOOR - 225, 4); return x + 600;
    case 'conveyor': ground(L, x, 120); ground(L, x + 120, 360, 'conveyor', { dir: r() < 0.5 ? -1 : 1 }); ground(L, x + 480, 100); coins(L, x + 180, FLOOR - 30, 6); enemy(x + 500); return x + 580;
    case 'crumble':
      ground(L, x, 140); for (let i = 0; i < 4; i++) L.solids.push({ x: x + 180 + i * 100, y: FLOOR, w: 74, h: 18, kind: 'crumble' });
      coins(L, x + 200, FLOOR - 50, 4, 100); ground(L, x + 610, 130); return x + 740;
    case 'sand': ground(L, x, 520); L.hazards.push({ x: x + 140, y: FLOOR - 14, w: 230, h: 14, kind: 'sand' }); coins(L, x + 170, FLOOR - 90, 5); enemy(x + 430); return x + 520;
    case 'water':
      ground(L, x, 180); ground(L, x + 500, 180); L.solids.push({ x: x + 290, y: FLOOR - 90, w: 90, h: 18, kind: 'block' });
      coins(L, x + 240, FLOOR - 160, 6, 40); L.spawns.push({ x: x + 560, y: FLOOR - 130, kind: 'flyer' }); return x + 680;
    case 'laser':
      ground(L, x, 560); for (let i = 0; i < 2 + (difficulty > 6 ? 1 : 0); i++) L.hazards.push({ x: x + 150 + i * 130, y: 0, w: 12, h: FLOOR, kind: 'laser', phase: i * 0.9 });
      coins(L, x + 180, FLOOR - 30, 4, 60); return x + 560;
    case 'ice':
      ground(L, x, 560, 'ice'); for (let i = 0; i < 3; i++) L.hazards.push({ x: x + 160 + i * 130, y: 40, w: 18, h: 40, kind: 'icicle', vy: 0, y0: 40 });
      coins(L, x + 100, FLOOR - 30, 6, 60); enemy(x + 480); return x + 560;
    case 'mixed': {
      const all: Mechanic[] = ['conveyor', 'crumble', 'laser', 'ice', 'spring'];
      return addMechanic(L, all[Math.floor(r() * all.length)]!, x, r, difficulty, enemy);
    }
  }
}

export function buildLevel(index: number): Level {
  const w = worldOf(index), objective = objectiveOf(index), mech = WORLDS[w]!.mechanic;
  const L = emptyLevel(objective, mech);
  const r = rng(1000 + index * 97);
  const difficulty = Math.min(8, w + (index % 4));
  ground(L, -200, 560);
  let x = 360;
  if (objective === 'boss') {
    x = addSegment(L, 'special', x, r, difficulty);
    L.spawns.length = 0;
    L.items.push({ x: x + 40, y: FLOOR, kind: 'checkpoint' }, { x: x + 90, y: FLOOR - 30, kind: 'heart' });
    ground(L, x, 1100);
    L.solids.push({ x: x + 260, y: FLOOR - 110, w: 120, h: 18, kind: 'block' }, { x: x + 700, y: FLOOR - 110, w: 120, h: 18, kind: 'block' });
    L.arena = { x: x + 140, w: 900 };
    L.length = x + 1100; L.exitX = x + 1000;
    return L;
  }
  // Each level draws a different segment order; the first always teaches the world mechanic.
  const pool: Segment[] = ['gap', 'platforms', 'slide', 'wall', 'rope', 'moving', 'spikes', 'flat'];
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [pool[i], pool[j]] = [pool[j]!, pool[i]!]; }
  const count = 6 + (index % 4) + Math.floor(w / 3);
  const plan: Segment[] = ['flat', 'special'];
  for (let i = 0; plan.length < count; i++) plan.push(i % 4 === 3 ? 'special' : pool[i % pool.length]!);
  const starts: number[] = [];
  plan.forEach((seg, i) => {
    if (i === Math.floor(plan.length / 2)) { ground(L, x, 160); L.items.push({ x: x + 60, y: FLOOR, kind: 'checkpoint' }, { x: x + 110, y: FLOOR - 30, kind: 'heart' }); x += 160; }
    starts.push(x);
    x = addSegment(L, seg, x, r, difficulty);
  });
  ground(L, x, 700);
  // Secret: invisible ledge high above a random segment, reached by double jump.
  const sx = starts[1 + Math.floor(r() * (starts.length - 1))]! + 20;
  L.solids.push({ x: sx, y: FLOOR - 130, w: 70, h: 14, kind: 'hidden' });
  L.items.push({ x: sx + 35, y: FLOOR - 165, kind: 'gem' });
  L.items.push({ x: starts[0]! + 440, y: FLOOR - 16, kind: 'crate' });
  if (objective === 'shards') [1, Math.floor(starts.length / 2), starts.length - 1].forEach((i) => L.items.push({ x: starts[i]! + 90, y: FLOOR - 55, kind: 'shard' }));
  if (objective === 'lever') { L.items.push({ x: x + 90, y: FLOOR, kind: 'lever' }); L.solids.push({ x: x + 330, y: 0, w: 30, h: FLOOR, kind: 'gate' }); }
  if (objective === 'hunt') {
    for (const i of [0, 2, starts.length - 1]) L.spawns.push({ x: starts[i]! + 100, y: FLOOR - 40, kind: 'walker', marked: true });
  }
  L.exitX = x + 480; L.length = x + 700;
  if (objective === 'symbols') {
    // Three floor pads before the exit gate; the mural at the level start shows the order.
    L.puzzle = {
      seq: [0, 1, 2].sort(() => r() - 0.5),
      pads: [{ x: x + 60 }, { x: x + 190 }, { x: x + 320 }],
      muralX: starts[0]! + 60,
    };
    L.solids.push({ x: x + 420, y: 0, w: 30, h: FLOOR, kind: 'gate' });
  }
  return L;
}

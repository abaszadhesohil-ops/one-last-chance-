/** Arena arsenal: every combat weapon has its own heavy attack, ability and feel.
 *  Story-mode weapons (data/items.ts) stay untouched — this table drives the 1V1 arena and LAN. */
export type HeavyKind = 'combo' | 'smash' | 'flame' | 'chain' | 'laser' | 'wave'
  | 'katana' | 'inferno' | 'reaper' | 'quake' | 'bow' | 'frost' | 'toxic' | 'plasma';
export type AbilityKind = 'bolt' | 'eruption' | 'spear' | 'slashvoid' | 'beam' | 'bladeWave'
  | 'overdrive' | 'fireburst' | 'voidpull' | 'quake' | 'arrowFan' | 'frostNova' | 'venom' | 'plasmaField';

export interface ArenaWeapon {
  id: string;
  name: string;
  color: string;
  price: number;
  desc: string;
  strength: string;
  weakness: string;
  heavyName: string;
  abilityName: string;
  art?: string;
  heavy: HeavyKind;      // heavy-button behavior (unique per weapon)
  ability: AbilityKind;  // SPECIAL button behavior (energy cost)
  dmg: number;           // heavy damage (multiplier applied on the heavy move table)
  reach: number;         // heavy reach in world units
  cool: number;          // heavy cooldown
  abDmg: number;         // ability damage
  ranged?: boolean;      // ranged heavy attacks
  heavyTiming?: [number, number, number]; // total, active start and active end in seconds
  projectileSpeed?: number;
  specialWindup?: number;
}

export const ARSENAL: ArenaWeapon[] = [
  {
    id: 'sword', name: 'KNIGHT SWORD', color: '#9ad0ff', price: 0,
    desc: 'Balanced slash combo — the classic blade.',
    strength: 'Balanced reach and recovery', weakness: 'No extreme advantage',
    heavyName: 'Measured slash', abilityName: 'Arc bolt',
    heavy: 'combo', ability: 'bolt', dmg: 1, reach: 66, cool: 0.5, abDmg: 22,
  },
  {
    id: 'axe', name: 'BATTLE AXE', color: '#d6b28a', price: 700,
    desc: 'Slow overhead smash that shatters guards.',
    strength: 'High guard pressure', weakness: 'Slow recovery',
    heavyName: 'Overhead smash', abilityName: 'Eruption',
    heavy: 'smash', ability: 'eruption', dmg: 1.5, reach: 62, cool: 0.85, abDmg: 26,
  },
  {
    id: 'firesword', name: 'FIRE SWORD', color: '#ff7a4d', price: 1200,
    desc: 'Ignited blade — heavies hurl a flame wave.',
    strength: 'Ranged pressure', weakness: 'Predictable projectile',
    heavyName: 'Flame wave', abilityName: 'Fire burst',
    heavy: 'flame', ability: 'eruption', dmg: 1.15, reach: 64, cool: 0.62, abDmg: 24, ranged: true,
  },
  {
    id: 'electricsword', name: 'ELECTRIC SWORD', color: '#ffe66d', price: 1200,
    desc: 'Rapid chain stabs that stun on hit.',
    strength: 'Fast stun chains', weakness: 'Reduced heavy damage',
    heavyName: 'Chain thrust', abilityName: 'Chain lightning',
    heavy: 'chain', ability: 'bolt', dmg: 0.8, reach: 60, cool: 0.34, abDmg: 20,
  },
  {
    id: 'laser', name: 'LASER GUN', color: '#67f7d4', price: 2000,
    desc: 'Ranged beam — hold them off, punished up close.',
    strength: 'Long-range beam', weakness: 'Weak at point-blank range',
    heavyName: 'Laser shot', abilityName: 'Piercing beam',
    heavy: 'laser', ability: 'beam', dmg: 0.9, reach: 999, cool: 0.72, abDmg: 18, ranged: true,
  },
  {
    id: 'energyblade', name: 'ENERGY BLADE', color: '#8d6bff', price: 2600,
    desc: 'Pure plasma — heavies launch crescent waves.',
    strength: 'Wide projectile pressure', weakness: 'Longer recovery',
    heavyName: 'Crescent wave', abilityName: 'Blade wave',
    heavy: 'wave', ability: 'bladeWave', dmg: 1.25, reach: 68, cool: 0.68, abDmg: 24, ranged: true,
  },
  {
    id: 'cyberkatana', name: 'CYBER KATANA', color: '#37d5ff', price: 900,
    desc: 'Three fast cuts; the special sends a readable mid-range crescent.',
    strength: 'Quick pressure and a mid-range wave', weakness: 'Moderate damage; the wave can be guarded',
    heavy: 'katana', ability: 'bladeWave', dmg: 1.02, reach: 78, cool: 0.56, abDmg: 20,
    heavyName: 'Triple cyber cut', abilityName: 'Crescent wave', heavyTiming: [0.42, 0.12, 0.29],
    art: '01_cyber_katana_blue.webp',
  },
  {
    id: 'infernoblade', name: 'INFERNO BLADE', color: '#ff5738', price: 1100,
    desc: 'A slow-starting flame slash followed by a short fire-control burst.',
    strength: 'Controls the space ahead', weakness: 'Slow startup and recovery',
    heavy: 'inferno', ability: 'fireburst', dmg: 1.08, reach: 74, cool: 0.9, abDmg: 22, ranged: true,
    heavyName: 'Inferno slash', abilityName: 'Fire wave', heavyTiming: [0.72, 0.48, 0.59],
    projectileSpeed: 390, art: '02_inferno_blade_red.webp',
  },
  {
    id: 'voidreaper', name: 'VOID REAPER', color: '#bd72ff', price: 1400,
    desc: 'A sweeping scythe whose special tugs nearby foes a short distance.',
    strength: 'Wide sweep and brief spacing control', weakness: 'Low direct damage; pull does not stun',
    heavy: 'reaper', ability: 'voidpull', dmg: 0.88, reach: 82, cool: 0.76, abDmg: 12,
    heavyName: 'Reaper sweep', abilityName: 'Short void pull', heavyTiming: [0.62, 0.34, 0.48],
    art: '03_void_scythe_red.webp',
  },
  {
    id: 'quakehammer', name: 'QUAKE HAMMER', color: '#f5a642', price: 1500,
    desc: 'A warned vertical slam that breaks a guarding foe; special sends a floor wave.',
    strength: 'Strong guard break and ground pressure', weakness: 'Very slow; jump or dodge the warning',
    heavy: 'quake', ability: 'quake', dmg: 1.35, reach: 58, cool: 1.12, abDmg: 18,
    heavyName: 'Telegraphed ground slam', abilityName: 'Aftershock wave', heavyTiming: [0.82, 0.57, 0.69],
  },
  {
    id: 'pulsebow', name: 'PULSE BOW', color: '#68f2d2', price: 1300,
    desc: 'A visibly charged aimed arrow; the special releases a spread of three.',
    strength: 'Very long-range precision', weakness: 'Charge is interruptible; reduced blocked damage',
    heavy: 'bow', ability: 'arrowFan', dmg: 0.76, reach: 999, cool: 0.78, abDmg: 12, ranged: true,
    heavyName: 'Charged arrow', abilityName: 'Three-arrow spread', heavyTiming: [0.8, 0.49, 0.63],
    projectileSpeed: 570,
  },
  {
    id: 'frostspear', name: 'FROST SPEAR', color: '#8beaff', price: 1250,
    desc: 'Throws a short spear; its special chills without locking movement.',
    strength: 'Long-range slow and spacing control', weakness: 'Lower damage and moderate cooldown',
    heavy: 'frost', ability: 'frostNova', dmg: 0.78, reach: 999, cool: 0.72, abDmg: 12, ranged: true,
    heavyName: 'Thrown frost spear', abilityName: 'Chill wave', heavyTiming: [0.56, 0.29, 0.4],
    projectileSpeed: 390,
  },
  {
    id: 'toxicclaws', name: 'TOXIC CLAWS', color: '#a3e635', price: 1000,
    desc: 'A quick claw flurry and a small, short-lived damage-over-time cloud.',
    strength: 'Fast close-range pressure', weakness: 'Short reach; the cloud is avoidable',
    heavy: 'toxic', ability: 'venom', dmg: 0.82, reach: 56, cool: 0.48, abDmg: 5,
    heavyName: 'Twin-claw flurry', abilityName: 'Poison cloud', heavyTiming: [0.4, 0.16, 0.29],
  },
  {
    id: 'plasmacannon', name: 'PLASMA CANNON', color: '#ff79dc', price: 1700,
    desc: 'An interrupted-on-hit charged shot and a telegraphed straight beam.',
    strength: 'High long-range payoff', weakness: 'Slow charge with a clear dodge window',
    heavy: 'plasma', ability: 'plasmaField', dmg: 0.94, reach: 999, cool: 1.0, abDmg: 24, ranged: true,
    heavyName: 'Charged plasma shot', abilityName: 'Telegraphed beam', heavyTiming: [0.84, 0.52, 0.68],
    projectileSpeed: 1200, specialWindup: 0.42,
  },
];

export const arenaWeapon = (id: string): ArenaWeapon => ARSENAL.find((w) => w.id === id) ?? ARSENAL[0]!;

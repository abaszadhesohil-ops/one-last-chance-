/** Arena arsenal: every combat weapon has its own heavy attack, ability and feel.
 *  Story-mode weapons (data/items.ts) stay untouched — this table drives the 1V1 arena and LAN. */
export type HeavyKind = 'combo' | 'smash' | 'flame' | 'chain' | 'laser' | 'wave'
  | 'katana' | 'inferno' | 'reaper' | 'quake' | 'bow' | 'frost' | 'toxic' | 'plasma';
export type AbilityKind = 'bolt' | 'eruption' | 'spear' | 'slashvoid' | 'beam' | 'bladeWave'
  | 'overdrive' | 'fireburst' | 'voidrift' | 'quake' | 'arrowFan' | 'frostNova' | 'venom' | 'plasmaField';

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
    desc: 'A precision blade with a charged, forward-cutting special.',
    strength: 'Long precision cut', weakness: 'Needs accurate spacing',
    heavy: 'katana', ability: 'overdrive', dmg: 1.08, reach: 86, cool: 0.58, abDmg: 24,
    heavyName: 'Cyber draw', abilityName: 'Overdrive slash', art: '01_cyber_katana_blue.png',
  },
  {
    id: 'infernoblade', name: 'INFERNO BLADE', color: '#ff5738', price: 1100,
    desc: 'A burning cleaver that trades speed for a scorching sweep.',
    strength: 'Wide fire pressure', weakness: 'Slow and easy to evade',
    heavy: 'inferno', ability: 'fireburst', dmg: 1.22, reach: 74, cool: 0.72, abDmg: 28, ranged: true,
    heavyName: 'Inferno sweep', abilityName: 'Inferno burst', art: '02_inferno_blade_red.png',
  },
  {
    id: 'voidreaper', name: 'VOID REAPER', color: '#bd72ff', price: 1400,
    desc: 'A sweeping scythe with a risky short-range phase strike.',
    strength: 'Large close-range arc', weakness: 'Must commit up close',
    heavy: 'reaper', ability: 'voidrift', dmg: 1.3, reach: 82, cool: 0.76, abDmg: 26,
    heavyName: 'Reaper sweep', abilityName: 'Void rift', art: '03_void_scythe_red.png',
  },
  {
    id: 'quakehammer', name: 'QUAKE HAMMER', color: '#f5a642', price: 1500,
    desc: 'A slow seismic slam with strong close-range guard pressure.',
    strength: 'Powerful ground impact', weakness: 'Shortest reach and slowest windup',
    heavy: 'quake', ability: 'quake', dmg: 1.55, reach: 58, cool: 1.02, abDmg: 30,
    heavyName: 'Seismic slam', abilityName: 'Aftershock',
  },
  {
    id: 'pulsebow', name: 'PULSE BOW', color: '#68f2d2', price: 1300,
    desc: 'A fast energy arrow that rewards patient long-range aim.',
    strength: 'Fast, long-range shots', weakness: 'Low impact when blocked',
    heavy: 'bow', ability: 'arrowFan', dmg: 0.82, reach: 999, cool: 0.62, abDmg: 16, ranged: true,
    heavyName: 'Pulse arrow', abilityName: 'Arrow fan',
  },
  {
    id: 'frostspear', name: 'FROST SPEAR', color: '#8beaff', price: 1250,
    desc: 'A measured piercing thrust with a chilling projectile special.',
    strength: 'Reach and control', weakness: 'Lower movement pressure',
    heavy: 'frost', ability: 'frostNova', dmg: 1.05, reach: 88, cool: 0.68, abDmg: 20,
    heavyName: 'Glacier thrust', abilityName: 'Frost nova',
  },
  {
    id: 'toxicclaws', name: 'TOXIC CLAWS', color: '#a3e635', price: 1000,
    desc: 'Quick twin claws and a short-lived toxic spread.',
    strength: 'Quick close-range pressure', weakness: 'Very short reach',
    heavy: 'toxic', ability: 'venom', dmg: 0.94, reach: 56, cool: 0.42, abDmg: 18,
    heavyName: 'Venom flurry', abilityName: 'Toxic spread',
  },
  {
    id: 'plasmacannon', name: 'PLASMA CANNON', color: '#ff79dc', price: 1700,
    desc: 'A deliberate long-range cannon shot with a slow charged field.',
    strength: 'Very long-range damage', weakness: 'Slow and easy to read',
    heavy: 'plasma', ability: 'plasmaField', dmg: 1.1, reach: 999, cool: 0.9, abDmg: 26, ranged: true,
    heavyName: 'Charged plasma', abilityName: 'Plasma field',
  },
];

export const arenaWeapon = (id: string): ArenaWeapon => ARSENAL.find((w) => w.id === id) ?? ARSENAL[0]!;

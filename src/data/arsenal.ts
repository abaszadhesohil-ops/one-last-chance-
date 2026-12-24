/** Arena arsenal: every combat weapon has its own heavy attack, ability and feel.
 *  Story-mode weapons (data/items.ts) stay untouched — this table drives the 1V1 arena and LAN. */
export type HeavyKind = 'combo' | 'smash' | 'flame' | 'chain' | 'laser' | 'wave';
export type AbilityKind = 'bolt' | 'eruption' | 'spear' | 'slashvoid' | 'beam' | 'bladeWave';

export interface ArenaWeapon {
  id: string;
  name: string;
  color: string;
  price: number;
  desc: string;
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
    heavy: 'combo', ability: 'bolt', dmg: 1, reach: 66, cool: 0.5, abDmg: 22,
  },
  {
    id: 'axe', name: 'BATTLE AXE', color: '#d6b28a', price: 700,
    desc: 'Slow overhead smash that shatters guards.',
    heavy: 'smash', ability: 'eruption', dmg: 1.5, reach: 62, cool: 0.85, abDmg: 26,
  },
  {
    id: 'firesword', name: 'FIRE SWORD', color: '#ff7a4d', price: 1200,
    desc: 'Ignited blade — heavies hurl a flame wave.',
    heavy: 'flame', ability: 'eruption', dmg: 1.15, reach: 64, cool: 0.62, abDmg: 24, ranged: true,
  },
  {
    id: 'electricsword', name: 'ELECTRIC SWORD', color: '#ffe66d', price: 1200,
    desc: 'Rapid chain stabs that stun on hit.',
    heavy: 'chain', ability: 'bolt', dmg: 0.8, reach: 60, cool: 0.34, abDmg: 20,
  },
  {
    id: 'laser', name: 'LASER GUN', color: '#67f7d4', price: 2000,
    desc: 'Ranged beam — hold them off, punished up close.',
    heavy: 'laser', ability: 'beam', dmg: 0.9, reach: 999, cool: 0.72, abDmg: 18, ranged: true,
  },
  {
    id: 'energyblade', name: 'ENERGY BLADE', color: '#8d6bff', price: 2600,
    desc: 'Pure plasma — heavies launch crescent waves.',
    heavy: 'wave', ability: 'bladeWave', dmg: 1.25, reach: 68, cool: 0.68, abDmg: 24, ranged: true,
  },
];

export const arenaWeapon = (id: string): ArenaWeapon => ARSENAL.find((w) => w.id === id) ?? ARSENAL[0]!;

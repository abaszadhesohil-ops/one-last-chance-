/** Fighter catalog: the four BATCH_1_V4 stickmen as playable kits.
 *  Each kit changes real simulation values (speed, reach, damage, defence) — styles are not cosmetic. */
import { CharId } from '../game/sprites.js';

export type KitId = CharId | 'base';

export interface FighterDef {
  id: KitId;
  name: string;
  element: 'VOLT' | 'EMBER' | 'FROST' | 'WRAITH';
  color: string;      // UI + aura color (design tokens: volt gold, ember crimson, frost cyan, wraith purple)
  desc: string;
  perk: string;
  price: number;      // unlocked with coins or the Lucky Wheel
  /** Simulation multipliers applied to the fighter's own move table (1 = neutral). */
  stats: { speed: number; reach: number; dmg: number; defence: number; };
}

export const FIGHTERS: FighterDef[] = [
  {
    id: 'volt', name: 'VOLT', element: 'VOLT' as const, color: '#FFBA38',
    desc: 'Storm runner with twin energy daggers.',
    perk: '+14% move speed, faster dashes',
    price: 0,
    stats: { speed: 1.14, reach: 0.94, dmg: 0.95, defence: 1 },
  },
  {
    id: 'ember', name: 'EMBER', element: 'EMBER' as const, color: '#FF544C',
    desc: 'Fire brawler — burning fists, fearless pressure.',
    perk: '+15% damage, flame knockback',
    price: 0,
    stats: { speed: 1, reach: 0.97, dmg: 1.15, defence: 1.05 },
  },
  {
    id: 'frost', name: 'FROST', element: 'FROST' as const, color: '#49D7F4',
    desc: 'Ice knight with a crystalline spear.',
    perk: '+16% reach, sturdy guard',
    price: 900,
    stats: { speed: 0.95, reach: 1.16, dmg: 1.02, defence: 1.18 },
  },
  {
    id: 'wraith', name: 'WRAITH', element: 'WRAITH' as const, color: '#B388FF',
    desc: 'Shadow reaper — blinks through the arena.',
    perk: 'Blinks through space, resists stun',
    price: 1500,
    stats: { speed: 1.06, reach: 1.04, dmg: 0.98, defence: 1.06 },
  },
];

/** Neutral kit: exactly the pre-M2 balance. Used by bare simulations (tests) and as a safe fallback. */
export const BASE_KIT: FighterDef = {
  id: 'base', name: 'NEUTRAL', element: 'VOLT', color: '#4f8eff', desc: '', perk: '', price: 0,
  stats: { speed: 1, reach: 1, dmg: 1, defence: 1 },
};

export const fighterDef = (id: string): FighterDef => FIGHTERS.find((f) => f.id === id) ?? BASE_KIT;
/** Ability sheet per kit: [signature (ULT), weapon ability (SPECIAL), mobility (DASH)]. */
export const KIT_ANIMS: Record<CharId, { ult: string; special: string; dash: string }> = {
  volt: { ult: 'storm_breaker', special: 'chain_lightning', dash: 'flash_step' },
  ember: { ult: 'phoenix_burst', special: 'flame_wave', dash: 'flame_dash' },
  frost: { ult: 'blizzard_prison', special: 'ice_spear', dash: 'frost_slide' },
  wraith: { ult: 'eclipse_field', special: 'void_slash', dash: 'shadow_blink' },
};

/** The eight arenas. Each def carries its palette, backdrop renderer id, weather and platform layout,
 *  so simulation and rendering stay in sync from one source (lobby sends the id on the wire). */
export interface Platform { x: number; y: number; w: number; }
export interface ArenaDef {
  id: string;
  name: string;
  desc: string;
  color: string;       // UI accent
  sky: [string, string];       // backdrop gradient (top → horizon)
  floor: [string, string];     // slab body / edge glow
  light: string;       // key light tint over fighters
  weather: 'none' | 'rain' | 'snow' | 'embers' | 'sparks' | 'dust';
  props: 'torches' | 'pillars' | 'crystals' | 'neon' | 'none' | 'pillars+skull' | 'servers' | 'arena';
  platforms: Platform[];
  price: number;       // 0 = free
}

export const CLASSIC_PLATFORMS: Platform[] = [{ x: 140, y: 270, w: 170 }, { x: 650, y: 270, w: 170 }, { x: 395, y: 185, w: 170 }];
export const TWIN_PLATFORMS: Platform[] = [{ x: 90, y: 265, w: 200 }, { x: 670, y: 265, w: 200 }];
export const STAIR_PLATFORMS: Platform[] = [{ x: 60, y: 300, w: 150 }, { x: 405, y: 240, w: 150 }, { x: 750, y: 300, w: 150 }];

export const ARENAS: ArenaDef[] = [
  {
    id: 'training', name: 'TRAINING ARENA', desc: 'Sun-washed dojo plates. Learn the fundamentals.',
    color: '#9ad0ff', sky: ['#1c2a4a', '#3b5bb5'], floor: ['#22304a', '#7fb2ff'], light: '#ffffff',
    weather: 'none', props: 'none', platforms: CLASSIC_PLATFORMS, price: 0,
  },
  {
    id: 'dark', name: 'DARK ARENA', desc: 'Obsidian floor, one cold moon, no mercy.',
    color: '#B388FF', sky: ['#05060d', '#171a2e'], floor: ['#111319', '#8d6bff'], light: '#a5a8c8',
    weather: 'dust', props: 'pillars', platforms: CLASSIC_PLATFORMS, price: 0,
  },
  {
    id: 'fire', name: 'FIRE ARENA', desc: 'Slag floor and torches that never die.',
    color: '#FF544C', sky: ['#1b0505', '#7a1d10'], floor: ['#2a0e0a', '#ff7a4d'], light: '#ffb49a',
    weather: 'embers', props: 'torches', platforms: CLASSIC_PLATFORMS, price: 400,
  },
  {
    id: 'ice', name: 'ICE ARENA', desc: 'Glacier glass. Breath turns to crystal.',
    color: '#49D7F4', sky: ['#061627', '#1d5d7a'], floor: ['#0d2c40', '#9be8ff'], light: '#d7f4ff',
    weather: 'snow', props: 'crystals', platforms: TWIN_PLATFORMS, price: 400,
  },
  {
    id: 'electric', name: 'ELECTRIC ARENA', desc: 'Storm coils above — every round is charged.',
    color: '#FFBA38', sky: ['#0d0a1e', '#33277a'], floor: ['#161230', '#ffe66d'], light: '#fff2c4',
    weather: 'sparks', props: 'pillars', platforms: STAIR_PLATFORMS, price: 800,
  },
  {
    id: 'future', name: 'FUTURISTIC ARENA', desc: 'Server halls and hard light walkways.',
    color: '#67f7d4', sky: ['#03111a', '#0b3a4a'], floor: ['#082430', '#4de0c8'], light: '#baffec',
    weather: 'none', props: 'servers', platforms: TWIN_PLATFORMS, price: 800,
  },
  {
    id: 'under', name: 'UNDERGROUND ARENA', desc: 'The pit. Chains, dust, roaring crowd.',
    color: '#d6b28a', sky: ['#120c08', '#3a2a18'], floor: ['#1c140c', '#d6b28a'], light: '#e8d2ae',
    weather: 'dust', props: 'pillars+skull', platforms: STAIR_PLATFORMS, price: 1200,
  },
  {
    id: 'boss', name: 'FINAL BOSS ARENA', desc: 'Where LAST CHANCE was forged. Crimson eclipse.',
    color: '#ff3b6b', sky: ['#0a0208', '#4a0a1e'], floor: ['#1a060f', '#ff3b6b'], light: '#ffc4d4',
    weather: 'embers', props: 'arena', platforms: CLASSIC_PLATFORMS, price: 2000,
  },
];

export const arenaDef = (id: string): ArenaDef => ARENAS.find((a) => a.id === id) ?? ARENAS[0]!;

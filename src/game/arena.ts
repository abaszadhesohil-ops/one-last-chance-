/** Two-player arena duel. Pure simulation (no DOM): the host runs it and sends state to the guest,
 *  or the local AI drives fighter 2. Fighter kit: punch, kick, heavy (weapon), grab, block, dash,
 *  weapon ability (special), ultimate. M2 adds BATCH_1_V4 fighter kits, the arena arsenal,
 *  projectiles, the counter window and per-arena platform layouts. */
import { fighterDef, KitId } from '../data/fighters.js';
import { arenaWeapon } from '../data/arsenal.js';
import { Platform, CLASSIC_PLATFORMS } from '../data/arenas.js';

export const ARENA_W = 960, FLOOR_Y = 360, ROUNDS_TO_WIN = 2, ROUND_TIME = 60;
const W = 22, H = 54;

export interface Controls {
  left: boolean; right: boolean; jumpHeld: boolean; blockHeld: boolean;
  jump: number; punch: number; kick: number; heavy: number; dash: number; special: number; ult: number; grab: number;
}
export const noControls = (): Controls => ({ left: false, right: false, jumpHeld: false, blockHeld: false, jump: 0, punch: 0, kick: 0, heavy: 0, dash: 0, special: 0, ult: 0, grab: 0 });

export type Move = 'none' | 'punch' | 'kick' | 'heavy' | 'air' | 'grab' | 'special' | 'ult';
export type Atk = Exclude<Move, 'none' | 'ult' | 'special'>;
export interface Fighter {
  x: number; y: number; vx: number; vy: number; face: number; hp: number; energy: number; wins: number;
  ground: boolean; jumps: number; attack: number; cool: number; comboT: number;
  dash: number; dashCd: number; hurt: number; invuln: number; anim: number;
  move: Move; hitDone: boolean; chain: number; hist: Move[]; comboT2: number;
  blocking: boolean; guard: number; ult: number; ultT: number; bestCombo: number;
  char: KitId; weapon: string; counter: number; slow: number; slowT: number; pullDir: number; pullT: number;
}
export type FxType = 'hit' | 'big' | 'jump' | 'land' | 'dash' | 'special' | 'ko' | 'swing'
  | 'block' | 'perfect' | 'break' | 'grab' | 'ult' | 'ultready' | 'combo' | 'throw' | 'counter' | 'shot';
export interface FxEvent { type: FxType; x: number; y: number; p: number; n?: number; s?: string; }
export type Phase = 'ready' | 'fight' | 'round' | 'match';
export interface ArenaShot {
  x: number; y: number; vx: number; vy: number; r: number; dmg: number; owner: 0 | 1; kind: string; color: string; life: number; stun: number;
  windup?: number; slow?: number; slowT?: number; tickT?: number;
}
export interface ArenaState {
  f: [Fighter, Fighter]; phase: Phase; t: number; clock: number; round: number; winner: number; events: FxEvent[]; shots: ArenaShot[];
}

export interface ArenaConfig { kits?: [KitId, KitId]; weapons?: [string, string]; platforms?: Platform[]; }

/** Attack data: damage, forward reach, cooldown, total animation, active hit window, knockback, hurt time. */
const MV = {
  punch: { dmg: 8, reach: 58, cool: 0.24, atk: 0.18, a0: 0.05, a1: 0.13, kx: 150, ky: -160, hurtT: 0.18 },
  kick: { dmg: 10, reach: 70, cool: 0.36, atk: 0.24, a0: 0.08, a1: 0.18, kx: 260, ky: -180, hurtT: 0.24 },
  heavy: { dmg: 18, reach: 62, cool: 0.78, atk: 0.46, a0: 0.24, a1: 0.36, kx: 430, ky: -380, hurtT: 0.34 },
  air: { dmg: 10, reach: 60, cool: 0.3, atk: 0.22, a0: 0.05, a1: 0.15, kx: 180, ky: -140, hurtT: 0.2 },
  grab: { dmg: 12, reach: 46, cool: 1.0, atk: 0.3, a0: 0.08, a1: 0.16, kx: 520, ky: -300, hurtT: 0.3 },
} as const;
export const ULT_RADIUS = 200, ULT_DMG = 30, ULT_BLOCKED_DMG = 12, ULT_BURST_AT = 0.4;
const PERFECT_WINDOW = 0.14, COMBO_WINDOW = 0.8, COUNTER_WINDOW = 0.6, COUNTER_MULT = 1.5;

const comboName = (h: Move[]): string => {
  const [a, b, d] = h;
  if (a === 'punch' && b === 'punch' && d === 'kick') return 'TRIPLE EDGE';
  if (d === 'heavy') return 'GRAVE BREAKER';
  if (d === 'kick') return 'HEEL STORM';
  if (a === 'air') return 'SKY DANCE';
  if (d === 'grab') return 'IRON GRASP';
  return 'SHADOW RUSH';
};

const fighter = (i: number, char: KitId = 'base', weapon = 'sword', wins = 0): Fighter => ({
  x: i ? 740 : 198, y: FLOOR_Y - H, vx: 0, vy: 0, face: i ? -1 : 1, hp: 100, energy: 0, wins,
  ground: true, jumps: 0, attack: 0, cool: 0, comboT: 0, dash: 0, dashCd: 0, hurt: 0, invuln: 0, anim: 0,
  move: 'none', hitDone: false, chain: 0, hist: [], comboT2: 0, blocking: false, guard: 0, ult: 0, ultT: 0, bestCombo: 0,
  char, weapon, counter: 0, slow: 1, slowT: 0, pullDir: 0, pullT: 0,
});

/** Kit + weapon modifiers for one attack, including each weapon's readable timing window. */
export interface MoveVals { dmg: number; reach: number; cool: number; atk: number; a0: number; a1: number; kx: number; ky: number; hurtT: number; ranged: boolean; stun: number; }
export function moveData(f: Fighter, move: Atk): MoveVals {
  const m = MV[move], st = fighterDef(f.char).stats;
  const base: MoveVals = { ...m, dmg: Math.max(1, Math.round(m.dmg * st.dmg)), reach: Math.round(m.reach * st.reach), ranged: false, stun: 0 };
  if (move !== 'heavy') return base;
  const w = arenaWeapon(f.weapon);
  base.dmg = Math.max(1, Math.round(m.dmg * st.dmg * w.dmg));
  base.reach = Math.round(w.reach * (w.ranged ? 1 : st.reach));
  base.cool = Math.max(m.cool, w.cool);
  base.ranged = !!w.ranged;
  base.stun = w.heavy === 'chain' ? 0.32 : 0;
  if (w.heavyTiming) [base.atk, base.a0, base.a1] = w.heavyTiming;
  return base;
}

export class Arena {
  s: ArenaState;
  private plat: Platform[];
  private seen: [Controls, Controls] = [noControls(), noControls()];

  constructor(cfg: ArenaConfig = {}) {
    const kits = cfg.kits ?? ['base', 'base'], weapons = cfg.weapons ?? ['sword', 'sword'];
    this.plat = cfg.platforms ?? CLASSIC_PLATFORMS;
    this.s = { f: [fighter(0, kits[0], weapons[0]), fighter(1, kits[1], weapons[1])], phase: 'ready', t: 2.4, clock: ROUND_TIME, round: 1, winner: -1, events: [], shots: [] };
  }

  rematch(): void {
    const kits: [KitId, KitId] = [this.s.f[0].char, this.s.f[1].char];
    const weapons: [string, string] = [this.s.f[0].weapon, this.s.f[1].weapon];
    this.s = { f: [fighter(0, kits[0], weapons[0]), fighter(1, kits[1], weapons[1])], phase: 'ready', t: 2.4, clock: ROUND_TIME, round: 1, winner: -1, events: [], shots: [] };
    this.seen = [noControls(), noControls()];
  }

  step(dt: number, controls: [Controls, Controls]): void {
    const s = this.s;
    // Button presses are counters, so a tap is never lost between network packets.
    const pressed = controls.map((c, i) => {
      const old = this.seen[i]!;
      const p = {
        jump: c.jump > old.jump, punch: c.punch > old.punch, kick: c.kick > old.kick, heavy: c.heavy > old.heavy,
        dash: c.dash > old.dash, special: c.special > old.special, ult: c.ult > old.ult, grab: c.grab > old.grab,
      };
      this.seen[i] = { ...c };
      return p;
    });
    for (const f of s.f) {
      f.anim += dt; f.attack -= dt; f.cool -= dt; f.comboT -= dt; f.comboT2 -= dt; f.dashCd -= dt; f.hurt -= dt; f.invuln -= dt; f.guard -= dt; f.counter -= dt;
      f.slowT = Math.max(0, f.slowT - dt); if (f.slowT === 0) f.slow = 1;
      f.pullT = Math.max(0, f.pullT - dt);
      if (f.ultT > 0) this.ultStep(s, s.f.indexOf(f), dt);
    }
    this.stepShots(s, dt);
    if (s.phase !== 'fight') {
      for (let i = 0; i < 2; i++) this.physics(s.f[i]!, 0, false, false, dt, i);
      if (s.phase === 'match') return;
      s.t -= dt;
      if (s.t > 0) return;
      if (s.phase === 'ready') { s.phase = 'fight'; return; }
      s.round++; s.f = [fighter(0, s.f[0].char, s.f[0].weapon, s.f[0].wins), fighter(1, s.f[1].char, s.f[1].weapon, s.f[1].wins)]; s.phase = 'ready'; s.t = 2.4; s.clock = ROUND_TIME; s.winner = -1; s.shots = [];
      return;
    }
    s.clock -= dt;
    for (let i = 0; i < 2; i++) {
      const f = s.f[i]!, c = controls[i]!, p = pressed[i]!;
      f.energy = Math.min(1, f.energy + dt * 0.05);
      const busy = f.hurt > 0 || f.attack > 0 || f.ultT > 0;
      // Blocking: hold on the ground while not busy. A fresh block opens the perfect (parry) window.
      const wantBlock = c.blockHeld && f.ground && !busy && f.dash <= 0;
      if (wantBlock && !f.blocking) f.guard = PERFECT_WINDOW;
      f.blocking = wantBlock;
      const dir = busy || f.blocking ? 0 : (c.right ? 1 : 0) - (c.left ? 1 : 0);
      if (dir && f.dash <= 0) f.face = dir;
      if (!busy) {
        if (p.jump && (f.ground || f.jumps < 2)) { f.jumps = f.ground ? 1 : 2; f.vy = -620; f.ground = false; this.fx('jump', f.x + W / 2, f.y + H, i); }
        if (p.dash && f.dashCd <= 0) { f.dash = 0.2; f.dashCd = 0.9; f.invuln = Math.max(f.invuln, 0.2); f.blocking = false; this.fx('dash', f.x + W / 2, f.y + H / 2, i); }
        if (p.ult && f.ult >= 1 && f.ground) this.startUlt(i);
        if (p.special && f.energy >= 1) this.special(i);
        if (p.punch) f.ground ? this.startAttack(i, 'punch') : this.startAttack(i, 'air');
        if (p.kick) f.ground ? this.startAttack(i, 'kick') : this.startAttack(i, 'air');
        if (p.heavy && f.ground) this.startAttack(i, 'heavy');
        if (p.grab && f.ground) this.startAttack(i, 'grab');
      }
      this.physics(f, dir, c.jumpHeld, f.blocking, dt, i);
      if (f.attack > 0 && !f.hitDone) this.tryHit(i);
    }
    const [a, b] = s.f;
    const out = a.hp <= 0 || b.hp <= 0;
    if (out || s.clock <= 0) {
      s.winner = a.hp === b.hp ? -1 : a.hp > b.hp ? 0 : 1;
      if (s.winner >= 0) s.f[s.winner]!.wins++;
      if (out) for (let i = 0; i < 2; i++) if (s.f[i]!.hp <= 0) this.fx('ko', s.f[i]!.x + W / 2, s.f[i]!.y + H / 2, i);
      s.phase = s.f.some((f) => f.wins >= ROUNDS_TO_WIN) ? 'match' : 'round';
      s.t = 2.6;
    }
  }

  private physics(f: Fighter, dir: number, jumpHeld: boolean, blocking: boolean, dt: number, i: number): void {
    f.dash -= dt;
    const speed = 270 * fighterDef(f.char).stats.speed * f.slow;
    if (f.dash > 0) { f.vx = f.face * 620; f.vy = 0; }
    else if (f.pullT > 0) f.vx += (f.pullDir * 190 - f.vx) * Math.min(1, dt * 8);
    else if (f.hurt <= 0) {
      const top = blocking ? 60 : speed;
      f.vx += (dir * top - f.vx) * Math.min(1, dt * (f.ground ? 16 : 10));
    }
    if (f.dash <= 0) f.vy = Math.min(900, f.vy + 1800 * dt * (f.vy < 0 && !jumpHeld && f.hurt <= 0 ? 1.7 : 1));
    f.x = Math.max(0, Math.min(ARENA_W - W, f.x + f.vx * dt));
    const bottom = f.y + H, wasAir = !f.ground;
    f.y += f.vy * dt; f.ground = false;
    if (f.vy >= 0) {
      for (const p of this.plat) if (f.x + W > p.x && f.x < p.x + p.w && bottom <= p.y + 1 && f.y + H >= p.y) { f.y = p.y - H; f.vy = 0; f.ground = true; }
      if (f.y + H >= FLOOR_Y) { f.y = FLOOR_Y - H; f.vy = 0; f.ground = true; }
    }
    if (f.ground) { if (wasAir) this.fx('land', f.x + W / 2, f.y + H, i); f.jumps = 0; }
  }

  /** Starts an attack; the hit lands inside the active window (tryHit). */
  private startAttack(i: number, move: Atk): void {
    const f = this.s.f[i]!, m = moveData(f, move);
    if (f.cool > 0) return;
    f.move = move; f.attack = m.atk; f.cool = Math.max(f.cool, m.cool); f.hitDone = false;
    this.fx('swing', f.x + W / 2 + f.face * 20, f.y + 22, i, undefined, f.move === 'heavy' ? f.weapon : move);
  }

  private tryHit(i: number): void {
    const f = this.s.f[i]!;
    if (f.move === 'none' || f.move === 'ult' || f.move === 'special') return;
    const m = moveData(f, f.move);
    if (f.attack < m.atk - m.a1 || f.attack > m.atk - m.a0) return; // outside active window
    f.hitDone = true;
    const o = this.s.f[1 - i]!;
    // Ranged heavies (flame wave / laser / crescent wave) launch instead of striking.
    if (m.ranged && f.move === 'heavy') {
      const w = arenaWeapon(f.weapon);
      const kind = w.heavy === 'laser' || w.heavy === 'plasma' ? 'beam'
        : w.heavy === 'bow' ? 'arrow' : w.heavy === 'flame' || w.heavy === 'inferno' ? 'flame'
          : w.heavy === 'frost' ? 'spear' : w.heavy === 'toxic' ? 'toxin' : 'wave';
      this.spawnShot(i, {
        x: f.x + W / 2 + f.face * 26, y: f.y + 24,
        vx: f.face * (w.projectileSpeed ?? (kind === 'beam' ? 1500 : kind === 'flame' ? 380 : 430)),
        vy: 0, r: kind === 'beam' ? 10 : 14, dmg: m.dmg, kind, color: w.color, life: 0.9,
        stun: m.stun, windup: w.heavy === 'plasma' ? 0.2 : 0,
        slow: w.heavy === 'frost' ? 0.58 : undefined, slowT: w.heavy === 'frost' ? 1.1 : undefined,
      });
      return;
    }
    const reach = f.face > 0 ? f.x + W : f.x - m.reach;
    const hitY = o.y + H > f.y - 16 && o.y < f.y + H + 10;
    const grab = f.move === 'grab';
    if (!(o.x + W > reach && o.x < reach + m.reach && hitY)) {
      if (grab) { f.cool = Math.max(f.cool, 0.55); } // whiffed grab is punishable
      return;
    }
    // Grab beats any guard.
    if (grab) {
      if (o.blocking) { o.blocking = false; this.fx('break', o.x + W / 2, o.y + 22, 1 - i); }
      this.damage(1 - i, m.dmg, f.face * m.kx, m.ky, false);
      this.fx('throw', o.x + W / 2, o.y + 22, 1 - i);
      this.chainHit(i, 'grab');
      return;
    }
    if (o.blocking) {
      if (o.guard > 0) { // perfect block (parry): attacker recoils, defender earns a counter window
        f.hurt = 0.4; f.vx = -f.face * 190; f.chain = 0; f.hist = [];
        o.energy = Math.min(1, o.energy + 0.25); o.ult = Math.min(1, o.ult + 0.15); o.counter = COUNTER_WINDOW;
        this.fx('perfect', o.x + W / 2 + o.face * 14, o.y + 24, 1 - i);
        this.fx('counter', o.x + W / 2, o.y - 12, 1 - i, undefined, 'COUNTER!');
      } else {
        const chip = Math.max(1, Math.round(m.dmg * 0.2));
        o.hp = Math.max(0, o.hp - chip); o.ult = Math.min(1, o.ult + 0.03);
        this.fx('block', o.x + W / 2 + o.face * 14, o.y + 24, 1 - i, chip);
        if (f.move === 'heavy') { // heavy attacks shatter the guard
          o.hurt = 0.85; o.blocking = false; o.vx = f.face * 260;
          this.fx('break', o.x + W / 2, o.y + 22, 1 - i);
        }
      }
      return;
    }
    const mult = f.counter > 0 ? COUNTER_MULT : 1;
    if (f.counter > 0) { f.counter = 0; this.fx('counter', o.x + W / 2, o.y - 12, i, undefined, 'COUNTER!'); }
    this.damage(1 - i, Math.max(1, Math.round(m.dmg * mult)), f.face * m.kx * mult, m.ky, f.move === 'heavy');
    if (m.stun > 0) o.hurt = Math.max(o.hurt, m.stun); // electric chain stuns
    this.chainHit(i, f.move);
  }

  /** Combo bookkeeping with anti-repeat: three of the same move resets the chain. */
  private chainHit(i: number, move: Move): void {
    const f = this.s.f[i]!;
    const h = f.hist;
    const linked = f.comboT2 > 0;
    if (linked && f.chain >= 5) { f.chain = 0; f.hist = []; f.comboT2 = 0; }
    if (h.length >= 2 && h[h.length - 1] === move && h[h.length - 2] === move) { // three of a kind resets
      f.chain = 1; f.hist = [move]; f.comboT2 = COMBO_WINDOW; return;
    }
    f.chain = linked || f.chain === 0 ? f.chain + 1 : 1;
    f.bestCombo = Math.max(f.bestCombo, f.chain);
    h.push(move); if (h.length > 3) h.shift();
    f.comboT2 = COMBO_WINDOW;
    if (f.chain === 3) this.fx('combo', f.x + W / 2, f.y - 10, i, undefined, comboName(h));
    else if (f.chain > 3 && f.chain % 2 === 1) this.fx('combo', f.x + W / 2, f.y - 10, i, f.chain, `${f.chain} HIT FURY`);
  }

  /** Weapon ability (SPECIAL): every weapon and kit delivers something different. */
  private special(i: number): void {
    const s = this.s, f = s.f[i]!, o = s.f[1 - i]!, w = arenaWeapon(f.weapon);
    f.energy = 0; f.attack = w.specialWindup ? w.specialWindup + 0.18 : 0.4;
    f.cool = Math.max(f.cool, f.attack); f.move = 'special'; f.hitDone = true; f.face = o.x >= f.x ? 1 : -1;
    this.fx('special', f.x + W / 2, f.y + H / 2, i, undefined, f.weapon);
    const dx = o.x - f.x, adx = Math.abs(dx), dir = f.face;
    switch (w.ability) {
      case 'bolt': // chain lightning: instant strike in reach
        if (adx < 210) this.specialHit(i, Math.round(w.abDmg * 1.1), dir * 300, -260), o.hurt = Math.max(o.hurt, 0.35);
        break;
      case 'eruption': // radial fire burst around the caster
        if (adx < 150 && Math.abs(o.y - f.y) < 90) this.specialHit(i, w.abDmg, dir * 430, -400);
        break;
      case 'spear': // piercing ice spear
        this.spawnShot(i, { x: f.x + W / 2 + dir * 26, y: f.y + 22, vx: dir * 620, vy: 0, r: 12, dmg: w.abDmg, kind: 'spear', color: w.color, life: 0.8, stun: 0.25 });
        break;
      case 'slashvoid': { // blink through the opponent and slash
        const target = Math.max(10, Math.min(ARENA_W - W - 10, o.x - dir * 34));
        f.x = target; f.invuln = Math.max(f.invuln, 0.3);
        if (adx < 120) this.specialHit(i, Math.round(w.abDmg * 1.2), dir * 240, -220);
        this.fx('dash', f.x + W / 2, f.y + H / 2, i);
        break;
      }
      case 'beam': // hitscan laser across the arena
        this.spawnShot(i, { x: f.x + W / 2 + dir * 26, y: f.y + 24, vx: dir * 1500, vy: 0, r: 10, dmg: Math.round(w.abDmg * 1.4), kind: 'beam', color: w.color, life: 0.55, stun: 0 });
        break;
      case 'bladeWave': // crescent plasma wave
        this.spawnShot(i, { x: f.x + W / 2 + dir * 26, y: f.y + 22, vx: dir * 460, vy: 0, r: 15, dmg: w.abDmg, kind: 'wave', color: w.color, life: 0.9, stun: 0 });
        break;
      case 'overdrive':
        if (adx < 120 && Math.abs(o.y - f.y) < 80) this.specialHit(i, w.abDmg, dir * 280, -180);
        break;
      case 'fireburst':
        this.spawnShot(i, {
          x: f.x + W / 2 + dir * 30, y: f.y + 25, vx: dir * 330, vy: 0,
          r: 20, dmg: w.abDmg, kind: 'flame', color: w.color, life: 1, stun: 0, windup: 0.12,
        });
        break;
      case 'voidpull':
        if (adx < 190 && Math.abs(o.y - f.y) < 90 && o.invuln <= 0) {
          this.damage(1 - i, w.abDmg, 0, 0, false, false);
          o.pullDir = f.x < o.x ? -1 : 1;
          o.pullT = 0.24;
        }
        this.fx('special', f.x + W / 2 + dir * 40, f.y + 24, i);
        break;
      case 'quake':
        this.spawnShot(i, {
          x: f.x + W / 2 + dir * 25, y: FLOOR_Y - 10, vx: dir * 300, vy: 0,
          r: 15, dmg: w.abDmg, kind: 'shockwave', color: w.color, life: 1.2, stun: 0, windup: 0.22,
        });
        break;
      case 'arrowFan':
        for (const spread of [-0.18, 0, 0.18]) this.spawnShot(i, {
          x: f.x + W / 2 + dir * 26, y: f.y + 22, vx: dir * 540, vy: spread * 540,
          r: 8, dmg: Math.max(1, Math.round(w.abDmg / 2)), kind: 'arrow', color: w.color, life: 1, stun: 0,
        });
        break;
      case 'frostNova':
        this.spawnShot(i, {
          x: f.x + W / 2 + dir * 24, y: f.y + 24, vx: dir * 360, vy: 0,
          r: 16, dmg: w.abDmg, kind: 'spear', color: w.color, life: 1.1, stun: 0, slow: 0.52, slowT: 1.25,
        });
        break;
      case 'venom':
        this.spawnShot(i, {
          x: f.x + W / 2 + dir * 68, y: FLOOR_Y - 28, vx: 0, vy: 0,
          r: 34, dmg: w.abDmg, kind: 'cloud', color: w.color, life: 1.15, stun: 0, tickT: 0,
        });
        break;
      case 'plasmaField':
        this.spawnShot(i, {
          x: f.x + W / 2 + dir * 26, y: f.y + 24, vx: dir * 1600, vy: 0,
          r: 12, dmg: w.abDmg, kind: 'beam', color: w.color, life: 0.65, stun: 0, windup: w.specialWindup,
        });
        break;
    }
  }

  private specialHit(i: number, amount: number, vx: number, vy: number): void {
    const o = this.s.f[1 - i]!;
    if (o.blocking) {
      const chip = Math.max(1, Math.round(amount * 0.2));
      o.hp = Math.max(0, o.hp - chip);
      this.fx('block', o.x + W / 2 + o.face * 14, o.y + 24, 1 - i, chip);
      return;
    }
    this.damage(1 - i, amount, vx, vy, amount >= 26);
  }

  private spawnShot(i: number, shot: Omit<ArenaShot, 'owner'>): void {
    const s = this.s;
    s.shots.push({ ...shot, owner: i as 0 | 1 });
    this.fx('shot', shot.x, shot.y, i);
    if (s.shots.length > 12) s.shots.shift();
  }

  private stepShots(s: ArenaState, dt: number): void {
    for (let n = s.shots.length - 1; n >= 0; n--) {
      const q = s.shots[n]!;
      const o = s.f[1 - q.owner]!;
      if ((q.windup ?? 0) > 0) { q.windup = Math.max(0, q.windup! - dt); continue; }
      if (q.kind === 'cloud') {
        q.life -= dt;
        q.tickT = (q.tickT ?? 0) - dt;
        const inCloud = Math.hypot((o.x + W / 2) - q.x, (o.y + H / 2) - q.y) < q.r + 24;
        if (inCloud && q.tickT <= 0) {
          if (o.blocking) {
            const chip = Math.max(1, Math.round(q.dmg * 0.35));
            o.hp = Math.max(0, o.hp - chip);
            this.fx('block', o.x + W / 2, o.y + 22, 1 - q.owner, chip);
          } else if (o.invuln <= 0) this.damage(1 - q.owner, q.dmg, 0, 0, false, false);
          q.tickT = 0.36;
        }
        if (q.life <= 0) s.shots.splice(n, 1);
        continue;
      }
      q.x += q.vx * dt; q.y += q.vy * dt; q.life -= dt;
      const hit = q.x > o.x - q.r && q.x < o.x + W + q.r && q.y > o.y - q.r && q.y < o.y + H + q.r;
      if (hit) {
        const cleanHit = o.invuln <= 0;
        if (o.blocking) {
          if (o.guard > 0) { o.counter = COUNTER_WINDOW; this.fx('perfect', o.x + W / 2, o.y + 24, 1 - q.owner); }
          else {
            const chip = Math.max(1, Math.round(q.dmg * (q.kind === 'arrow' ? 0.12 : 0.25)));
            o.hp = Math.max(0, o.hp - chip);
            this.fx('block', o.x + W / 2, o.y + 22, 1 - q.owner, chip);
          }
        } else {
          this.damage(1 - q.owner, q.dmg, Math.sign(q.vx) * 220, -200, q.dmg >= 20);
          if (q.stun > 0 && o.invuln <= 0) o.hurt = Math.max(o.hurt, q.stun);
          if (cleanHit && q.slow && q.slowT) {
            o.slow = Math.min(o.slow, q.slow);
            o.slowT = Math.max(o.slowT, q.slowT);
          }
        }
        s.shots.splice(n, 1);
      } else if (q.life <= 0 || q.x < -30 || q.x > ARENA_W + 30) s.shots.splice(n, 1);
    }
  }

  private startUlt(i: number): void {
    const f = this.s.f[i]!;
    f.ult = 0; f.ultT = 1.0; f.attack = 0; f.hitDone = false; f.invuln = Math.max(f.invuln, 0.35);
    this.fx('ult', f.x + W / 2, f.y + H / 2, i, undefined, 'LAST CHANCE');
  }

  /** Ultimate cinematic: windup (dodgeable), then one burst that block reduces. */
  private ultStep(s: ArenaState, i: number, dt: number): void {
    const f = s.f[i]!;
    f.ultT = Math.max(0, f.ultT - dt);
    if (f.ultT <= ULT_BURST_AT && !f.hitDone) {
      f.hitDone = true;
      const o = s.f[1 - i]!;
      const dx = (o.x + W / 2) - (f.x + W / 2), dy = (o.y + H / 2) - (f.y + H / 2);
      if (Math.hypot(dx, dy) < ULT_RADIUS) {
        if (o.dash > 0 && o.invuln > 0) { /* dashed through it */ }
        else if (o.blocking) {
          o.hp = Math.max(0, o.hp - ULT_BLOCKED_DMG); o.vx = (dx < 0 ? -1 : 1) * 300; o.vy = -200; o.ground = false;
          this.fx('block', o.x + W / 2, o.y + 22, 1 - i, ULT_BLOCKED_DMG);
        } else {
          o.hp = Math.max(0, o.hp - ULT_DMG); o.hurt = 0.5; o.vx = (dx < 0 ? -1 : 1) * 560; o.vy = -420; o.ground = false; o.dash = 0;
          o.ult = Math.min(1, o.ult + 0.1);
          this.fx('big', o.x + W / 2, o.y + 22, 1 - i, ULT_DMG);
        }
      }
    }
  }

  private damage(i: number, amount: number, vx: number, vy: number, big: boolean, flinch = true): void {
    const f = this.s.f[i]!;
    if (f.invuln > 0 || f.hp <= 0 || f.ultT > 0.35) return;
    const st = fighterDef(f.char).stats;
    f.hp = Math.max(0, f.hp - Math.max(1, Math.round(amount / st.defence)));
    f.hurt = flinch ? (big ? 0.34 : 0.2) / st.defence : 0; f.invuln = big ? 0.6 : 0.12;
    if (flinch) { f.vx = vx; f.vy = vy; f.ground = false; f.dash = 0; }
    f.chain = 0; f.hist = [];
    f.energy = Math.min(1, f.energy + 0.1); f.ult = Math.min(1, f.ult + 0.05);
    const a = this.s.f[1 - i]!; a.energy = Math.min(1, a.energy + 0.14); a.ult = Math.min(1, a.ult + 0.09);
    this.fx(big ? 'big' : 'hit', f.x + W / 2, f.y + 22, i, amount);
  }
  private fx(type: FxType, x: number, y: number, p: number, n?: number, s?: string): void {
    const e = this.s.events;
    e.push({ type, x: Math.round(x), y: Math.round(y), p, n, s });
    if (e.length > 40) e.shift();
  }
}

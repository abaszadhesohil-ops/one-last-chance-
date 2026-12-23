/** Arena AI. Reads ONLY the public ArenaState (what the player can also see) — never hidden data.
 *  Four difficulty levels and four fighting styles, tuned by one parameter table. */
import { ArenaState, Controls, noControls } from './arena.js';

export type Diff = 'easy' | 'normal' | 'hard' | 'expert';
export type Style = 'rusher' | 'tank' | 'assassin' | 'tech';

export interface Params {
  react: number; aggr: number; block: number; perfect: number; dodge: number;
  combo: number; spec: number; ult: number; spacing: number; jump: number; idle: number;
}
const DIFFS: Record<Diff, Params> = {
  easy: { react: 0.5, aggr: 0.35, block: 0.08, perfect: 0, dodge: 0.08, combo: 0.05, spec: 0.2, ult: 0.3, spacing: 92, jump: 0.1, idle: 0.25 },
  normal: { react: 0.3, aggr: 0.55, block: 0.3, perfect: 0.05, dodge: 0.2, combo: 0.2, spec: 0.5, ult: 0.6, spacing: 82, jump: 0.08, idle: 0.1 },
  hard: { react: 0.18, aggr: 0.72, block: 0.5, perfect: 0.2, dodge: 0.35, combo: 0.45, spec: 0.75, ult: 0.85, spacing: 76, jump: 0.06, idle: 0.03 },
  expert: { react: 0.11, aggr: 0.85, block: 0.68, perfect: 0.4, dodge: 0.5, combo: 0.65, spec: 0.9, ult: 0.95, spacing: 72, jump: 0.05, idle: 0 },
};
const STYLE: Record<Style, Partial<Params>> = {
  rusher: { spacing: -18, aggr: 0.15, block: -0.1 },
  tank: { spacing: 40, block: 0.25, aggr: -0.15 },
  assassin: { spacing: 6, dodge: 0.2, aggr: 0.05 },
  tech: { spacing: 14, combo: 0.2, perfect: 0.15 },
};
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
export function aiParams(diff: Diff, style: Style): Params {
  const base = { ...DIFFS[diff]! }, st = STYLE[style]!;
  for (const k of Object.keys(st) as (keyof Params)[]) {
    const d = st[k]!;
    base[k] = k === 'spacing' ? Math.max(40, base[k]! + (d as number)) : clamp01(base[k]! + (d as number));
  }
  return base;
}
type Act = 'punch' | 'kick' | 'heavy' | 'grab' | 'jump' | 'dash' | 'special' | 'ult';
const r = () => Math.random();

export class AI {
  private p: Params;
  private out = noControls();
  private t = 0;
  private seq: { a: Act; t: number }[] = [];
  private blockUntil = 0; private holdJump = 0; private dir = 0; private dirT = 0;
  constructor(diff: Diff, style: Style, private side: 0 | 1) { this.p = aiParams(diff, style); }

  /** Called once per simulation step; returns monotonic counters like a real controller. */
  controls(s: ArenaState, dt: number): Controls {
    const me = s.f[this.side]!, op = s.f[1 - this.side]!;
    if (s.phase !== 'fight') { this.dir = 0; this.seq = []; this.blockUntil = 0; }
    this.t -= dt;
    if (this.t <= 0 && s.phase === 'fight' && me.hurt <= 0 && me.ultT <= 0) {
      this.decide(me, op, s.phase === 'fight');
      this.t = this.p.react * (0.75 + r() * 0.5);
    }
    for (const q of this.seq) q.t -= dt;
    while (this.seq.length && this.seq[0]!.t <= 0) this.fire(this.seq.shift()!.a);
    this.holdJump -= dt; this.blockUntil -= dt; this.dirT -= dt;
    const c = { ...this.out };
    c.left = this.dir < 0; c.right = this.dir > 0;
    c.jumpHeld = this.holdJump > 0;
    c.blockHeld = this.blockUntil > 0;
    return c;
  }
  private fire(a: Act): void {
    if (a === 'jump') this.holdJump = 0.18;
    this.out[a]++;
  }
  private decide(me: { x: number; y: number; hp: number; energy: number; ult: number; hurt: number; cool: number; ground: boolean }, op: { x: number; y: number; hp: number; attack: number; move: string; blocking: boolean; ultT: number }, fight: boolean): void {
    const p = this.p;
    const dx = op.x - me.x, adx = Math.abs(dx), toward = dx > 0 ? 1 : -1;
    if (r() < p.idle) { this.dir = 0; return; }
    // Defense: dash out of ultimate windups, block incoming attacks (sometimes at perfect timing).
    if (op.ultT > 0.55 && adx < 230 && r() < p.dodge) {
      this.fire('dash'); this.dir = -toward; this.dirT = 0.25; return;
    }
    if (op.attack > 0.06 && op.attack < 0.34 && adx < 115 && r() < p.block) {
      // A short press right as the hit starts lands inside the perfect-block window.
      this.blockUntil = op.attack > 0.2 && r() < p.perfect ? PERFECT_GAP : 0.3 + r() * 0.2;
      this.dir = 0; return;
    }
    // Offense.
    if (me.ult >= 1 && adx < 180 && r() < p.ult) { this.fire('ult'); return; }
    if (me.energy >= 1 && adx < 160 && r() < p.spec) { this.fire('special'); return; }
    if (op.attack > 0.3 && op.move === 'grab' && adx < 90) { this.fire(r() < 0.5 ? 'punch' : 'kick'); return; } // punish whiffed grabs
    if (adx < 60 && r() < p.combo) {
      this.seq = [{ a: 'punch', t: 0.02 }, { a: 'punch', t: 0.26 }, { a: 'kick', t: 0.52 }];
      return;
    }
    if (adx < 150 && op.y + 30 < me.y && r() < 0.5) { this.fire('jump'); this.seq.push({ a: 'punch', t: 0.32 }); return; } // anti-air
    if (op.blocking && adx < 44 && r() < 0.5) { this.fire('grab'); return; }
    if (adx < 54 && me.cool <= 0.08 && r() < p.aggr) { this.fire('punch'); return; }
    if (adx < 66 && me.cool <= 0.08 && r() < p.aggr * 0.8) { this.fire('kick'); return; }
    if (adx < 58 && me.cool <= 0.5 && r() < p.aggr * 0.25) { this.fire('heavy'); return; }
    // Spacing: re-evaluated at every decision so the AI never drifts with a stale heading.
    if (adx > p.spacing + 14) this.dir = toward;
    else if (adx < p.spacing - 14) this.dir = -toward;
    else this.dir = r() < 0.55 ? toward : r() < 0.4 ? -toward : 0; // bias toward strike range
    if (me.hp < 35 && r() < 0.5) this.dir = -toward;
    if (r() < p.jump) this.fire('jump');
    void fight;
  }
}
const PERFECT_GAP = 0.16;

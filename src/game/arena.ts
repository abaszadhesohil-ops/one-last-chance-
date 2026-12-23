/** Two-player arena duel. Pure simulation (no DOM): the host runs it and sends state to the guest. */
export const ARENA_W = 960, FLOOR_Y = 360, ROUNDS_TO_WIN = 2, ROUND_TIME = 60;
export const PLATFORMS = [{ x: 140, y: 270, w: 170 }, { x: 650, y: 270, w: 170 }, { x: 395, y: 185, w: 170 }];
const W = 22, H = 54;

export interface Controls { left: boolean; right: boolean; jumpHeld: boolean; jump: number; attack: number; dash: number; special: number; }
export const noControls = (): Controls => ({ left: false, right: false, jumpHeld: false, jump: 0, attack: 0, dash: 0, special: 0 });
export interface Fighter {
  x: number; y: number; vx: number; vy: number; face: number; hp: number; energy: number; wins: number;
  ground: boolean; jumps: number; attack: number; cool: number; combo: number; comboT: number;
  dash: number; dashCd: number; hurt: number; invuln: number; anim: number;
}
export type FxType = 'hit' | 'big' | 'jump' | 'land' | 'dash' | 'special' | 'ko' | 'swing';
export interface FxEvent { type: FxType; x: number; y: number; p: number; n?: number; }
export type Phase = 'ready' | 'fight' | 'round' | 'match';
export interface ArenaState { f: [Fighter, Fighter]; phase: Phase; t: number; clock: number; round: number; winner: number; events: FxEvent[]; }

const fighter = (i: number, wins = 0): Fighter => ({ x: i ? 740 : 198, y: FLOOR_Y - H, vx: 0, vy: 0, face: i ? -1 : 1, hp: 100, energy: 0, wins,
  ground: true, jumps: 0, attack: 0, cool: 0, combo: 0, comboT: 0, dash: 0, dashCd: 0, hurt: 0, invuln: 0, anim: 0 });

export class Arena {
  s: ArenaState = { f: [fighter(0), fighter(1)], phase: 'ready', t: 2.4, clock: ROUND_TIME, round: 1, winner: -1, events: [] };
  private seen: [Controls, Controls] = [noControls(), noControls()];

  rematch(): void { this.s = { f: [fighter(0), fighter(1)], phase: 'ready', t: 2.4, clock: ROUND_TIME, round: 1, winner: -1, events: [] }; }

  step(dt: number, controls: [Controls, Controls]): void {
    const s = this.s;
    // Button presses are counters, so a tap is never lost between network packets.
    const pressed = controls.map((c, i) => {
      const old = this.seen[i]!;
      const p = { jump: c.jump > old.jump, attack: c.attack > old.attack, dash: c.dash > old.dash, special: c.special > old.special };
      this.seen[i] = { ...c };
      return p;
    });
    for (const f of s.f) { f.anim += dt; f.attack -= dt; f.cool -= dt; f.comboT -= dt; f.dashCd -= dt; f.hurt -= dt; f.invuln -= dt; }
    if (s.phase !== 'fight') {
      for (let i = 0; i < 2; i++) this.physics(s.f[i]!, 0, false, dt, i);
      if (s.phase === 'match') return;
      s.t -= dt;
      if (s.t > 0) return;
      if (s.phase === 'ready') { s.phase = 'fight'; return; }
      s.round++; s.f = [fighter(0, s.f[0].wins), fighter(1, s.f[1].wins)]; s.phase = 'ready'; s.t = 2.4; s.clock = ROUND_TIME; s.winner = -1;
      return;
    }
    s.clock -= dt;
    for (let i = 0; i < 2; i++) {
      const f = s.f[i]!, c = controls[i]!, p = pressed[i]!;
      f.energy = Math.min(1, f.energy + dt * 0.05);
      const dir = f.hurt > 0 ? 0 : (c.right ? 1 : 0) - (c.left ? 1 : 0);
      if (dir && f.dash <= 0) f.face = dir;
      if (f.hurt <= 0) {
        if (p.jump && (f.ground || f.jumps < 2)) { f.jumps = f.ground ? 1 : 2; f.vy = -620; f.ground = false; this.fx('jump', f.x + W / 2, f.y + H, i); }
        if (p.dash && f.dashCd <= 0) { f.dash = 0.2; f.dashCd = 0.9; f.invuln = Math.max(f.invuln, 0.2); this.fx('dash', f.x + W / 2, f.y + H / 2, i); }
        if (p.attack && f.cool <= 0) this.attack(i);
        if (p.special && f.energy >= 1) this.special(i);
      }
      this.physics(f, dir, c.jumpHeld, dt, i);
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

  private physics(f: Fighter, dir: number, jumpHeld: boolean, dt: number, i: number): void {
    f.dash -= dt;
    if (f.dash > 0) { f.vx = f.face * 620; f.vy = 0; }
    else if (f.hurt <= 0) f.vx += (dir * 270 - f.vx) * Math.min(1, dt * (f.ground ? 16 : 10));
    if (f.dash <= 0) f.vy = Math.min(900, f.vy + 1800 * dt * (f.vy < 0 && !jumpHeld && f.hurt <= 0 ? 1.7 : 1));
    f.x = Math.max(0, Math.min(ARENA_W - W, f.x + f.vx * dt));
    const bottom = f.y + H, wasAir = !f.ground;
    f.y += f.vy * dt; f.ground = false;
    if (f.vy >= 0) {
      for (const p of PLATFORMS) if (f.x + W > p.x && f.x < p.x + p.w && bottom <= p.y + 1 && f.y + H >= p.y) { f.y = p.y - H; f.vy = 0; f.ground = true; }
      if (f.y + H >= FLOOR_Y) { f.y = FLOOR_Y - H; f.vy = 0; f.ground = true; }
    }
    if (f.ground) { if (wasAir) this.fx('land', f.x + W / 2, f.y + H, i); f.jumps = 0; }
  }

  /** Three-hit combo: the third strike hits harder and launches. */
  private attack(i: number): void {
    const f = this.s.f[i]!;
    f.combo = f.comboT > 0 ? (f.combo + 1) % 3 : 0;
    const finisher = f.combo === 2;
    f.cool = finisher ? 0.5 : 0.26; f.comboT = 0.6; f.attack = 0.2;
    this.fx('swing', f.x + W / 2 + f.face * 20, f.y + 22, i);
    const o = this.s.f[1 - i]!, reach = f.face > 0 ? f.x + W : f.x - 58;
    if (o.x + W > reach && o.x < reach + 58 && o.y + H > f.y - 14 && o.y < f.y + H + 8) {
      this.damage(1 - i, finisher ? 14 : 8, f.face * (finisher ? 420 : 150), finisher ? -380 : -160, finisher);
    }
  }
  private special(i: number): void {
    const f = this.s.f[i]!, o = this.s.f[1 - i]!;
    f.energy = 0; f.attack = 0.25; this.fx('special', f.x + W / 2, f.y + H / 2, i);
    const dx = o.x - f.x, dy = o.y - f.y;
    if (Math.hypot(dx, dy) < 170) this.damage(1 - i, 24, (dx < 0 ? -1 : 1) * 480, -420, true);
  }
  private damage(i: number, amount: number, vx: number, vy: number, big: boolean): void {
    const f = this.s.f[i]!;
    if (f.invuln > 0 || f.hp <= 0) return;
    f.hp = Math.max(0, f.hp - amount); f.hurt = big ? 0.34 : 0.2; f.invuln = big ? 0.6 : 0.12; f.vx = vx; f.vy = vy; f.ground = false; f.dash = 0;
    f.energy = Math.min(1, f.energy + 0.1);
    const a = this.s.f[1 - i]!; a.energy = Math.min(1, a.energy + 0.14);
    this.fx(big ? 'big' : 'hit', f.x + W / 2, f.y + 22, i, amount);
  }
  private fx(type: FxType, x: number, y: number, p: number, n?: number): void {
    const e = this.s.events;
    e.push({ type, x: Math.round(x), y: Math.round(y), p, n });
    if (e.length > 40) e.shift();
  }
}

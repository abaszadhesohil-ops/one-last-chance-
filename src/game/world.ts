/** Simulation: hero, physics, combat, enemies, bosses and game modes. No DOM access. */
import { WORLDS, BossDef, Move, worldOf } from '../data/worlds.js';
import { SKINS, WEAPONS, CHALLENGES, Challenge, Weapon } from '../data/items.js';
import { tr } from '../i18n.js';
import { save, addStat, maxStat, persist, awardXP } from '../services/save.js';
import { audio, buzz } from '../services/audio.js';
import { input } from '../services/input.js';
import { Level, Solid, Item, EnemyKind, FLOOR, buildLevel, emptyLevel, addSegment, SEGMENTS, rng } from './level.js';

export type Mode = 'story' | 'endless' | 'survival' | 'zombie' | 'challenge' | 'bossrush';
export interface Run { mode: Mode; level: number; challenge?: string; }
export interface Result { won: boolean; stars: number; time: number; coins: number; bonus: number; xp: number; levels: number; score: number; noHit: boolean; secret: boolean; progress: number; reason: string; }
export interface Enemy { x: number; y: number; w: number; h: number; vx: number; vy: number; hp: number; kind: EnemyKind; dir: number; t: number; hurt: number; marked: boolean; onGround: boolean; }
export interface Boss { def: BossDef; x: number; y: number; w: number; h: number; vx: number; vy: number; hp: number; max: number; dir: number; state: 'idle' | 'windup' | 'act'; t: number; move: Move; next: number; hurt: number; phase: number; dead: boolean; }
export interface Shot { x: number; y: number; vx: number; vy: number; r: number; friendly: boolean; dmg: number; life: number; homing?: boolean; grav?: number; color: string; }
export interface Zone { x: number; y: number; w: number; h: number; warn: number; live: number; color: string; }
export type { FxEvent } from './arena.js';
import type { FxEvent } from './arena.js';
export interface Particle { x: number; y: number; vx: number; vy: number; life: number; color: string; size: number; }

const W = 22, STAND = 54, SLIDE = 30;
const hit = (ax: number, ay: number, aw: number, ah: number, bx: number, by: number, bw: number, bh: number) => ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;

export class Player {
  x = 40; y = FLOOR - STAND; w = W; h = STAND; vx = 0; vy = 0; face = 1;
  onGround = false; wall = 0; jumps = 0; coyote = 0; buffer = 0; slide = 0; dodge = 0; dodgeCd = 0;
  attack = 0; attackCd = 0; hurt = 0; invuln = 0; shield = 0; energy = 0; runT = 0; anim = 0;
  rope: { i: number; angle: number; vel: number } | null = null; ropeCd = 0;
  hp = 3; maxHp = 3; ground: Solid | null = null;
}

export class World {
  L: Level; p = new Player(); enemies: Enemy[] = []; boss: Boss | null = null; shots: Shot[] = []; zones: Zone[] = []; parts: Particle[] = []; events: FxEvent[] = [];
  time = 0; coins = 0; shards = 0; kills = 0; shake = 0; wave = 0; score = 0; hitsTaken = 0; attacked = false; secret = false; leverOn = false;
  puzzleProgress = 0; puzzleDone = false; puzzleTaken: number[] = [];
  bossIndex = 0; // BOSS RUSH: which of the 8 campaign bosses is up next
  result: Result | null = null; message = ''; messageT = 0; bossIntroPending = false; endDelay = 0;
  checkpoint = { x: 40, y: FLOOR - STAND };
  weapon: Weapon; skin = SKINS.find((s) => s.id === save.skin) ?? SKINS[0]!;
  worldIndex: number; challenge: Challenge | undefined;
  private genX = 0; private r = rng(Date.now() & 0xffff); private usedCheckpoint = false;

  constructor(public run: Run) {
    this.weapon = WEAPONS.find((w) => w.id === save.weapon) ?? WEAPONS[0]!;
    this.challenge = CHALLENGES.find((c) => c.id === run.challenge);
    this.worldIndex = worldOf(run.level);
    if (run.mode === 'endless') {
      this.L = emptyLevel('exit', WORLDS[this.worldIndex]!.mechanic);
      this.L.solids.push({ x: -200, y: FLOOR, w: 700, h: 200, kind: 'ground' });
      this.genX = 500; this.L.length = Infinity; this.L.exitX = Infinity; this.extend();
    } else if (run.mode === 'survival' || run.mode === 'zombie') {
      this.L = emptyLevel('exit', 'spring');
      this.L.solids.push({ x: -40, y: FLOOR, w: 1080, h: 200, kind: 'ground' }, { x: -40, y: 0, w: 40, h: FLOOR, kind: 'block' }, { x: 1000, y: 0, w: 40, h: FLOOR, kind: 'block' },
        { x: 180, y: FLOOR - 100, w: 160, h: 18, kind: 'block' }, { x: 660, y: FLOOR - 100, w: 160, h: 18, kind: 'block' });
      this.L.length = 1000; this.L.exitX = Infinity; this.p.x = 500;
    } else if (run.mode === 'bossrush') {
      this.L = emptyLevel('boss', 'mixed');
      this.L.solids.push({ x: -40, y: FLOOR, w: 1080, h: 200, kind: 'ground' }, { x: -40, y: 0, w: 40, h: FLOOR, kind: 'block' }, { x: 1000, y: 0, w: 40, h: FLOOR, kind: 'block' },
        { x: 200, y: FLOOR - 110, w: 130, h: 18, kind: 'block' }, { x: 700, y: FLOOR - 110, w: 130, h: 18, kind: 'block' });
      this.L.arena = { x: 40, w: 920 };
      this.L.length = 1000; this.L.exitX = Infinity; this.p.x = 140;
      this.bossIntroPending = true;
      this.say(tr('BOSS RUSH'));
    } else {
      this.L = buildLevel(run.level);
      this.L.spawns.forEach((s) => this.spawn(s.kind, s.x, s.y, s.marked));
      this.bossIntroPending = this.L.objective === 'boss';
    }
    const up = save.upgrades;
    this.p.maxHp = 3 + Math.ceil(up.vitality / 2) + (this.skin.stats?.maxHp ?? 0) + (save.skills.includes('heartline') ? 1 : 0);
    if (this.challenge?.rule === 'nohit') this.p.maxHp = 1;
    this.p.hp = this.p.maxHp;
    this.say(tr(run.mode === 'zombie' ? 'Hold back the undead' : run.mode === 'survival' ? 'Survive the waves' : run.mode === 'endless' ? 'Run!' : this.challenge?.desc ?? WORLDS[this.worldIndex]!.hint));
  }

  say(text: string): void { this.message = text; this.messageT = 3.5; }
  private extend(): void {
    while (this.genX < this.p.x + 1600) {
      const d = Math.min(8, Math.floor(this.p.x / 2500));
      this.L.mechanic = WORLDS[Math.floor(this.genX / 6000) % 8]!.mechanic;
      const before = this.L.spawns.length;
      this.genX = addSegment(this.L, SEGMENTS[Math.floor(this.r() * SEGMENTS.length)]!, this.genX, this.r, d);
      for (const s of this.L.spawns.slice(before)) this.spawn(s.kind, s.x, s.y);
    }
    const cut = this.p.x - 900; // free memory behind the camera
    this.L.solids = this.L.solids.filter((s) => s.x + s.w > cut); this.L.items = this.L.items.filter((i) => i.x > cut);
    this.L.hazards = this.L.hazards.filter((h) => h.x + h.w > cut); this.L.ropes = this.L.ropes.filter((o) => o.x > cut);
    this.L.spawns = this.L.spawns.filter((s) => s.x > cut); this.enemies = this.enemies.filter((e) => e.x > cut);
  }
  private spawn(kind: EnemyKind, x: number, y: number, marked = false): void {
    const scale = 1 + this.worldIndex * 0.18;
    const zombie = kind === 'zombie';
    const large = kind === 'brute';
    this.enemies.push({ x, y, w: kind === 'flyer' ? 30 : large ? 34 : zombie ? 28 : kind === 'assassin' ? 22 : 24,
      h: kind === 'flyer' ? 24 : large ? 52 : zombie ? 46 : 40, vx: 0, vy: 0, kind, dir: -1, t: (x % 7) / 3, hurt: 0, marked, onGround: false,
      hp: Math.round((zombie ? 58 : large ? 92 : kind === 'jumper' ? 30 : kind === 'flyer' ? 20 : kind === 'assassin' ? 28 : kind === 'sniper' ? 26 : 40) * scale) });
  }
  startBoss(): void {
    const bossWorld = this.run.mode === 'bossrush' ? this.bossIndex : this.worldIndex;
    const def = WORLDS[bossWorld]!.boss, w = 70 * def.size, h = 100 * def.size, a = this.L.arena!;
    this.boss = { def, x: a.x + a.w - w - 100, y: FLOOR - h, w, h, vx: 0, vy: 0, hp: def.hp, max: def.hp, dir: -1, state: 'idle', t: 1.5, move: def.moves[0]!, next: 0, hurt: 0, phase: 1, dead: false };
    this.L.solids.push({ x: a.x - 30, y: 0, w: 30, h: FLOOR, kind: 'gate' }, { x: a.x + a.w, y: 0, w: 30, h: FLOOR, kind: 'gate' });
    this.checkpoint = { x: a.x + 30, y: FLOOR - STAND }; this.p.x = a.x + 30; this.p.y = FLOOR - STAND; this.p.vx = 0;
    this.bossIntroPending = false; audio.play('boss');
  }
  burst(x: number, y: number, color: string, n = 8, speed = 180): void {
    if (!save.settings.fxq) n = Math.ceil(n * 0.5); // scalable visual quality
    for (let i = 0; i < n && this.parts.length < 160; i++) {
      const a = Math.random() * Math.PI * 2, v = speed * (0.3 + Math.random());
      this.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, life: 0.3 + Math.random() * 0.4, color, size: 2 + Math.random() * 3 });
    }
  }
  private quake(n: number): void { if (save.settings.shake) this.shake = Math.max(this.shake, n); }

  damagePlayer(fromX: number, amount = 1): void {
    const p = this.p;
    if (p.invuln > 0 || p.shield > 0 || p.dodge > 0 || this.result) return;
    p.hp -= amount; this.hitsTaken++; p.invuln = 1.2; p.hurt = 0.35; p.rope = null;
    p.vx = p.x < fromX ? -220 : 220; p.vy = -280;
    audio.play('hurt'); buzz(80); this.quake(8); this.burst(p.x + 11, p.y + 20, '#ffffff', 12); this.events.push({ type: 'big', x: p.x + 11, y: p.y + 20, p: 0 });
    if (p.hp <= 0) this.finish(false, 'Out of hearts');
  }
  private respawn(): void {
    const p = this.p;
    if (this.run.mode === 'endless') { this.finish(false, 'You fell'); return; }
    if (p.shield <= 0) { p.hp -= 1; this.hitsTaken++; audio.play('hurt'); }
    if (p.hp <= 0) { this.finish(false, 'You fell'); return; }
    p.x = this.checkpoint.x; p.y = this.checkpoint.y; p.vx = p.vy = 0; p.invuln = 1.5; p.rope = null;
    for (const s of this.L.solids) if (s.kind === 'crumble') { s.gone = false; s.t = 0; }
  }

  update(dt: number): void {
    if (this.events.length > 60) this.events.splice(0, this.events.length - 60); // if nothing is drawing
    if (this.result) { this.endDelay -= dt; this.p.anim += dt; this.stepParticles(dt); return; }
    this.time += dt; this.messageT -= dt; this.shake = Math.max(0, this.shake - dt * 30);
    for (const s of this.L.solids) {
      if (s.kind === 'moving') { s.t = (s.t ?? 0) + dt; const nx = s.ox! + 60 + Math.sin(s.t * 1.4) * 60; s.dx = nx - s.x; s.x = nx; }
      else if (s.kind === 'crumble' && s.t) { s.t += dt; if (s.t > 0.55) s.gone = true; if (s.t > 3.5) { s.t = 0; s.gone = false; } }
    }
    this.updatePlayer(dt);
    if (this.result) return;
    this.updateHazards(dt); this.updateItems(); this.updateEnemies(dt); this.updateBoss(dt); this.updateShots(dt); this.stepParticles(dt);
    if (this.run.mode === 'endless') { this.extend(); this.score = Math.max(this.score, Math.floor(this.p.x / 20)); }
    if (this.run.mode === 'survival' || this.run.mode === 'zombie') this.updateWaves();
    if (this.challenge && this.time > this.challenge.time) this.finish(false, 'Time is up');
    if (this.run.mode !== 'survival' && this.run.mode !== 'zombie' && this.run.mode !== 'endless' && this.L.objective !== 'boss' && this.p.x + this.p.w > this.L.exitX) {
      if (this.objectiveMet()) this.finish(true, 'Cleared');
      else if (this.messageT <= 0) this.say(this.L.objective === 'shards' ? tr('Shards {0}/3: go back and find them', this.shards) : tr('Red-marked enemies remain'));
    }
  }
  objectiveMet(): boolean {
    if (this.challenge?.rule === 'noattack' && this.attacked) return false;
    if (this.challenge?.rule === 'coins' && this.coins < 30) return false;
    switch (this.L.objective) {
      case 'shards': return this.shards >= 3;
      case 'lever': return this.leverOn;
      case 'symbols': return this.puzzleDone;
      case 'hunt': return !this.enemies.some((e) => e.marked);
      case 'boss': return !!this.boss?.dead;
      default: return true;
    }
  }

  private updatePlayer(dt: number): void {
    const p = this.p, water = this.L.mechanic === 'water';
    p.anim += dt; p.invuln -= dt; p.hurt -= dt; p.attack -= dt; p.attackCd -= dt; p.dodge -= dt; p.dodgeCd -= dt; p.shield -= dt; p.slide -= dt; p.ropeCd -= dt; p.buffer -= dt; p.coyote -= dt;
    p.energy = Math.min(1, p.energy + dt * 0.03 * (1 + save.upgrades.energy * 0.25 + (this.skin.stats?.energy ?? 0) + (save.skills.includes('resonance') ? 0.2 : 0)));
    const dir = (input.held('right') ? 1 : 0) - (input.held('left') ? 1 : 0);
    if (dir && p.slide <= 0 && p.dodge <= 0) p.face = dir;
    p.runT = dir ? p.runT + dt : 0;

    if (input.pressed('attack')) this.doAttack();
    if (input.pressed('special')) this.doSpecial();
    if (input.pressed('interact')) this.interact();

    if (p.rope) { this.swing(dt, dir); return; }
    if (p.ropeCd <= 0 && !p.onGround) {
      const i = this.L.ropes.findIndex((o) => Math.abs(p.x + 11 - o.x) < 50 && p.y > o.y + 40 && p.y < o.y + o.len + 40);
      if (i >= 0) { const o = this.L.ropes[i]!; p.rope = { i, angle: Math.asin(Math.max(-0.9, Math.min(0.9, (p.x + 11 - o.x) / o.len))), vel: p.vx / o.len }; p.jumps = 1; return; }
    }

    if (input.pressed('down')) {
      if (p.onGround && Math.abs(p.vx) > 80) { p.slide = 0.55; audio.play('dash'); }
      else if (p.dodgeCd <= 0) { p.dodge = 0.22; p.dodgeCd = 0.9 - save.upgrades.dash * 0.1; p.vy = 0; audio.play('dash'); }
    }
    let speed = p.runT > 0.25 ? 280 : 170; // walk, then break into a run
    speed *= 1 + (this.skin.stats?.speed ?? 0) + (save.skills.includes('momentum') ? 0.08 : 0);
    if (water) speed *= 0.75;
    const inSand = this.L.hazards.some((h) => h.kind === 'sand' && hit(p.x, p.y, p.w, p.h + 2, h.x, h.y, h.w, h.h));
    if (inSand) speed *= 0.4;
    const icy = p.ground?.kind === 'ice' && !this.skin.stats?.iceproof;
    if (p.dodge > 0) p.vx = p.face * 560;
    else if (p.slide > 0) p.vx = p.face * 320;
    else if (p.hurt <= 0) p.vx += (dir * speed - p.vx) * Math.min(1, dt * (icy ? 2 : p.onGround ? 16 : 10));

    if (input.pressed('jump')) p.buffer = 0.12;
    if (p.buffer > 0) {
      const boost = inSand ? 0.85 : 1;
      if (p.onGround || p.coyote > 0) { this.jump(-620 * boost); p.jumps = 1; }
      else if (p.wall) { this.jump(-580); p.vx = -p.wall * 260; p.face = -p.wall; p.jumps = 1; }
      else if (p.jumps < 2 || water) { this.jump(water ? -420 : -560); p.jumps = 2; }
    }
    const gravity = water ? 850 : 1800;
    if (p.dodge <= 0) p.vy = Math.min(p.vy + gravity * dt * (p.vy < 0 && !input.held('jump') ? 1.7 : 1), water ? 260 : 900);
    if (p.wall && p.vy > 90 && dir === p.wall) p.vy = 90; // wall slide

    // crouch box while sliding; stay low under ceilings
    const wantH = p.slide > 0 ? SLIDE : STAND;
    if (wantH !== p.h) {
      const ny = p.y + p.h - wantH;
      if (wantH < p.h || !this.blocked(p.x, ny, p.w, wantH)) { p.y = ny; p.h = wantH; } else p.slide = 0.1;
    }
    const wasAir = !p.onGround;
    const push = p.ground?.kind === 'conveyor' ? p.ground.dir! * 110 : p.ground?.kind === 'moving' ? (p.ground.dx ?? 0) / dt : 0;
    const wind = this.L.mechanic === 'sand' && Math.sin(this.time * 0.9) > 0.7 ? -60 : 0;
    this.move(p, (p.vx + push + wind) * dt, p.vy * dt);
    if (p.onGround) { if (wasAir && p.vy >= 0) { audio.play('land'); this.burst(p.x + 11, p.y + p.h, '#8b90a0', 3, 60); } p.coyote = 0.1; p.jumps = 0; }
    if (p.ground?.kind === 'spring') { p.vy = -900; p.onGround = false; p.ground = null; p.jumps = 1; audio.play('jump'); }
    if (p.ground?.kind === 'crumble' && !p.ground.t) p.ground.t = 0.001;
    if (p.x < -180) p.x = -180;
    if (p.x > this.L.length - p.w) p.x = this.L.length - p.w;
    if (p.y > 620) this.respawn();
  }
  private jump(v: number): void { const p = this.p; p.vy = v * (1 + (this.skin.stats?.jump ?? 0)); p.buffer = 0; p.coyote = 0; p.onGround = false; p.ground = null; p.slide = 0; addStat('jumps'); audio.play('jump'); this.burst(p.x + 11, p.y + p.h, '#aec6ff', 4, 70); }
  private swing(dt: number, dir: number): void {
    const p = this.p, s = p.rope!, o = this.L.ropes[s.i];
    if (!o) { p.rope = null; return; }
    s.vel += (-(1100 / o.len) * Math.sin(s.angle) + dir * 2.4) * dt; s.vel *= 1 - dt * 0.15; s.angle += s.vel * dt;
    if (Math.abs(s.angle) > 1.2) { s.angle = Math.sign(s.angle) * 1.2; s.vel = 0; }
    p.x = o.x + Math.sin(s.angle) * o.len - 11; p.y = o.y + Math.cos(s.angle) * o.len - 10; p.onGround = false;
    if (input.pressed('jump')) {
      p.vx = Math.max(-420, Math.min(420, s.vel * o.len * Math.cos(s.angle) + p.face * 180)); p.rope = null; p.ropeCd = 0.6; this.jump(-540); p.jumps = 1;
    }
  }
  private solidActive(s: Solid): boolean {
    if (s.gone) return false;
    if (s.kind === 'gate') {
      if (this.L.objective === 'lever' && this.leverOn) return false;
      if (this.L.objective === 'symbols' && this.puzzleDone) return false;
    }
    return true;
  }
  private blocked(x: number, y: number, w: number, h: number): boolean {
    return this.L.solids.some((s) => this.solidActive(s) && s.kind !== 'hidden' && s.kind !== 'crumble' && hit(x, y, w, h, s.x, s.y, s.w, s.h));
  }
  /** Axis-separated AABB collision. Thin ledges are one-way. */
  private move(b: { x: number; y: number; w: number; h: number; vx: number; vy: number; onGround: boolean; wall?: number; ground?: Solid | null }, dx: number, dy: number): void {
    const oneWay = (s: Solid) => s.h <= 20;
    b.x += dx; b.wall = 0;
    for (const s of this.L.solids) {
      if (!this.solidActive(s) || oneWay(s) || !hit(b.x, b.y, b.w, b.h, s.x, s.y, s.w, s.h)) continue;
      if (dx > 0) { b.x = s.x - b.w; b.wall = 1; } else if (dx < 0) { b.x = s.x + s.w; b.wall = -1; }
      b.vx = 0;
    }
    const prevBottom = b.y + b.h;
    b.y += dy; b.onGround = false; b.ground = null;
    for (const s of this.L.solids) {
      if (!this.solidActive(s) || !hit(b.x, b.y, b.w, b.h, s.x, s.y, s.w, s.h)) continue;
      if (dy >= 0 && prevBottom <= s.y + 6) { b.y = s.y - b.h; b.vy = 0; b.onGround = true; b.ground = s; }
      else if (!oneWay(s) && dy < 0) { b.y = s.y + s.h; b.vy = 0; }
    }
    if (b.onGround) b.wall = 0;
  }

  private damageMult(): number { return 1 + save.upgrades.blade * 0.1 + (this.skin.stats?.damage ?? 0) + (save.skills.includes('serration') ? 0.1 : 0); }
  private doAttack(): void {
    const p = this.p, w = this.weapon;
    if (p.attackCd > 0) return;
    p.attackCd = w.cool; p.attack = 0.2; this.attacked = true; audio.play('attack'); this.events.push({ type: 'swing', x: p.x + 11 + p.face * 22, y: p.y + 24, p: 0 });
    const dmg = w.dmg * this.damageMult();
    if (w.ranged) this.shots.push({ x: p.x + 11 + p.face * 16, y: p.y + 22, vx: p.face * 620, vy: 0, r: 5, friendly: true, dmg, life: 0.9, color: w.color });
    const rx = p.face > 0 ? p.x + p.w : p.x - w.range, ry = p.y - 14, rh = p.h + 22;
    for (const e of this.enemies) if (hit(rx, ry, w.range, rh, e.x, e.y, e.w, e.h)) this.damageEnemy(e, dmg);
    const b = this.boss;
    if (b && !b.dead && hit(rx, ry, w.range, rh, b.x, b.y, b.w, b.h)) this.damageBoss(dmg);
    for (const s of this.shots) if (!s.friendly && hit(rx, ry, w.range, rh, s.x - s.r, s.y - s.r, s.r * 2, s.r * 2)) s.life = 0;
    for (const i of this.L.items) if (i.kind === 'crate' && !i.got && hit(rx, ry, w.range, rh, i.x - 16, i.y - 16, 32, 32)) {
      i.got = true; this.burst(i.x, i.y, '#b45309', 14); audio.play('hit'); this.gain(10);
    }
  }
  private doSpecial(): void {
    const p = this.p;
    if (p.energy < 1) { this.say(tr('Special still charging')); return; }
    p.energy = 0; audio.play('special'); this.events.push({ type: 'special', x: p.x + 11, y: p.y + 27, p: 0 }); this.quake(10); this.attacked = this.attacked || save.ability !== 'shield';
    const dmg = 60 * this.damageMult();
    if (save.ability === 'shield') p.shield = 5;
    else if (save.ability === 'blades') for (let i = -2; i <= 2; i++) this.shots.push({ x: p.x + 11, y: p.y + 20, vx: p.face * 520, vy: i * 110, r: 7, friendly: true, dmg: dmg * 0.6, life: 1, color: '#f87171' });
    else {
      this.burst(p.x + 11, p.y + 27, '#8d4fff', 50, 420);
      for (const e of this.enemies) if (Math.abs(e.x - p.x) < 220 && Math.abs(e.y - p.y) < 160) this.damageEnemy(e, dmg);
      if (this.boss && !this.boss.dead && Math.abs(this.boss.x + this.boss.w / 2 - p.x) < 260) this.damageBoss(dmg);
      for (const s of this.shots) if (!s.friendly && Math.abs(s.x - p.x) < 260) s.life = 0;
    }
  }
  private interact(): void {
    for (const i of this.L.items) if (i.kind === 'lever' && !this.leverOn && Math.abs(i.x - this.p.x) < 60) {
      this.leverOn = true; i.got = true; this.say(tr('The gate opens')); audio.play('special'); return;
    }
    // Seal puzzle: press the pads in the mural's order. Wrong pad resets the sequence.
    const pz = this.L.puzzle;
    if (pz && !this.puzzleDone) {
      let nearest = -1, best = 46;
      pz.pads.forEach((pad, k) => { const d = Math.abs(pad.x - (this.p.x + 11)); if (d < best) { best = d; nearest = k; } });
      if (nearest >= 0) {
        if (this.puzzleTaken.includes(nearest)) return; // a lit seal stays locked: re-pressing is a no-op
        if (nearest === pz.seq[this.puzzleProgress]) {
          this.puzzleProgress++;
          this.puzzleTaken.push(nearest);
          audio.play('special'); this.burst(pz.pads[nearest]!.x, FLOOR - 20, '#8d4fff', 16, 220);
          if (this.puzzleProgress >= pz.seq.length) {
            this.puzzleDone = true; this.quake(10); this.gain(40); this.say(tr('The exit gate rumbles open'));
            this.burst(this.p.x + 11, this.p.y + 20, '#f8be00', 30, 320); audio.play('win');
          } else this.say(tr('The seal glows…'));
        } else {
          this.puzzleProgress = 0; this.puzzleTaken = []; this.quake(6); audio.play('break');
          this.say(tr('Wrong seal! The order reset.'));
        }
        return;
      }
    }
  }
  private damageEnemy(e: Enemy, dmg: number): void {
    if (e.hp <= 0) return;
    e.hp -= dmg; e.hurt = 0.2; e.vx = this.p.face * 160; e.vy = -140; audio.play('hit');
    this.events.push({ type: 'hit', x: e.x + e.w / 2, y: e.y + e.h / 2, p: 0, n: Math.round(dmg) });
    this.burst(e.x + e.w / 2, e.y + e.h / 2, '#f8be00', 6);
    if (e.hp <= 0) {
      this.kills++; addStat('kills'); if (!this.p.onGround) addStat('airKills');
      this.p.energy = Math.min(1, this.p.energy + 0.2); this.gain(5); this.burst(e.x + 12, e.y + 20, '#aec6ff', 14); this.events.push({ type: 'big', x: e.x + 12, y: e.y + 20, p: 0 });
    }
  }
  private damageBoss(dmg: number): void {
    const b = this.boss!;
    this.events.push({ type: 'hit', x: b.x + b.w / 2, y: b.y + b.h / 2, p: 0, n: Math.round(dmg) });
    b.hp = Math.max(0, b.hp - dmg); b.hurt = 0.15; this.p.energy = Math.min(1, this.p.energy + 0.07); audio.play('hit'); this.quake(3);
    this.burst(b.x + b.w / 2, b.y + b.h / 2, b.def.glow, 8);
    if (b.phase === 1 && b.hp < b.max / 2) { b.phase = 2; this.say(tr('{0} is enraged: Phase II', tr(b.def.name))); audio.play('boss'); }
    else if (b.phase === 2 && (b.def.phases ?? 2) >= 3 && b.hp < b.max * 0.22) {
      b.phase = 3; this.say(tr('{0} has reached a final form!', tr(b.def.name))); audio.play('boss'); this.quake(16);
      this.events.push({ type: 'big', x: b.x + b.w / 2, y: b.y + b.h / 2, p: 0 });
      this.burst(b.x + b.w / 2, b.y + b.h / 2, '#ffffff', 60, 420); this.burst(b.x + b.w / 2, b.y + b.h / 2, b.def.glow, 60, 420);
      this.shots = []; // clears the arena for the final phase
    }
    if (b.hp <= 0) {
      b.dead = true; this.shots = []; this.zones = []; this.enemies = []; addStat('bosses'); this.gain(100);
      this.burst(b.x + b.w / 2, b.y + b.h / 2, b.def.glow, 80, 380); this.events.push({ type: 'ko', x: b.x + b.w / 2, y: b.y + b.h / 2, p: 0 });
      if (this.run.mode === 'bossrush') { this.bossRushNext(); return; }
      this.finish(true, `${b.def.name} defeated`);
    }
  }

  /** BOSS RUSH: heal a heart, bank coins, and call in the next campaign boss. */
  private bossRushNext(): void {
    this.score = this.bossIndex + 1;
    maxStat('bossrush', this.score);
    this.gain(60 + this.bossIndex * 20);
    this.p.hp = Math.min(this.p.maxHp, this.p.hp + 1);
    if (this.bossIndex >= WORLDS.length - 1) { addStat('bossrush'); this.finish(true, 'Every boss defeated'); return; }
    this.bossIndex++;
    this.L.solids = this.L.solids.filter((s) => s.kind !== 'gate');
    this.startBoss();
    this.say(tr('BOSS {0} / 8', this.bossIndex + 1));
  }
  private gain(n: number): void { this.coins += n; audio.play('coin'); }

  private updateHazards(dt: number): void {
    const p = this.p;
    for (const h of this.L.hazards) {
      if (h.kind === 'spike' && hit(p.x, p.y, p.w, p.h, h.x + 4, h.y + 4, h.w - 8, h.h)) this.damagePlayer(h.x + h.w / 2);
      else if (h.kind === 'laser' && this.laserOn(h.phase!) && hit(p.x, p.y, p.w, p.h, h.x, h.y, h.w, h.h)) this.damagePlayer(h.x + 6);
      else if (h.kind === 'icicle') {
        if (!h.vy && Math.abs(p.x - h.x) < 70) h.vy = 1;
        if (h.vy) { h.vy += 900 * dt; h.y += h.vy * dt; if (hit(p.x, p.y, p.w, p.h, h.x, h.y, h.w, h.h)) this.damagePlayer(h.x); if (h.y > 700) { h.y = h.y0!; h.vy = 0; } }
      }
    }
  }
  laserOn(phase: number): boolean { return (this.time + phase) % 2.6 > 1.5; }
  private updateItems(): void {
    const p = this.p, cx = p.x + p.w / 2, cy = p.y + p.h / 2, magnet = 24 + save.upgrades.magnet * 18;
    for (const i of this.L.items) {
      if (i.got || i.kind === 'lever' || i.kind === 'crate') continue;
      const d = Math.hypot(i.x - cx, i.y - cy);
      if (i.kind === 'checkpoint') { if (Math.abs(i.x - cx) < 30) { i.got = true; this.usedCheckpoint = true; this.checkpoint = { x: i.x - 11, y: FLOOR - STAND }; this.say(tr('Checkpoint')); audio.play('win'); } continue; }
      if (i.kind === 'coin' && d < magnet && d > 1) { i.x += (cx - i.x) * 0.2; i.y += (cy - i.y) * 0.2; }
      if (d > 30) continue;
      i.got = true; this.burst(i.x, i.y, i.kind === 'heart' ? '#de3730' : '#f8be00', 6, 100);
      if (i.kind === 'coin') this.gain(1);
      else if (i.kind === 'shard') { this.shards++; this.say(tr('Data shard {0}/3', this.shards)); audio.play('special'); }
      else if (i.kind === 'gem') { this.secret = true; this.say(tr('Secret found! +50')); this.gain(50); }
      else { p.hp = Math.min(p.maxHp, p.hp + 1); audio.play('win'); }
    }
  }

  private updateEnemies(dt: number): void {
    const p = this.p;
    for (const e of this.enemies) {
      if (Math.abs(e.x - p.x) > 700) continue;
      e.t += dt; e.hurt -= dt;
      const toward = p.x > e.x ? 1 : -1;
      if (e.kind === 'flyer') {
        e.x += (e.hurt > 0 ? e.vx : toward * 70) * dt;
        e.y += (Math.sin(e.t * 3) * 50 + (Math.abs(p.x - e.x) < 160 ? (p.y - e.y) * 0.7 : 0)) * dt;
      } else {
        if (e.hurt <= 0) {
          if (e.kind === 'walker' || e.kind === 'zombie' || e.kind === 'brute') {
            if (Math.abs(p.x - e.x) < (e.kind === 'brute' ? 380 : 280)) e.dir = toward;
            e.vx = e.dir * (e.kind === 'zombie' ? 52 : e.kind === 'brute' ? 48 : 80);
          } else if (e.kind === 'jumper') {
            if (e.onGround) { e.vx = 0; if (e.t > 1.6) { e.t = 0; e.vy = -520; e.vx = toward * 160; } }
          } else if (e.kind === 'assassin') {
            e.dir = toward;
            if (Math.abs(p.x - e.x) < 250 && e.t > 1.5) { e.t = 0; e.vx = toward * 300; e.vy = -180; }
            else e.vx = toward * 130;
          } else if (e.kind === 'sniper') {
            e.dir = toward;
            e.vx = Math.abs(p.x - e.x) < 190 ? -toward * 70 : 0;
            if (e.t > 2.5 && Math.abs(p.x - e.x) < 500) {
              e.t = 0;
              const dx = p.x + p.w / 2 - (e.x + e.w / 2), dy = p.y + p.h / 2 - (e.y + e.h / 2), len = Math.max(1, Math.hypot(dx, dy));
              this.shots.push({ x: e.x + e.w / 2, y: e.y + e.h / 2, vx: dx / len * 260, vy: dy / len * 260, r: 7, friendly: false, dmg: 1, life: 2.4, color: '#fb7185' });
            }
          } else {
            e.vx = 0; e.dir = toward;
            if (e.t > 2.2 && Math.abs(p.x - e.x) < 420) { e.t = 0; this.shots.push({ x: e.x + 12, y: e.y + 14, vx: toward * 240, vy: 0, r: 6, friendly: false, dmg: 1, life: 2.4, color: '#fb7185' }); }
          }
          // do not walk off ledges
          if ((e.kind === 'walker' || e.kind === 'zombie' || e.kind === 'brute') && e.onGround && !this.L.solids.some((s) => this.solidActive(s) && hit(e.x + (e.dir > 0 ? e.w + 2 : -4), e.y + e.h + 2, 2, 6, s.x, s.y, s.w, s.h))) { e.dir *= -1; e.vx = 0; }
        }
        e.vy = Math.min(900, e.vy + 1600 * dt);
        this.move(e, e.vx * dt, e.vy * dt);
        if ((e as Enemy & { wall?: number }).wall) e.dir *= -1;
      }
      if (e.y > 700) e.hp = 0;
      if (e.hp > 0 && e.hurt <= 0 && hit(p.x, p.y, p.w, p.h, e.x + 3, e.y + 3, e.w - 6, e.h - 6)) this.damagePlayer(e.x + e.w / 2);
    }
    this.enemies = this.enemies.filter((e) => e.hp > 0);
  }

  private updateBoss(dt: number): void {
    const b = this.boss, p = this.p, a = this.L.arena;
    if (!b || b.dead || !a) return;
    const rage = b.phase === 3 ? 1.7 : b.phase === 2 ? 1.35 : 1;
    b.t -= dt * rage; b.hurt -= dt;
    const toward = p.x > b.x + b.w / 2 ? 1 : -1;
    if (b.state === 'idle') {
      b.dir = toward; b.vx = toward * 55 * rage;
      if (b.t <= 0) { b.move = b.def.moves[b.next++ % b.def.moves.length]!; b.state = 'windup'; b.t = 0.75; b.vx = 0; }
    } else if (b.state === 'windup') {
      if (b.t <= 0) { b.state = 'act'; this.bossAct(b); }
    } else {
      if (b.move === 'charge') b.vx = b.dir * 430 * rage;
      if (b.move === 'slam' && b.y + b.h >= FLOOR && b.vy >= 0 && b.t < 0.7) {
        b.move = 'fan'; this.quake(14); audio.play('boss'); // landing shockwaves: jump over them
        for (const d of [-1, 1]) this.shots.push({ x: b.x + b.w / 2, y: FLOOR - 12, vx: d * 330, vy: 0, r: 13, friendly: false, dmg: 1, life: 2, color: b.def.glow });
      }
      if (b.t <= 0) { b.state = 'idle'; b.t = 1.6; b.vx = 0; }
    }
    b.vy = Math.min(900, b.vy + 1500 * dt);
    b.x = Math.max(a.x, Math.min(a.x + a.w - b.w, b.x + b.vx * dt));
    b.y = Math.min(FLOOR - b.h, b.y + b.vy * dt);
    if (b.y >= FLOOR - b.h) { b.vy = 0; if (b.move === 'leap' && b.state === 'act') b.vx *= 0.8; }
    if (hit(p.x, p.y, p.w, p.h, b.x + 10, b.y + 10, b.w - 20, b.h - 10)) this.damagePlayer(b.x + b.w / 2);
    for (const z of this.zones) {
      if (z.warn > 0) z.warn -= dt;
      else { z.live -= dt; if (hit(p.x, p.y, p.w, p.h, z.x, z.y, z.w, z.h)) this.damagePlayer(z.x + z.w / 2); }
    }
    this.zones = this.zones.filter((z) => z.live > 0);
  }
  private bossAct(b: Boss): void {
    const p = this.p, a = this.L.arena!, cx = b.x + b.w / 2, cy = b.y + b.h * 0.35, c = b.def.glow;
    b.t = 0.9;
    const shot = (vx: number, vy: number, extra: Partial<Shot> = {}) => this.shots.push({ x: cx, y: cy, vx, vy, r: 8, friendly: false, dmg: 1, life: 3, color: c, ...extra });
    switch (b.move) {
      case 'charge': b.dir = p.x > cx ? 1 : -1; b.t = 1; break;
      case 'leap': b.vy = -700; b.vx = Math.max(-400, Math.min(400, (p.x - cx) * 1.2)); b.t = 1.1; break;
      case 'slam': b.vy = -750; b.vx = 0; b.t = 1.4; break;
      case 'fan': { const base = Math.atan2(p.y - cy, p.x - cx), n = b.phase === 3 ? 4 : b.phase === 2 ? 3 : 2; for (let i = -n; i <= n; i++) shot(Math.cos(base + i * 0.22) * 260, Math.sin(base + i * 0.22) * 260); break; }
      case 'orb': for (let i = 0; i < b.phase + 1; i++) shot((i - 1) * 120, -200, { homing: true, r: 11, life: 4 }); break;
      case 'rain': for (let i = 0; i < 5 + b.phase; i++) this.zones.push({ x: i === 0 ? p.x - 10 : a.x + this.r() * (a.w - 40), y: 0, w: 40, h: FLOOR, warn: 0.8 + i * 0.12, live: 0.25, color: c }); break;
      case 'laser': this.zones.push({ x: a.x, y: FLOOR - 34, w: a.w, h: 14, warn: 0.9, live: 0.45, color: c }); if (b.phase >= 2) this.zones.push({ x: a.x, y: FLOOR - 120, w: a.w, h: 14, warn: 1.6, live: 0.4, color: c }); b.t = 1.8; break;
      case 'spikes': for (let i = -1; i <= 1; i++) this.zones.push({ x: p.x - 20 + i * 110, y: FLOOR - 70, w: 44, h: 70, warn: 0.7 + Math.abs(i) * 0.25, live: 0.5, color: c }); break;
      case 'summon': if (this.enemies.length < 3) for (const d of [-1, 1]) this.spawn(this.worldIndex > 3 ? 'flyer' : 'walker', Math.max(a.x + 10, Math.min(a.x + a.w - 40, cx + d * 160)), FLOOR - 90); break;
      case 'teleport': this.burst(cx, cy, c, 30); b.x = Math.max(a.x, Math.min(a.x + a.w - b.w, p.x + (p.x > a.x + a.w / 2 ? -220 : 220))); this.burst(b.x + b.w / 2, cy, c, 30); b.t = 0.5; break;
    }
    // Phase III finale: charged attacks rain telegraphed strikes behind them.
    if (b.phase === 3 && (b.move === 'charge' || b.move === 'leap' || b.move === 'slam')) {
      for (let i = 0; i < 3; i++) this.zones.push({ x: a.x + this.r() * (a.w - 40), y: 0, w: 40, h: FLOOR, warn: 0.9 + i * 0.15, live: 0.25, color: c });
    }
  }
  private updateShots(dt: number): void {
    const p = this.p, b = this.boss;
    for (const s of this.shots) {
      s.life -= dt;
      if (s.homing) { s.vx += Math.sign(p.x - s.x) * 260 * dt; s.vy += Math.sign(p.y + 20 - s.y) * 260 * dt; s.vx *= 0.99; s.vy *= 0.99; }
      s.x += s.vx * dt; s.y += s.vy * dt;
      if (s.friendly) {
        for (const e of this.enemies) if (s.life > 0 && hit(s.x - s.r, s.y - s.r, s.r * 2, s.r * 2, e.x, e.y, e.w, e.h)) { this.damageEnemy(e, s.dmg); s.life = 0; }
        if (b && !b.dead && s.life > 0 && hit(s.x - s.r, s.y - s.r, s.r * 2, s.r * 2, b.x, b.y, b.w, b.h)) { s.life = 0; this.damageBoss(s.dmg); }
      } else if (hit(p.x, p.y, p.w, p.h, s.x - s.r * 0.7, s.y - s.r * 0.7, s.r * 1.4, s.r * 1.4) && p.dodge <= 0) { this.damagePlayer(s.x); s.life = 0; }
    }
    this.shots = this.shots.filter((s) => s.life > 0);
  }
  private updateWaves(): void {
    if (this.enemies.length) return;
    this.wave++; maxStat('waveBest', this.wave);
    if (this.wave > 1) { this.gain(10 * this.wave); this.p.hp = Math.min(this.p.maxHp, this.p.hp + 1); }
    this.worldIndex = Math.min(7, Math.floor((this.wave - 1) / 2));
    const kinds: EnemyKind[] = this.run.mode === 'zombie' ? ['zombie', 'zombie', 'zombie', 'shooter'] : ['walker', 'jumper', 'shooter', 'flyer'];
    for (let i = 0; i < Math.min(12, 2 + this.wave); i++) {
      const left = this.p.x > 500, x = left ? 40 + i * 45 : 940 - i * 45;
      const poolSize = this.run.mode === 'zombie' ? Math.min(kinds.length, 3 + Math.floor(this.wave / 3)) : Math.min(4, 1 + Math.ceil(this.wave / 2));
      this.spawn(kinds[Math.floor(this.r() * poolSize)]!, x, FLOOR - 140);
    }
    this.say(tr(this.run.mode === 'zombie' ? 'Undead wave {0}' : 'Wave {0}', this.wave));
  }
  private stepParticles(dt: number): void {
    for (const q of this.parts) { q.life -= dt; q.x += q.vx * dt; q.y += q.vy * dt; q.vy += 500 * dt; }
    this.parts = this.parts.filter((q) => q.life > 0);
  }

  /** Ends the run once, applying rewards and progression. */
  finish(won: boolean, reason: string): void {
    if (this.result) return;
    const noHit = this.hitsTaken === 0, mode = this.run.mode;
    let stars = 0, bonus = 0;
    if (won && mode === 'story') {
      const par = this.L.length / 150 + (this.L.objective === 'boss' ? 60 : 15);
      stars = 1 + (this.p.hp >= this.p.maxHp - 1 ? 1 : 0) + (this.time <= par ? 1 : 0);
      bonus = 50 * stars + (noHit ? 100 : 0);
      addStat('levels'); if (noHit) addStat('nohit');
      const key = String(this.run.level);
      save.stars[key] = Math.max(save.stars[key] ?? 0, stars);
      save.stats.stars = Object.values(save.stars).reduce((x, y) => x + y, 0);
      save.unlocked = Math.max(save.unlocked, Math.min(32, this.run.level + 2));
    }
    if (won && this.challenge) {
      addStat('challenges');
      if (!save.challengesWon.includes(this.challenge.id)) { save.challengesWon.push(this.challenge.id); bonus += this.challenge.reward; }
    }
    if (this.secret && !save.secrets.includes(this.run.level) && mode === 'story') { save.secrets.push(this.run.level); addStat('secrets'); }
    if (mode === 'endless') maxStat('endlessBest', this.score);
    save.coins += this.coins + bonus; addStat('coins', this.coins);
    const xp = Math.max(10, (won ? 30 : 10) + this.kills * 5 + stars * 20 + (mode === 'bossrush' ? this.score * 10 : 0));
    const levels = awardXP(xp);
    persist();
    this.result = { won, reason, stars, time: this.time, coins: this.coins, bonus, xp, levels, noHit, secret: this.secret,
      score: mode === 'survival' || mode === 'zombie' ? this.wave : this.score, progress: Number.isFinite(this.L.exitX) ? Math.max(0, Math.min(100, Math.round((this.p.x / this.L.exitX) * 100))) : 0 };
    this.endDelay = won ? 1.4 : 1.1; audio.play(won ? 'win' : 'lose'); buzz(won ? 40 : 200);
  }
}

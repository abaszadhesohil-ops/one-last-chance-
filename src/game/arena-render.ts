/** Draws the duel arena and its fighters, arena-specific scenery, projectiles and HUD. */
import { ArenaState, ARENA_W, FLOOR_Y, Fighter, Atk, Move, moveData } from './arena.js';
import { drawHeroBlend, fx, Pose, VIEW_H } from './render.js';
import { glow, weather, vignette, Weather } from './fx.js';
import { tr } from '../i18n.js';
import { block } from './textures.js';
import { SKINS, SCARVES, Skin } from '../data/items.js';
import { save } from '../services/save.js';
import { ArenaDef, CLASSIC_PLATFORMS, Platform, arenaDef } from '../data/arenas.js';
import { fighterDef, KIT_ANIMS, KitId } from '../data/fighters.js';
import { arenaWeapon } from '../data/arsenal.js';
import { CharId, SpriteActor } from './sprites.js';

type Ctx = CanvasRenderingContext2D;
interface Look { skin: Skin; scarf: string; color: string; name: string; }
export interface ArenaRenderOptions {
  kits: [KitId, KitId];
  weapons: [string, string];
  arena: string;
  platforms: Platform[];
}

const STYLE_LOOKS: Record<string, { color: string; name: string }> = {
  rusher: { color: '#ef4444', name: 'RUSHER' }, tank: { color: '#f59e0b', name: 'TANK' },
  assassin: { color: '#a78bfa', name: 'ASSASSIN' }, tech: { color: '#38bdf8', name: 'TECH' },
};
const KIT_SKINS: Record<string, string> = { volt: 'classic', ember: 'ember', frost: 'frost', wraith: 'void', base: 'classic' };
const skinFor = (id: string): Skin => SKINS.find((s) => s.id === id) ?? SKINS[0]!;
const kitColor = (kit: KitId): string => fighterDef(kit).color;

/** Each device highlights its local fighter; the opponent's look follows their selected kit. */
export function looks(style = '', kits: [KitId, KitId] = ['base', 'base'], me = 0): [Look, Look] {
  return [0, 1].map((i) => {
    const kit = kits[i]!;
    const own = i === me;
    const styleLook = !own && style ? STYLE_LOOKS[style] : undefined;
    return {
      skin: own ? skinFor(save.skin) : skinFor(KIT_SKINS[kit] ?? 'classic'),
      scarf: own ? SCARVES[save.scarf] ?? '#de3730' : '#f8be00',
      color: styleLook?.color ?? kitColor(kit),
      name: own ? 'YOU' : styleLook?.name ?? 'RIVAL',
    };
  }) as [Look, Look];
}
export const LOOKS = looks();

interface ActorSlot { actor: SpriteActor; pose: Pose; from: Pose; changed: number; }
const actorFor = (id: KitId): CharId => id === 'base' ? 'volt' : id;
const isAttack = (move: Move): move is Atk => move !== 'none' && move !== 'special' && move !== 'ult';

/** Sprite actors are visual-only; all timing and hit results remain simulation-authoritative. */
export class ArenaView {
  private slots: [ActorSlot, ActorSlot] = [
    { actor: new SpriteActor('volt'), pose: 'idle', from: 'idle', changed: 0 },
    { actor: new SpriteActor('volt'), pose: 'idle', from: 'idle', changed: 0 },
  ];
  private lastTime = 0;

  get actors(): [SpriteActor, SpriteActor] { return [this.slots[0].actor, this.slots[1].actor]; }

  setKits(kits: [KitId, KitId]): void {
    this.slots = kits.map((kit) => {
      const id = actorFor(kit);
      return { actor: new SpriteActor(id), pose: 'idle', from: 'idle', changed: 0 };
    }) as [ActorSlot, ActorSlot];
    this.lastTime = 0;
  }

  attach(index: 0 | 1, imgs: Record<string, HTMLImageElement>): void { this.slots[index].actor.attach(imgs); }

  advance(time: number): void {
    const dt = this.lastTime > 0 ? Math.max(0, Math.min(0.1, time - this.lastTime)) : 0;
    this.lastTime = time;
    for (const slot of this.slots) slot.actor.update(dt);
  }

  pose(index: 0 | 1, pose: Pose, time: number): number {
    const slot = this.slots[index];
    if (pose !== slot.pose) { slot.from = slot.pose; slot.pose = pose; slot.changed = time; }
    return Math.max(0, Math.min(1, (time - slot.changed) / 0.12));
  }
}

function fighterPose(f: Fighter, s: ArenaState, i: number): Pose {
  if (f.hp <= 0) return 'defeat';
  if (s.phase === 'round' || (s.phase === 'match' && s.winner === i)) return 'victory';
  if (f.ultT > 0.4) return 'ult';
  if (f.blocking) return 'block';
  if (f.hurt > 0) return 'hurt';
  if (f.attack > 0) return f.move === 'special' ? 'ult' : 'attack';
  if (f.dash > 0) return 'slide';
  if (!f.ground) return f.vy < 0 ? 'jump' : 'fall';
  return Math.abs(f.vx) > 60 ? 'run' : 'idle';
}

function spriteClip(f: Fighter, pose: Pose, id: CharId): string {
  if (pose === 'ult') return f.ultT > 0 ? KIT_ANIMS[id].ult : KIT_ANIMS[id].special;
  if (pose === 'slide') return KIT_ANIMS[id].dash;
  if (pose === 'attack') {
    if (f.move === 'grab') return 'grab';
    if (f.move === 'air') return 'air_attack';
    return f.move === 'heavy' ? 'heavy_attack' : 'light_attack';
  }
  return pose === 'run' ? 'run' : pose;
}

function drawBackdrop(c: Ctx, def: ArenaDef, time: number): void {
  const sky = c.createLinearGradient(0, 0, 0, FLOOR_Y);
  sky.addColorStop(0, def.sky[0]); sky.addColorStop(1, def.sky[1]);
  c.fillStyle = sky; c.fillRect(0, 0, ARENA_W, VIEW_H);
  for (let i = 0; i < 12; i++) {
    const x = i * 88 - 12, h = 60 + (i * 37 % 120);
    c.fillStyle = i % 2 ? `${def.floor[0]}99` : `${def.sky[0]}cc`;
    c.fillRect(x, FLOOR_Y - h, 54, h);
    c.fillStyle = `${def.color}35`;
    for (let y = FLOOR_Y - h + 10; y < FLOOR_Y - 8; y += 18) c.fillRect(x + 9, y, 3, 5);
  }
  if (def.props === 'pillars' || def.props === 'pillars+skull' || def.props === 'arena') {
    for (const x of [50, 870]) {
      block(c, x, 130, 38, FLOOR_Y - 130, def.floor[0], def.color, 'stone');
      block(c, x - 8, 126, 54, 12, def.floor[1], def.color, 'metal');
    }
  } else if (def.props === 'crystals') {
    for (const x of [90, 820]) {
      c.fillStyle = `${def.color}bb`; c.beginPath(); c.moveTo(x, FLOOR_Y); c.lineTo(x + 28, 175); c.lineTo(x + 55, FLOOR_Y); c.fill();
    }
  } else if (def.props === 'servers') {
    for (const x of [70, 810]) {
      block(c, x, 170, 80, 190, def.floor[0], def.color, 'metal');
      for (let y = 190; y < 345; y += 28) { c.fillStyle = def.color; c.fillRect(x + 12, y, 56, 3); }
    }
  } else if (def.props === 'torches') {
    for (const x of [120, 800]) {
      glow(c, x, 190, 48, '#ff7a4d', 0.42 + Math.sin(time * 8 + x) * 0.08);
      c.fillStyle = '#ffba38'; c.beginPath(); c.arc(x, 190, 7, 0, Math.PI * 2); c.fill();
    }
  }
}

function drawShot(c: Ctx, shot: ArenaState['shots'][number]): void {
  c.save(); c.strokeStyle = shot.color; c.fillStyle = shot.color; c.shadowColor = shot.color; c.shadowBlur = 18;
  if (shot.windup && shot.windup > 0 && shot.kind === 'beam') {
    c.globalAlpha = 0.24 + Math.sin(shot.windup * 24) * 0.08;
    c.lineWidth = 3; c.beginPath(); c.moveTo(shot.x, shot.y);
    c.lineTo(Math.max(0, Math.min(ARENA_W, shot.x + Math.sign(shot.vx) * ARENA_W)), shot.y); c.stroke();
    c.globalAlpha = 0.9; c.beginPath(); c.arc(shot.x, shot.y, shot.r * 1.2, 0, Math.PI * 2); c.stroke();
  } else if (shot.kind === 'beam') {
    c.globalAlpha = 0.82; c.lineWidth = shot.r * 1.5; c.beginPath(); c.moveTo(shot.x - Math.sign(shot.vx) * 44, shot.y); c.lineTo(shot.x + Math.sign(shot.vx) * 44, shot.y); c.stroke();
    c.strokeStyle = '#fff'; c.lineWidth = 3; c.stroke();
  } else if (shot.kind === 'shockwave') {
    c.globalAlpha = 0.8; c.lineWidth = 5; c.beginPath(); c.ellipse(shot.x, shot.y, shot.r * 1.5, shot.r * 0.5, 0, 0, Math.PI * 2); c.stroke();
    c.beginPath(); c.moveTo(shot.x - shot.r, shot.y); c.lineTo(shot.x + shot.r, shot.y); c.stroke();
  } else if (shot.kind === 'cloud') {
    c.globalAlpha = 0.3 + Math.min(0.35, shot.life * 0.25); c.beginPath(); c.arc(shot.x, shot.y, shot.r, 0, Math.PI * 2); c.fill();
    c.globalAlpha = 0.75; c.lineWidth = 2; c.beginPath(); c.arc(shot.x, shot.y, shot.r * (0.72 + Math.sin(shot.life * 9) * 0.08), 0, Math.PI * 2); c.stroke();
  } else if (shot.kind === 'wave') {
    c.beginPath(); c.arc(shot.x, shot.y, shot.r, -0.9, 0.9); c.stroke(); c.lineWidth = 4; c.stroke();
  } else if (shot.kind === 'spear' || shot.kind === 'arrow') {
    const dir = Math.sign(shot.vx);
    c.beginPath(); c.moveTo(shot.x + dir * shot.r, shot.y); c.lineTo(shot.x - dir * shot.r, shot.y - shot.r * 0.6); c.lineTo(shot.x - dir * shot.r, shot.y + shot.r * 0.6); c.closePath(); c.fill();
  } else if (shot.kind === 'toxin') {
    c.globalAlpha = 0.72; c.beginPath(); c.arc(shot.x, shot.y, shot.r, 0, Math.PI * 2); c.fill();
    c.globalAlpha = 0.9; c.beginPath(); c.arc(shot.x, shot.y, shot.r * 0.45, 0, Math.PI * 2); c.stroke();
  } else {
    c.globalAlpha = 0.75; c.beginPath(); c.arc(shot.x, shot.y, shot.r, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#fff'; c.globalAlpha = 0.8; c.beginPath(); c.arc(shot.x, shot.y, shot.r * 0.38, 0, Math.PI * 2); c.fill();
  }
  c.restore();
}

function drawHeavyFx(c: Ctx, x: number, y: number, face: number, weaponId: string, phase: number): void {
  const weapon = arenaWeapon(weaponId);
  c.save(); c.translate(x, y); c.scale(face, 1); c.strokeStyle = weapon.color;
  c.fillStyle = weapon.color; c.lineCap = 'round'; c.lineJoin = 'round';
  c.globalAlpha = Math.max(0.2, 1 - Math.abs(phase - 0.62) * 1.8);
  c.shadowColor = weapon.color; c.shadowBlur = 14; c.lineWidth = 5;
  switch (weapon.heavy) {
    case 'katana':
      for (let i = 0; i < 3; i++) { c.globalAlpha *= 0.9 - i * 0.2; c.beginPath(); c.moveTo(-2 + i * 4, -47 + i * 7); c.quadraticCurveTo(28, -65 + i * 9, 48 - i * 4, -25 + i * 8); c.stroke(); }
      break;
    case 'inferno': c.beginPath(); c.arc(8, -30, 32, -1.1, 0.8); c.stroke(); c.beginPath(); c.arc(8, -30, 24, -1, 0.65); c.stroke(); break;
    case 'reaper': c.beginPath(); c.arc(0, -28, 43, -1.15, 0.6); c.stroke(); c.beginPath(); c.moveTo(25, -8); c.lineTo(42, -23); c.lineTo(46, -2); c.stroke(); break;
    case 'quake':
      if (phase < 0.68) {
        c.globalAlpha = 0.3 + phase * 0.55; c.strokeStyle = '#ffd166'; c.lineWidth = 3;
        c.beginPath(); c.ellipse(12, 2, 18 + phase * 18, 7 + phase * 4, 0, 0, Math.PI * 2); c.stroke();
        c.beginPath(); c.moveTo(11, -18); c.lineTo(11, -2); c.stroke();
      } else {
        c.lineWidth = 7; c.beginPath(); c.moveTo(-18, -5); c.lineTo(0, -14); c.lineTo(15, -4); c.lineTo(30, -12); c.stroke();
      }
      break;
    case 'bow':
      c.beginPath(); c.moveTo(0, -46); c.quadraticCurveTo(34, -27, 0, -8); c.stroke();
      c.beginPath(); c.moveTo(6, -27); c.lineTo(43, -27); c.stroke();
      if (phase < 0.7) { c.globalAlpha = 0.25 + phase * 0.6; c.beginPath(); c.arc(42, -27, 4 + phase * 5, 0, Math.PI * 2); c.stroke(); }
      break;
    case 'frost': c.lineWidth = 6; c.beginPath(); c.moveTo(0, -28); c.lineTo(50, -28); c.moveTo(41, -36); c.lineTo(51, -28); c.lineTo(41, -20); c.stroke(); break;
    case 'toxic': for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(9, -23 + i * 7); c.lineTo(34, -38 + i * 10); c.stroke(); } break;
    case 'plasma': c.lineWidth = 8; c.beginPath(); c.moveTo(2, -28); c.lineTo(50, -28); c.stroke(); c.lineWidth = 2; c.beginPath(); c.moveTo(2, -28); c.lineTo(50, -28); c.strokeStyle = '#fff'; c.stroke(); break;
    default: c.beginPath(); c.arc(4, -30, 30, -0.9, 0.65); c.stroke();
  }
  c.restore();
}

/** `w` and `h` are the canvas size in pixels. */
export function renderArena(c: Ctx, s: ArenaState, w: number, h: number, t: number, me: number, style = '', view = new ArenaView(), options?: ArenaRenderOptions): void {
  const kits = options?.kits ?? [s.f[0].char, s.f[1].char];
  const config: ArenaRenderOptions = options ?? { kits, weapons: [s.f[0].weapon, s.f[1].weapon], arena: 'training', platforms: CLASSIC_PLATFORMS };
  const def = arenaDef(config.arena);
  const look = looks(style, config.kits, me);
  const k = Math.min(w / ARENA_W, h / VIEW_H), ox = (w - ARENA_W * k) / 2, oy = (h - VIEW_H * k) / 2;
  c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#080d1d'; c.fillRect(0, 0, w, h);
  c.save(); c.translate(ox, oy); c.scale(k, k); c.beginPath(); c.rect(0, 0, ARENA_W, VIEW_H); c.clip();
  const sh = fx.shake ? (Math.random() - 0.5) * fx.shake : 0;
  drawBackdrop(c, def, t);
  const weatherKind: Weather | null = def.weather === 'none' ? null : def.weather === 'dust' ? 'sand' : def.weather === 'sparks' ? 'embers' : def.weather;
  if (weatherKind) weather(c, weatherKind, t, 0, ARENA_W, VIEW_H);
  c.translate(sh, sh - 55);
  block(c, -20, FLOOR_Y, ARENA_W + 40, 160, def.floor[0], def.floor[1], def.props === 'crystals' ? 'ice' : 'neon');
  for (const p of config.platforms) { glow(c, p.x + p.w / 2, p.y + 14, p.w * 0.6, def.color, 0.3); block(c, p.x, p.y, p.w, 16, def.floor[0], def.color, 'metal'); }

  view.advance(t);
  s.f.forEach((f, i) => {
    const index = i as 0 | 1, id = view.actors[index].id, pose = fighterPose(f, s, i), mix = view.pose(index, pose, t);
    const x = f.x + 11, y = f.y + 54, currentLook = look[i]!, weaponColor = arenaWeapon(f.weapon).color;
    c.fillStyle = 'rgba(0,0,0,0.35)'; c.beginPath(); c.ellipse(x, y + 1, 18, 4, 0, 0, 7); c.fill();
    const charged = f.energy >= 1 || f.ult >= 1;
    glow(c, x, y - 28, charged ? 58 : 36, f.ult >= 1 ? '#f8be00' : currentLook.color, charged ? 0.55 + Math.sin(t * 8) * 0.2 : 0.25);
    const flashing = f.invuln > 0 && Math.floor(t * 30) % 2 === 0;
    const attackPhase = f.attack > 0 && isAttack(f.move) ? 1 - f.attack / moveData(f, f.move).atk : -1;
    if (view.actors[index].ready) {
      const clip = spriteClip(f, pose, id); view.actors[index].play(clip);
      if (f.dash > 0) view.actors[index].draw(c, x - f.face * 34, y, f.face, 0.3, flashing);
      view.actors[index].draw(c, x, y, f.face, 1, flashing);
    } else {
      const body: Skin = { ...currentLook.skin, outline: currentLook.color };
      if (f.dash > 0) drawHeroBlend(c, x - f.face * 34, y, f.face, 'slide', pose, mix, f.anim, body, currentLook.scarf, weaponColor);
      drawHeroBlend(c, x, y, f.face, 'idle', pose, mix, f.anim, body, currentLook.scarf, weaponColor, 1, attackPhase);
    }
    if (f.move === 'heavy' && f.attack > 0 && attackPhase >= 0.05 && attackPhase <= 0.94) drawHeavyFx(c, x, y - 30, f.face, f.weapon, attackPhase);
    if (f.blocking) { c.strokeStyle = '#67e8f9'; c.lineWidth = 3; c.globalAlpha = 0.8; c.beginPath(); c.arc(x, y - 27, 34, 0, Math.PI * 2); c.stroke(); c.globalAlpha = 1; }
    if (i === me) { c.fillStyle = currentLook.color; c.beginPath(); c.moveTo(x - 6, y - 74); c.lineTo(x + 6, y - 74); c.lineTo(x, y - 66); c.fill(); }
  });
  for (const shot of s.shots) drawShot(c, shot);
  fx.draw(c);
  c.translate(-sh, 55 - sh);
  vignette(c, ARENA_W, VIEW_H);
  if (fx.flash > 0) { c.fillStyle = `rgba(255,255,255,${fx.flash})`; c.fillRect(0, 0, ARENA_W, VIEW_H); }
  drawHud(c, s, me, look, t);
  c.restore();
}

function drawHud(c: Ctx, s: ArenaState, me: number, LOOK: [Look, Look], t: number): void {
  s.f.forEach((f, i) => {
    const look = LOOK[i]!, bw = 330, x = i ? ARENA_W - 24 - bw : 24;
    const bar = (yy: number, hh: number, v: number, col: string, glowReady = false) => {
      c.fillStyle = '#080d1dd0'; c.fillRect(x, yy, bw, hh); c.fillStyle = col;
      const len = (bw - 4) * Math.max(0, Math.min(1, v));
      c.fillRect(i ? x + bw - 2 - len : x + 2, yy + 2, len, hh - 4);
      if (glowReady && v >= 1) { glow(c, i ? x + bw - 30 : x + 30, yy + hh / 2, 26, '#f8be00', 0.4 + Math.sin(t * 9) * 0.25); }
    };
    bar(18, 16, f.hp / 100, look.color);
    bar(38, 7, f.energy, f.energy >= 1 ? '#d2bbff' : '#6001d1', true);
    bar(49, 7, f.ult, '#f8be00', true);
    c.font = '800 13px "Exo 2",system-ui,sans-serif'; c.textAlign = i ? 'right' : 'left'; c.fillStyle = '#fff';
    c.fillText(`${tr(look.name)}${i === me ? ` (${tr('YOU')})` : ''}  ${'●'.repeat(f.wins)}${'○'.repeat(Math.max(0, 2 - f.wins))}`, i ? x + bw : x, 70);
    if (f.ult >= 1) { c.font = '700 10px "Exo 2",system-ui,sans-serif'; c.fillStyle = '#f8be00'; c.fillText(tr('ULT READY'), i ? x + bw : x, 63); }
    if (f.comboT2 > 0 && f.chain >= 2 && s.phase === 'fight') {
      const cx = i ? ARENA_W - 60 : 60, cy = 108;
      c.font = 'italic 900 26px "Exo 2",system-ui,sans-serif';
      c.lineWidth = 5; c.strokeStyle = '#080d1d'; c.strokeText(`${f.chain}`, cx, cy); c.fillStyle = '#f8be00'; c.fillText(`${f.chain}`, cx, cy);
      c.font = '800 10px "Exo 2",system-ui,sans-serif'; c.fillStyle = '#fff';
      c.fillText(tr('COMBO'), i ? ARENA_W - 46 : 46, cy + 12);
    }
  });
  c.textAlign = 'center'; c.fillStyle = '#fff'; c.font = '900 30px "Exo 2",system-ui,sans-serif'; c.fillText(String(Math.max(0, Math.ceil(s.clock))), ARENA_W / 2, 40);
  const banner = s.phase === 'ready' ? (s.t > 0.8 ? tr('ROUND {0}', s.round) : tr('FIGHT!'))
    : s.phase === 'fight' ? '' : s.winner < 0 ? tr('DRAW')
      : tr(s.phase === 'match' ? '{0} WINS THE MATCH' : '{0} WINS THE ROUND', tr(LOOK[s.winner]!.name));
  if (banner) { c.font = 'italic 900 46px "Exo 2",system-ui,sans-serif'; c.lineWidth = 8; c.strokeStyle = '#080d1d'; c.strokeText(banner, ARENA_W / 2, 140); c.fillStyle = '#f8be00'; c.fillText(banner, ARENA_W / 2, 140); }
}

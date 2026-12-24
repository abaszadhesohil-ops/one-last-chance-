/** Canvas renderer: parallax art, level geometry, animated stickmen, bosses, effects. */
import { WORLDS } from '../data/worlds.js';
import { SCARVES, Skin } from '../data/items.js';
import { tr } from '../i18n.js';
import { save } from '../services/save.js';
import { World, Boss, Enemy } from './world.js';
import { FLOOR, Solid } from './level.js';
import { Effects, glow, weather, vignette, WEATHER } from './fx.js';
import { block, WORLD_MATERIAL } from './textures.js';

export const fx = new Effects();

export const VIEW_H = 450;
const LIFT = 55;
export const images: Record<string, HTMLImageElement> = {};
type Ctx = CanvasRenderingContext2D;
export type Pose = 'idle' | 'walk' | 'run' | 'jump' | 'fall' | 'attack' | 'hurt' | 'victory' | 'defeat' | 'slide' | 'swing' | 'wall' | 'block' | 'ult';

const line = (c: Ctx, pts: number[]) => { c.beginPath(); c.moveTo(pts[0]!, pts[1]!); for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i]!, pts[i + 1]!); c.stroke(); };

/** The renderer only needs these three fields; full Skins and kit-derived looks both satisfy it. */
export type SkinLook = Pick<Skin, 'body' | 'outline' | 'eye'> & Partial<Pick<Skin, 'accent' | 'motif'>>;

export interface LimbTargets { lean: number; hipY: number; legA: number[]; legB: number[]; armA: number[]; armB: number[]; breathe: number; }
const IDLE_TARGETS: LimbTargets = { lean: 0, hipY: -22, legA: [-6, 0], legB: [6, 0], armA: [-9, -24], armB: [9, -24], breathe: 0 };
const mix1 = (a: number, b: number, k: number) => a + (b - a) * k;
function mixTargets(A: LimbTargets, B: LimbTargets, k: number): LimbTargets {
  return {
    lean: mix1(A.lean, B.lean, k), hipY: mix1(A.hipY, B.hipY, k), breathe: mix1(A.breathe, B.breathe, k),
    legA: A.legA.map((v, i) => mix1(v, B.legA[i]!, k)), legB: A.legB.map((v, i) => mix1(v, B.legB[i]!, k)),
    armA: A.armA.map((v, i) => mix1(v, B.armA[i]!, k)), armB: A.armB.map((v, i) => mix1(v, B.armB[i]!, k)),
  };
}

/** Procedural limb targets per pose. `attackPhase` (0..1) drives anticipation → strike → follow-through. */
export function limbTargets(pose: Pose, t: number, attackPhase = -1): LimbTargets {
  const T: LimbTargets = { ...IDLE_TARGETS, breathe: Math.sin(t * 3) * 1 };
  if (pose === 'run' || pose === 'walk') {
    const f = pose === 'run' ? 14 : 9, s = Math.sin(t * f), a = pose === 'run' ? 15 : 9;
    T.lean = pose === 'run' ? 7 : 2; T.legA = [s * a, -Math.max(0, Math.cos(t * f)) * 9]; T.legB = [-s * a, -Math.max(0, -Math.cos(t * f)) * 9];
    T.armA = [-s * a, -26]; T.armB = [s * a, -26]; T.breathe = Math.abs(s) * 2;
  } else if (pose === 'jump') { T.legA = [-9, -8]; T.legB = [8, -13]; T.armA = [-12, -46]; T.armB = [13, -44]; }
  else if (pose === 'fall') { T.legA = [-10, -3]; T.legB = [9, -6]; T.armA = [-17, -38]; T.armB = [17, -38]; }
  else if (pose === 'hurt') { T.lean = -9; T.legA = [-3, -2]; T.legB = [12, -6]; T.armA = [-18, -42]; T.armB = [6, -46]; }
  else if (pose === 'victory') { const h = Math.abs(Math.sin(t * 5)) * 4; T.armA = [-15, -58 - h]; T.armB = [15, -58 - h]; T.legA = [-10, 0]; T.legB = [10, 0]; }
  else if (pose === 'slide') { T.lean = -14; T.hipY = -9; T.legA = [18, 0]; T.legB = [13, -7]; T.armA = [-20, -4]; T.armB = [3, -12]; }
  else if (pose === 'swing') { T.armA = [0, -58]; T.armB = [3, -58]; T.legA = [-10, -7]; T.legB = [-4, -2]; }
  else if (pose === 'wall') { T.legA = [10, -4]; T.legB = [8, -15]; T.armA = [13, -42]; T.armB = [-10, -26]; }
  else if (pose === 'block') { T.lean = -3; T.legA = [-11, -2]; T.legB = [11, -4]; T.armA = [7, -34]; T.armB = [11, -26]; }
  else if (pose === 'ult') { T.legA = [-13, -3]; T.legB = [13, -3]; T.armA = [-7, -60 + Math.sin(t * 20) * 3]; T.armB = [7, -60 - Math.sin(t * 20) * 3]; T.lean = 0; }
  else if (pose === 'attack') {
    // Wind back (anticipation) → lunge (strike) → settle (follow-through), with weight shift.
    const ph = attackPhase < 0 ? 0.75 : Math.max(0, Math.min(1, attackPhase));
    if (ph < 0.35) { const k = ph / 0.35; T.lean = -6 * k; T.armB = [-10 - 6 * k, -30 - 6 * k]; T.legA = [-10 - 2 * k, 0]; T.legB = [10 + 2 * k, 0]; }
    else if (ph < 0.7) { const k = (ph - 0.35) / 0.35; T.lean = -6 + 14 * k; T.armB = [-16 + 42 * k, -36 + 34 * k]; T.legA = [-12 - 2 * k, 0]; T.legB = [12 + 4 * k, 0]; }
    else { const k = (ph - 0.7) / 0.3; T.lean = 8 - 8 * k; T.armB = [26 - 6 * k, -2 + 20 * k]; T.legA = [-14 + 2 * k, 0]; T.legB = [16 - 4 * k, 0]; }
    T.armA = [4, -26];
  }
  return T;
}

/** Shared stickman body render at already-computed limb targets. */
function renderHeroBody(c: Ctx, pose: Pose, t: number, T: LimbTargets, skin: SkinLook, scarf: string, weaponColor: string): void {
  const { lean, hipY, legA, legB, armA, armB, breathe } = T;
  if (pose === 'defeat') { c.translate(0, -5); c.rotate(-Math.PI / 2 * Math.min(1, t * 3)); }
  const neckX = lean, neckY = hipY - 20 + breathe * 0.4, headY = neckY - 10;
  const swinging = pose === 'attack';
  // scarf trails behind
  c.strokeStyle = scarf; c.lineWidth = 5;
  c.beginPath(); c.moveTo(neckX, neckY + 1);
  const flow = pose === 'idle' ? 1 : 2;
  c.bezierCurveTo(neckX - 10, neckY - 2 + Math.sin(t * 8) * 3, neckX - 18, neckY + 4 - Math.sin(t * 9) * 4 * flow, neckX - 24 - flow * 6, neckY + 1 + Math.sin(t * 10) * 5);
  c.stroke();
  const limbs = () => {
    line(c, [0, hipY, legA[0]! / 2 + 2, hipY / 2 + legA[1]! / 2, legA[0]!, legA[1]!]); line(c, [0, hipY, legB[0]! / 2 + 2, hipY / 2 + legB[1]! / 2, legB[0]!, legB[1]!]);
    line(c, [0, hipY, neckX, neckY]);
    line(c, [neckX, neckY + 3, (neckX + armA[0]!) / 2 - 2, (neckY + armA[1]!) / 2 + 3, armA[0]!, armA[1]!]); line(c, [neckX, neckY + 3, (neckX + armB[0]!) / 2, (neckY + armB[1]!) / 2 + 3, armB[0]!, armB[1]!]);
  };
  c.strokeStyle = skin.outline; c.lineWidth = 8; limbs();
  c.fillStyle = skin.outline; c.beginPath(); c.arc(neckX, headY, 10.5, 0, 7); c.fill();
  c.strokeStyle = skin.body; c.lineWidth = 5.5; limbs();
  c.fillStyle = skin.body; c.beginPath(); c.arc(neckX, headY, 9, 0, 7); c.fill();
  c.fillStyle = skin.eye;
  if (pose === 'defeat') { c.fillRect(neckX + 1, headY - 1, 7, 1.5); }
  else { line2(c, neckX + 1, headY - 2, skin.eye); line2(c, neckX + 6, headY - 2, skin.eye); }
  if (skin.accent && skin.motif) {
    c.save(); c.strokeStyle = skin.accent; c.fillStyle = skin.accent; c.lineWidth = 2.5; c.shadowColor = skin.accent; c.shadowBlur = 7;
    switch (skin.motif) {
      case 'crest': line(c, [-8, headY - 7, -4, headY - 13, 0, headY - 7, 4, headY - 13, 8, headY - 7]); break;
      case 'visor': c.strokeRect(-8, headY - 3, 17, 5); break;
      case 'halo': c.beginPath(); c.ellipse(0, headY - 14, 15, 4, 0, Math.PI, Math.PI * 2); c.stroke(); break;
      case 'horns': line(c, [-6, headY - 5, -11, headY - 13, -13, headY - 17]); line(c, [6, headY - 5, 11, headY - 13, 13, headY - 17]); break;
      case 'circuit': line(c, [-2, neckY + 2, -2, hipY + 6, 5, hipY + 2]); line(c, [3, neckY + 4, 7, neckY + 8, 7, hipY + 2]); break;
      case 'armor':
        c.beginPath(); c.moveTo(-12, neckY + 4); c.lineTo(-7, neckY + 1); c.lineTo(-4, neckY + 9); c.lineTo(-10, neckY + 12); c.closePath(); c.fill();
        c.beginPath(); c.moveTo(12, neckY + 4); c.lineTo(7, neckY + 1); c.lineTo(4, neckY + 9); c.lineTo(10, neckY + 12); c.closePath(); c.fill(); break;
      case 'flame': line(c, [-7, neckY + 1, -12, neckY - 6, -11, neckY - 12]); line(c, [8, neckY + 3, 13, neckY - 3, 12, neckY - 9]); break;
      case 'wings': line(c, [-5, neckY + 5, -15, neckY + 8, -21, neckY + 1]); line(c, [-14, neckY + 7, -19, neckY + 12]); line(c, [5, neckY + 5, 15, neckY + 8, 21, neckY + 1]); line(c, [14, neckY + 7, 19, neckY + 12]); break;
      case 'rune': line(c, [0, neckY + 4, 0, hipY + 4]); line(c, [-4, neckY + 9, 4, neckY + 9]); line(c, [-3, hipY + 1, 3, hipY + 1]); break;
      case 'star': {
        c.beginPath();
        for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 2.5 : 5; const x = Math.cos(a) * r, y = neckY + 9 + Math.sin(a) * r; if (!i) c.moveTo(x, y); else c.lineTo(x, y); }
        c.closePath(); c.fill(); break;
      }
    }
    c.restore();
  }
  if (weaponColor && (swinging || pose === 'run' || pose === 'idle' || pose === 'walk')) {
    const hx = armB[0]!, hy = armB[1]!;
    c.strokeStyle = weaponColor; c.lineWidth = 3; c.shadowColor = weaponColor; c.shadowBlur = 8;
    line(c, swinging ? [hx, hy, hx + 24, hy - 4] : [hx, hy, hx + 14, hy + 16]);
    if (swinging) { c.lineWidth = 4; c.globalAlpha = 0.7; c.beginPath(); c.arc(4, neckY + 4, 40, -1.2, 0.9); c.stroke(); }
  }
}

/** Draws the hero with feet at (x, y). `attackPhase` (0..1) animates the swing timeline. */
export function drawHero(c: Ctx, x: number, y: number, face: number, pose: Pose, t: number, skin: SkinLook, scarf: string, weaponColor: string, scale = 1, attackPhase = -1): void {
  c.save(); c.translate(x, y); c.scale(face * scale, scale); c.lineCap = 'round'; c.lineJoin = 'round';
  renderHeroBody(c, pose, t, limbTargets(pose, t, attackPhase), skin, scarf, weaponColor);
  c.restore();
}

/** Smooth pose transition: blends the previous pose into the new one (no snapping). */
export function drawHeroBlend(c: Ctx, x: number, y: number, face: number, poseFrom: Pose, poseTo: Pose, mix: number, t: number, skin: SkinLook, scarf: string, weaponColor: string, scale = 1, attackPhase = -1): void {
  c.save(); c.translate(x, y); c.scale(face * scale, scale); c.lineCap = 'round'; c.lineJoin = 'round';
  const T = mix < 1 ? mixTargets(limbTargets(poseFrom, t), limbTargets(poseTo, t, attackPhase), Math.max(0, Math.min(1, mix))) : limbTargets(poseTo, t, attackPhase);
  renderHeroBody(c, poseTo, t, T, skin, scarf, weaponColor);
  c.restore();
}
const line2 = (c: Ctx, x: number, y: number, color: string) => { c.fillStyle = color; c.beginPath(); c.ellipse(x, y, 2.4, 1.4, 0.3, 0, 7); c.fill(); };

export function heroPose(w: World): Pose {
  const p = w.p;
  if (w.result) return w.result.won ? 'victory' : 'defeat';
  if (p.hurt > 0) return 'hurt';
  if (p.attack > 0) return 'attack';
  if (p.rope) return 'swing';
  if (p.slide > 0) return 'slide';
  if (!p.onGround) return p.wall ? 'wall' : p.vy < 0 ? 'jump' : 'fall';
  return Math.abs(p.vx) > 200 ? 'run' : Math.abs(p.vx) > 30 ? 'walk' : 'idle';
}

function drawEnemy(c: Ctx, e: Enemy, t: number): void {
  const col = e.hurt > 0 ? '#ffffff' : {
    walker: '#ef4444', jumper: '#f97316', shooter: '#d946ef', flyer: '#38bdf8', zombie: '#65a30d',
    brute: '#b7793b', assassin: '#e11d82', sniper: '#fb7185',
  }[e.kind];
  c.save(); c.translate(e.x + e.w / 2, e.y + e.h); c.lineCap = 'round';
  if (e.kind === 'flyer') {
    c.fillStyle = '#0b1020'; c.strokeStyle = col; c.lineWidth = 2.5;
    c.beginPath(); c.ellipse(0, -12, 14, 10, 0, 0, 7); c.fill(); c.stroke();
    const f = Math.sin(t * 18) * 8; line(c, [-13, -14, -26, -18 + f]); line(c, [13, -14, 26, -18 + f]);
    c.fillStyle = col; c.fillRect(-5, -14, 10, 3);
  } else if (e.kind === 'zombie') {
    const drag = Math.sin(e.t * 4) * (e.vx ? 3 : 0);
    c.strokeStyle = '#365314'; c.lineWidth = 9;
    line(c, [-7, -1, -12 + drag, -18, -5, -31, -8, -42]);
    line(c, [6, -1, 12 - drag, -16, 8, -29, 12, -39]);
    c.strokeStyle = col; c.lineWidth = 5;
    line(c, [-7, -1, -12 + drag, -18, -5, -31, -8, -42]);
    line(c, [6, -1, 12 - drag, -16, 8, -29, 12, -39]);
    c.fillStyle = '#25310f'; c.strokeStyle = col; c.lineWidth = 2;
    c.beginPath(); c.ellipse(1, -37, 11, 10, -0.12, 0, Math.PI * 2); c.fill(); c.stroke();
    c.fillStyle = '#fef08a'; c.fillRect(-5, -40, 3, 2); c.fillRect(4, -40, 3, 2);
    c.strokeStyle = '#d9f99d'; c.lineWidth = 1.5; line(c, [-4, -32, 0, -30, 4, -33]);
    c.strokeStyle = '#365314'; c.lineWidth = 3; line(c, [-5, -20, 2, -18, -1, -13]);
  } else if (e.kind === 'brute') {
    const step = Math.sin(e.t * 5) * (e.vx ? 5 : 0);
    c.lineCap = 'square'; c.strokeStyle = '#422719'; c.lineWidth = 11;
    line(c, [-9, 0, -12 + step, -22, -9, -38]); line(c, [9, 0, 12 - step, -22, 9, -38]);
    c.fillStyle = '#402719'; c.strokeStyle = col; c.lineWidth = 3;
    c.fillRect(-14, -44, 28, 30); c.strokeRect(-14, -44, 28, 30);
    c.fillStyle = '#78350f'; c.fillRect(-18, -42, 8, 12); c.fillRect(10, -42, 8, 12);
    c.beginPath(); c.arc(0, -53, 12, 0, Math.PI * 2); c.fill(); c.stroke();
    c.fillStyle = '#fef3c7'; c.fillRect(e.dir > 0 ? 2 : -6, -55, 5, 3);
    c.fillStyle = col; c.fillRect(-4, -17, 8, 3);
  } else if (e.kind === 'assassin') {
    const lean = Math.sin(e.t * 16) * (Math.abs(e.vx) > 100 ? 7 : 2);
    if (e.t > 1.2 && e.t < 1.5) { c.shadowColor = col; c.shadowBlur = 14; }
    c.strokeStyle = '#34102a'; c.lineWidth = 8;
    line(c, [-5, 0, -8 + lean, -16, -3, -30]); line(c, [5, 0, 9 - lean, -15, 4, -30]);
    c.fillStyle = '#260d26'; c.strokeStyle = col; c.lineWidth = 2;
    c.beginPath(); c.moveTo(-9, -41); c.lineTo(0, -53); c.lineTo(10, -41); c.lineTo(7, -21); c.lineTo(-7, -21); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = '#fbcfe8'; c.fillRect(e.dir > 0 ? 1 : -5, -43, 5, 2);
    c.strokeStyle = col; c.lineWidth = 2; line(c, [e.dir * 8, -30, e.dir * 22, -35]); line(c, [-e.dir * 7, -29, -e.dir * 18, -35]);
  } else if (e.kind === 'sniper') {
    const bob = Math.sin(e.t * 6) * (e.vx ? 3 : 0);
    c.strokeStyle = '#551328'; c.lineWidth = 7;
    line(c, [-6, 0, -8 + bob, -18, -5, -30]); line(c, [6, 0, 8 - bob, -18, 5, -30]);
    c.fillStyle = '#321425'; c.strokeStyle = col; c.lineWidth = 2;
    c.fillRect(-9, -42, 18, 23); c.strokeRect(-9, -42, 18, 23);
    c.beginPath(); c.arc(0, -49, 9, 0, Math.PI * 2); c.fill(); c.stroke();
    c.fillStyle = e.t > 2 ? '#fff' : col; c.fillRect(e.dir > 0 ? 1 : -5, -51, 5, 3);
    c.strokeStyle = e.t > 2 ? '#ff334f' : col; c.lineWidth = 3; line(c, [e.dir * 8, -29, e.dir * 29, -31]);
    c.lineWidth = 2; line(c, [e.dir * 17, -35, e.dir * 17, -27]);
  } else {
    const s = Math.sin(e.t * 10) * (e.vx ? 8 : 0);
    for (const [width, color] of [[7, col], [4, '#12070a']] as const) {
      c.strokeStyle = color; c.lineWidth = width;
      line(c, [s, 0, 0, -16, -s, 0]); line(c, [0, -16, 0, -30]); line(c, [e.dir * 14, -20 - s / 2, 0, -27, -e.dir * 9, -18 + s / 2]);
    }
    c.fillStyle = '#12070a'; c.strokeStyle = col; c.lineWidth = 2; c.beginPath(); c.arc(0, -35, 8, 0, 7); c.fill(); c.stroke();
    c.fillStyle = col; c.fillRect(e.dir > 0 ? 0 : -7, -38, 7, 3);
    if (e.kind === 'shooter') c.fillRect(e.dir * 8, -24, e.dir * 14, 5);
    if (e.kind === 'jumper') line(c, [-6, -44, 0, -40, 6, -44]);
  }
  if (e.marked) { c.fillStyle = '#ff2d2d'; c.beginPath(); c.moveTo(-6, -58); c.lineTo(6, -58); c.lineTo(0, -48); c.fill(); }
  c.restore();
}

export function drawBoss(c: Ctx, b: Boss, t: number): void {
  const { color, glow, shape } = b.def, s = b.def.size;
  c.save(); c.translate(b.x + b.w / 2, b.y + b.h); c.scale(b.dir * s, s);
  const bob = Math.sin(t * 3) * 3;
  c.lineJoin = 'round'; c.lineCap = 'round';
  c.fillStyle = b.hurt > 0 ? '#ffffff' : color; c.strokeStyle = glow; c.lineWidth = 3;
  c.shadowColor = glow; c.shadowBlur = b.state === 'windup' ? 26 : 8;
  const poly = (p: number[]) => { c.beginPath(); c.moveTo(p[0]!, p[1]! + bob); for (let i = 2; i < p.length; i += 2) c.lineTo(p[i]!, p[i + 1]! + bob); c.closePath(); c.fill(); c.stroke(); };
  const circ = (x: number, y: number, r: number) => { c.beginPath(); c.arc(x, y + bob, r, 0, 7); c.fill(); c.stroke(); };
  const limb = (pts: number[]) => { c.lineWidth = 12; c.strokeStyle = glow; line(c, pts); c.lineWidth = 7; c.strokeStyle = color; line(c, pts); c.lineWidth = 3; c.strokeStyle = glow; };
  const legs = (spread: number) => { limb([-spread, 0, -12, -35 + bob]); limb([spread, 0, 12, -35 + bob]); };
  let head = -84;
  if (shape === 0) { legs(20); circ(0, -52, 30); circ(4, -90, 15); circ(30, -45, 13); circ(-30, -45, 13); head = -92; }
  else if (shape === 1) { legs(24); poly([-34, -80, 34, -80, 26, -30, -26, -30]); poly([-14, -102, 14, -102, 14, -80, -14, -80]); poly([30, -72, 52, -60, 48, -30, 32, -34]); head = -92; }
  else if (shape === 2) { poly([-40, 0, -14, -40, -20, -70, 0, -96, 20, -70, 14, -40, 40, 0, 10, -12, 0, 0, -10, -12]); c.lineWidth = 5; line(c, [-16, -62, -44, -90, -38, -104]); line(c, [16, -62, 44, -90, 38, -104]); head = -74; }
  else if (shape === 3) { poly([-28, 0, -16, -70, 16, -70, 28, 0]); poly([-24, -70, -16, -104, 16, -104, 24, -70, 10, -80, -10, -80]); c.lineWidth = 4; line(c, [34, 0, 34, -100]); circ(34, -104, 7); head = -86; }
  else if (shape === 4) { poly([-44, -40, -10, -90, 30, -80, 46, -50, 14, -52, 44, -26, 10, -10, -30, -14, -56, 0, -50, -28, -62, -54]); head = -68; }
  else if (shape === 5) { c.globalAlpha = 0.85 + Math.sin(t * 20) * 0.15; poly([0, -100, 18, -76, 34, -20, 18, -30, 10, -4, 0, -28, -10, -4, -18, -30, -34, -20, -18, -76]); head = -76; }
  else if (shape === 6) { legs(26); poly([-44, -66, -24, -92, 24, -92, 44, -66, 28, -30, -28, -30]); circ(-48, -46, 16); circ(48, -46, 16); poly([-16, -92, -8, -112, 0, -96, 8, -112, 16, -92]); head = -80; }
  else { legs(24); poly([-38, -88, 0, -68, 38, -88, 26, -34, -26, -34]); circ(0, -94, 17); poly([-12, -106, -30, -128, -4, -110]); poly([12, -106, 30, -128, 4, -110]); limb([-36, -82 + bob, -56, -40 + bob]); limb([36, -82 + bob, 56, -40 + bob]); circ(-58, -36, 11); circ(58, -36, 11); head = -96; }
  c.fillStyle = b.phase === 2 ? '#ff3b30' : glow;
  c.beginPath(); c.ellipse(-2, head + bob, 4.5, 2.5, 0.35, 0, 7); c.ellipse(11, head + bob, 4.5, 2.5, -0.35, 0, 7); c.fill();
  c.restore();
  if (b.state === 'windup') { c.fillStyle = glow; c.font = 'bold 30px sans-serif'; c.textAlign = 'center'; c.fillText('!', b.x + b.w / 2, b.y - 26); }
}

function drawSolid(c: Ctx, s: Solid, w: World): void {
  const th = WORLDS[w.worldIndex]!;
  if (s.gone) return;
  if (s.kind === 'hidden') { const near = Math.abs(w.p.x - s.x) < 130; if (!near) return; c.globalAlpha = 0.45; }
  if (s.kind === 'gate') {
    if (w.L.objective === 'lever' && w.leverOn) return;
    if (w.L.objective === 'symbols' && w.puzzleDone) return;
    c.fillStyle = 'rgba(204,41,36,0.35)'; c.fillRect(s.x, s.y - 100, s.w, s.h + 100); c.fillStyle = '#ff5a50'; for (let y = -90; y < s.h; y += 26) c.fillRect(s.x, y, s.w, 5); return;
  }
  const shake = s.kind === 'crumble' && s.t ? Math.sin(w.time * 60) * 2 : 0;
  const base = s.kind === 'ice' ? '#4f8fb8' : s.kind === 'crumble' ? '#6b4a2b' : s.kind === 'spring' ? '#7c2d92' : th.ground;
  const edge = s.kind === 'spring' ? '#f0abfc' : s.kind === 'moving' ? '#4f8eff' : th.edge;
  block(c, s.x + shake, s.y, s.w, s.h, base, edge, s.kind === 'ice' ? 'ice' : s.kind === 'crumble' ? 'wood' : s.kind === 'moving' ? 'metal' : WORLD_MATERIAL[w.worldIndex]!);
  if (s.kind === 'spring' || s.kind === 'moving') glow(c, s.x + s.w / 2, s.y, s.w * 0.7, s.kind === 'spring' ? '#f0abfc' : '#4f8eff', 0.35);
  if (s.kind === 'conveyor') { c.fillStyle = '#f8be00'; const o = ((w.time * 70 * s.dir!) % 30 + 30) % 30; for (let x = o; x < s.w - 10; x += 30) c.fillRect(s.x + x, s.y + 9, 12, 5); }
  c.globalAlpha = 1;
}

export function render(c: Ctx, w: World, viewW: number, camX: number): void {
  const th = WORLDS[w.worldIndex]!, t = w.time;
  const img = images[th.bg];
  if (img?.complete && img.naturalWidth) {
    const h = VIEW_H + 30, iw = img.naturalWidth * (h / img.naturalHeight);
    const off = (((camX * 0.2) % (iw * 2)) + iw * 2) % (iw * 2);
    for (let i = 0; i < 2 + Math.ceil(viewW / iw) + 1; i++) { // mirrored tiles hide seams
      const x = i * iw - off;
      c.save(); if (i % 2) { c.translate(x + iw, 0); c.scale(-1, 1); c.drawImage(img, 0, -15, iw, h); } else c.drawImage(img, x, -15, iw, h); c.restore();
    }
  } else { c.fillStyle = '#0e1323'; c.fillRect(0, 0, viewW, VIEW_H); }
  c.fillStyle = th.tint; c.fillRect(0, 0, viewW, VIEW_H);
  // mid parallax silhouettes
  c.fillStyle = 'rgba(8,13,29,0.45)';
  for (let i = Math.floor((camX * 0.5) / 90) - 1; i < (camX * 0.5 + viewW) / 90 + 1; i++) {
    const h = 40 + (((i * 73) % 90) + 90) % 90, x = i * 90 - camX * 0.5;
    if (w.worldIndex === 2 || w.worldIndex === 6) { c.beginPath(); c.moveTo(x, VIEW_H); c.lineTo(x + 45, FLOOR - LIFT - h); c.lineTo(x + 90, VIEW_H); c.fill(); }
    else {
      c.fillRect(x, FLOOR - LIFT - h, 62, h + 150);
      c.fillStyle = w.worldIndex === 5 ? 'rgba(232,121,249,0.35)' : 'rgba(255,214,120,0.22)';
      for (let k = 0; k < 6; k++) if ((((i * 31 + k * 17) % 7) + 7) % 7 < 3) c.fillRect(x + 10 + (k % 3) * 16, FLOOR - LIFT - h + 12 + Math.floor(k / 3) * 18, 6, 8);
      c.fillStyle = 'rgba(8,13,29,0.45)';
    }
  }
  c.save();
  for (const e of w.events) fx.event(e, w.weapon.color, w.p.face);
  w.events.length = 0;
  if (!save.settings.shake) fx.shake = 0;
  const power = Math.max(w.shake, fx.shake), sh = power ? (Math.random() - 0.5) * power : 0;
  c.translate(-Math.round(camX) + sh, sh - LIFT); // keep the action above the thumb buttons
  const vis = (x: number, wd = 0) => x + wd > camX - 60 && x < camX + viewW + 60;

  for (const o of w.L.ropes) if (vis(o.x - 200, 400)) {
    const on = w.p.rope && w.L.ropes[w.p.rope.i] === o;
    const ex = on ? w.p.x + 11 : o.x + Math.sin(t * 1.5) * 12, ey = on ? w.p.y + 4 : o.y + o.len;
    c.strokeStyle = '#d6a86a'; c.lineWidth = 3; line(c, [o.x, o.y, ex, ey]); c.fillStyle = '#f8be00'; c.beginPath(); c.arc(o.x, o.y, 7, 0, 7); c.fill();
  }
  for (const s of w.L.solids) if (vis(s.x, s.w)) drawSolid(c, s, w);
  // Seal puzzle: mural at the start shows the order; pads glow once pressed correctly.
  if (w.L.puzzle) {
    const pz = w.L.puzzle;
    const glyph = (c: Ctx, k: number, x: number, y: number, col: string, s = 1) => {
      c.strokeStyle = col; c.fillStyle = col; c.lineWidth = 2.5;
      if (k === 0) { c.beginPath(); c.moveTo(x, y - 9 * s); c.lineTo(x + 9 * s, y + 7 * s); c.lineTo(x - 9 * s, y + 7 * s); c.closePath(); c.stroke(); }
      else if (k === 1) { c.beginPath(); c.arc(x, y, 8 * s, 0, 7); c.stroke(); }
      else { c.save(); c.translate(x, y); c.rotate(Math.PI / 4); c.strokeRect(-7 * s, -7 * s, 14 * s, 14 * s); c.restore(); }
    };
    if (vis(pz.muralX - 40, 90) && !w.puzzleDone) {
      c.fillStyle = '#2b3044'; c.fillRect(pz.muralX - 34, FLOOR - 128, 84, 96);
      c.strokeStyle = '#8b90a0'; c.lineWidth = 3; c.strokeRect(pz.muralX - 34, FLOOR - 128, 84, 96);
      c.fillStyle = '#c1c6d7'; c.font = 'bold 11px sans-serif'; c.textAlign = 'center'; c.fillText(tr('SEALS'), pz.muralX + 8, FLOOR - 112);
      pz.seq.forEach((k, i) => glyph(c, k, pz.muralX + 8, FLOOR - 90 + i * 26, '#f8be00', 0.8));
    }
    pz.pads.forEach((pad, k) => {
      const on = w.puzzleTaken.includes(k);
      const col = on ? '#8d4fff' : '#414754';
      glow(c, pad.x, FLOOR, 34, on ? '#8d4fff' : '#25293a', on ? 0.55 : 0.15);
      c.fillStyle = on ? '#3b2a66' : '#1a1f30'; c.fillRect(pad.x - 22, FLOOR - 8, 44, 10);
      c.strokeStyle = col; c.lineWidth = 2.5; c.strokeRect(pad.x - 22, FLOOR - 8, 44, 10);
      glyph(c, k, pad.x, FLOOR - 16, on ? '#d2bbff' : '#c1c6d7');
      if (on) glyph(c, k, pad.x, FLOOR - 16, '#8d4fff', 1.25);
    });
  }
  for (const h of w.L.hazards) if (vis(h.x, h.w)) {
    if (h.kind === 'spike') { c.fillStyle = '#e5e7eb'; for (let x = 0; x < h.w - 5; x += 14) { c.beginPath(); c.moveTo(h.x + x, h.y + h.h); c.lineTo(h.x + x + 7, h.y); c.lineTo(h.x + x + 14, h.y + h.h); c.fill(); } }
    else if (h.kind === 'sand') { c.fillStyle = '#d9a441'; c.fillRect(h.x, h.y + 6, h.w, h.h); for (let x = 4; x < h.w; x += 18) c.fillRect(h.x + x, h.y + 2 + Math.sin(t * 3 + x) * 3, 9, 4); }
    else if (h.kind === 'icicle') { c.fillStyle = '#e0f2fe'; c.beginPath(); c.moveTo(h.x, h.y); c.lineTo(h.x + h.w, h.y); c.lineTo(h.x + h.w / 2, h.y + h.h); c.fill(); }
    else {
      const on = w.laserOn(h.phase!), soon = w.laserOn(h.phase! + 0.45);
      c.fillStyle = '#4b5563'; c.fillRect(h.x - 6, 40, 24, 14);
      c.fillStyle = on ? '#ff3b6b' : soon ? 'rgba(255,59,107,0.35)' : 'rgba(255,59,107,0.08)'; c.fillRect(h.x + (on ? 0 : 4), 54, on ? h.w : 4, FLOOR - 54);
    }
  }
  for (const i of w.L.items) if (vis(i.x) && (!i.got || i.kind === 'checkpoint' || i.kind === 'lever')) {
    const bob = Math.sin(t * 4 + i.x) * 3;
    if (i.kind === 'coin' || i.kind === 'heart') glow(c, i.x, i.y + bob, 18, i.kind === 'coin' ? '#f8be00' : '#ff6b61', 0.45);
    if (i.kind === 'coin') { c.fillStyle = '#f8be00'; c.beginPath(); c.ellipse(i.x, i.y + bob, 7 * Math.abs(Math.cos(t * 3 + i.x * 0.05)) + 1.5, 8, 0, 0, 7); c.fill(); }
    else if (i.kind === 'shard' || i.kind === 'gem') {
      if (i.kind === 'gem' && Math.abs(w.p.x - i.x) > 160) continue;
      c.fillStyle = i.kind === 'gem' ? '#34d399' : '#38bdf8'; c.shadowColor = c.fillStyle; c.shadowBlur = 14; c.beginPath(); c.moveTo(i.x, i.y - 13 + bob); c.lineTo(i.x + 9, i.y + bob); c.lineTo(i.x, i.y + 13 + bob); c.lineTo(i.x - 9, i.y + bob); c.fill(); c.shadowBlur = 0;
    } else if (i.kind === 'heart') { c.fillStyle = '#de3730'; c.font = '24px sans-serif'; c.textAlign = 'center'; c.fillText('♥', i.x, i.y + bob + 8); }
    else if (i.kind === 'crate') { c.fillStyle = '#92400e'; c.fillRect(i.x - 16, i.y - 16, 32, 32); c.strokeStyle = '#fbbf24'; c.lineWidth = 2; c.strokeRect(i.x - 14, i.y - 14, 28, 28); line(c, [i.x - 14, i.y - 14, i.x + 14, i.y + 14]); }
    else if (i.kind === 'checkpoint') { c.strokeStyle = '#cbd5e1'; c.lineWidth = 4; line(c, [i.x, i.y, i.x, i.y - 66]); c.fillStyle = i.got ? '#16a34a' : '#8b90a0'; c.beginPath(); c.moveTo(i.x, i.y - 66); c.lineTo(i.x + 30, i.y - 56); c.lineTo(i.x, i.y - 46); c.fill(); }
    else { c.strokeStyle = '#cbd5e1'; c.lineWidth = 6; line(c, [i.x, i.y, i.x + (i.got ? 18 : -18), i.y - 34]); c.fillStyle = i.got ? '#16a34a' : '#de3730'; c.beginPath(); c.arc(i.x + (i.got ? 18 : -18), i.y - 36, 7, 0, 7); c.fill(); if (!i.got && Math.abs(w.p.x - i.x) < 60) label(c, tr('USE'), i.x, i.y - 58); }
  }
  if (Number.isFinite(w.L.exitX) && w.L.objective !== 'boss') {
    const ok = w.objectiveMet(), x = w.L.exitX + 16;
    c.strokeStyle = ok ? '#8d4fff' : '#6b7280'; c.lineWidth = 6; c.shadowColor = c.strokeStyle; c.shadowBlur = 18;
    c.beginPath(); c.ellipse(x, FLOOR - 48, 24 + Math.sin(t * 5) * 2, 46, 0, 0, 7); c.stroke(); c.shadowBlur = 0; label(c, tr(ok ? 'EXIT' : 'LOCKED'), x, FLOOR - 104);
  }
  for (const e of w.enemies) if (vis(e.x, e.w)) drawEnemy(c, e, t);
  if (w.boss && !w.boss.dead) drawBoss(c, w.boss, t);
  for (const z of w.zones) {
    c.globalAlpha = z.warn > 0 ? 0.18 + 0.12 * Math.sin(t * 25) : 0.9; c.fillStyle = z.color; c.fillRect(z.x, z.y, z.w, z.h); c.globalAlpha = 1;
  }
  const p = w.p;
  if (p.invuln <= 0 || Math.floor(t * 14) % 2 || w.result) {
    drawHero(c, p.x + p.w / 2, p.y + p.h, p.face, heroPose(w), w.result ? w.p.anim - w.time : p.anim, w.skin, SCARVES[save.scarf] ?? '#de3730', w.weapon.color, 1, p.attack > 0 ? Math.max(0, Math.min(1, 1 - p.attack / 0.2)) : -1);
  }
  if (p.shield > 0) { c.strokeStyle = '#67e8f9'; c.lineWidth = 3; c.beginPath(); c.arc(p.x + 11, p.y + 27, 36, 0, 7); c.stroke(); }
  for (const s of w.shots) { glow(c, s.x, s.y, s.r * 4, s.color.startsWith('#') && s.color.length === 7 ? s.color : '#ffffff', 0.7); c.fillStyle = s.color; c.shadowColor = s.color; c.shadowBlur = 10; c.beginPath(); c.arc(s.x, s.y, s.r, 0, 7); c.fill(); }
  c.shadowBlur = 0;
  for (const q of w.parts) { c.globalAlpha = Math.min(1, q.life * 3); c.fillStyle = q.color; c.fillRect(q.x, q.y, q.size, q.size); }
  c.globalAlpha = 1;
  fx.draw(c);
  c.restore();

  weather(c, WEATHER[w.worldIndex]!, t, camX, viewW, VIEW_H);
  vignette(c, viewW, VIEW_H);
  if (fx.flash > 0) { c.fillStyle = `rgba(255,255,255,${fx.flash})`; c.fillRect(0, 0, viewW, VIEW_H); }
  if (w.L.mechanic === 'water') { c.fillStyle = 'rgba(186,230,253,0.35)'; for (let i = 0; i < 18; i++) { const x = ((i * 97 - camX * 0.6) % viewW + viewW) % viewW, y = VIEW_H - ((t * (20 + i * 3) + i * 61) % VIEW_H); c.beginPath(); c.arc(x, y, 2 + (i % 3), 0, 7); c.fill(); } }
  if (w.worldIndex === 2) { const g = c.createRadialGradient(p.x - camX, p.y - LIFT, 90, p.x - camX, p.y - LIFT, 420); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.75)'); c.fillStyle = g; c.fillRect(0, 0, viewW, VIEW_H); }
}
function label(c: Ctx, text: string, x: number, y: number): void { c.font = 'bold 13px sans-serif'; c.textAlign = 'center'; c.fillStyle = '#fff'; c.fillText(text, x, y); }
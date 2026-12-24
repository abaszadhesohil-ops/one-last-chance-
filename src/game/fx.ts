/** Visual-only effects: glowing sparks, rings, slashes, damage numbers, weather. Never affects gameplay. */
import { save } from '../services/save.js';
import type { FxEvent } from './arena.js';
type Ctx = CanvasRenderingContext2D;
interface P { kind: 'spark' | 'dust' | 'ring' | 'slash' | 'text' | 'ghost'; x: number; y: number; vx: number; vy: number; life: number; max: number; size: number; color: string; text?: string; dir?: number; }

const glows = new Map<string, HTMLCanvasElement>();
/** Pre-rendered radial light: much cheaper than shadowBlur on phones. */
export function glow(c: Ctx, x: number, y: number, r: number, color: string, alpha = 1): void {
  let g = glows.get(color);
  if (!g) {
    g = document.createElement('canvas'); g.width = g.height = 64;
    const k = g.getContext('2d')!, grad = k.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, color); grad.addColorStop(0.35, color + '66'); grad.addColorStop(1, color + '00');
    k.fillStyle = grad; k.fillRect(0, 0, 64, 64); glows.set(color, g);
  }
  const before = c.globalCompositeOperation, a = c.globalAlpha;
  c.globalCompositeOperation = 'lighter'; c.globalAlpha = a * alpha; c.drawImage(g, x - r, y - r, r * 2, r * 2);
  c.globalCompositeOperation = before; c.globalAlpha = a;
}

export class Effects {
  list: P[] = []; flash = 0; shake = 0; freeze = 0;
  clear(): void { this.list = []; this.flash = this.shake = this.freeze = 0; }
  private add(kind: P['kind'], x: number, y: number, life: number, size: number, color: string, vx = 0, vy = 0, extra: Partial<P> = {}): void {
    this.list.push({ kind, x, y, vx, vy, life, max: life, size, color, ...extra });
    const cap = save.settings.fxq ? 260 : 120; // weaker devices keep a tighter budget
    if (this.list.length > cap) this.list.splice(0, this.list.length - cap);
  }
  sparks(x: number, y: number, color: string, n: number, speed: number): void {
    for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, v = speed * (0.35 + Math.random() * 0.65); this.add('spark', x, y, 0.25 + Math.random() * 0.3, 2 + Math.random() * 2, color, Math.cos(a) * v, Math.sin(a) * v); }
  }
  dust(x: number, y: number, n = 6): void {
    for (let i = 0; i < n; i++) this.add('dust', x + (Math.random() - 0.5) * 18, y - 2, 0.3 + Math.random() * 0.25, 3 + Math.random() * 4, '#aeb8d0', (Math.random() - 0.5) * 90, -Math.random() * 40);
  }
  ring(x: number, y: number, color: string, size: number): void { this.add('ring', x, y, 0.35, size, color); }
  slash(x: number, y: number, dir: number, color: string): void { this.add('slash', x, y, 0.16, 40, color, 0, 0, { dir }); }
  number(x: number, y: number, text: string, color: string): void { this.add('text', x, y, 0.7, 20, color, 0, -60, { text }); }
  /** Turns gameplay events into effects. */
  event(e: FxEvent, color: string, dir: number): void {
    if (e.type === 'hit' || e.type === 'big') {
      const big = e.type === 'big';
      this.sparks(e.x, e.y, '#ffffff', big ? 10 : 5, 380); this.sparks(e.x, e.y, '#f8be00', big ? 18 : 8, 300);
      this.ring(e.x, e.y, '#ffffff', big ? 48 : 24); if (e.n) this.number(e.x, e.y - 24, String(e.n), big ? '#f8be00' : '#ffffff');
      this.shake = Math.max(this.shake, big ? 10 : 4); this.freeze = Math.max(this.freeze, big ? 0.08 : 0.035);
    } else if (e.type === 'swing') this.slash(e.x, e.y, dir, color);
    else if (e.type === 'jump' || e.type === 'land') this.dust(e.x, e.y, e.type === 'land' ? 7 : 4);
    else if (e.type === 'dash') { this.dust(e.x, e.y + 24); this.ring(e.x, e.y, color, 30); }
    else if (e.type === 'special') { this.ring(e.x, e.y, color, 170); this.sparks(e.x, e.y, color, 36, 460); this.shake = 10; this.flash = 0.25; }
    else if (e.type === 'block') { this.ring(e.x, e.y, '#67e8f9', 26); this.sparks(e.x, e.y, '#67e8f9', 4, 180); if (e.n) this.number(e.x, e.y - 20, String(e.n), '#a5f3fc'); }
    else if (e.type === 'perfect') { this.ring(e.x, e.y, '#f8be00', 44); this.sparks(e.x, e.y, '#fde047', 14, 320); this.flash = Math.max(this.flash, 0.18); this.freeze = Math.max(this.freeze, 0.06); this.shake = Math.max(this.shake, 5); }
    else if (e.type === 'break') { this.sparks(e.x, e.y, '#ff5a50', 16, 380); this.ring(e.x, e.y, '#ff5a50', 36); this.shake = Math.max(this.shake, 8); }
    else if (e.type === 'grab' || e.type === 'throw') this.slash(e.x, e.y, dir, '#ff8a7a');
    else if (e.type === 'ult') {
      if (e.s) this.number(e.x, e.y - 70, e.s, '#f8be00');
      this.ring(e.x, e.y, '#f8be00', 130); this.sparks(e.x, e.y, '#fde047', 30, 520); this.shake = 12; this.flash = 0.5; this.freeze = Math.max(this.freeze, 0.4);
    }
    else if (e.type === 'counter') { this.number(e.x, e.y, e.s ?? 'COUNTER!', '#67f7d4'); this.ring(e.x, e.y, '#67f7d4', 40); this.shake = Math.max(this.shake, 6); }
    else if (e.type === 'shot') { this.ring(e.x, e.y, '#ffffff', 18); }
    else if (e.type === 'ultready') { this.ring(e.x, e.y, '#f8be00', 40); }
    else if (e.type === 'ko') { this.ring(e.x, e.y, '#ffffff', 120); this.sparks(e.x, e.y, color, 40, 500); this.shake = 16; this.flash = 0.5; this.freeze = 0.2; }
  }
  update(dt: number): void {
    this.flash = Math.max(0, this.flash - dt * 1.8); this.shake = Math.max(0, this.shake - dt * 36);
    for (const p of this.list) {
      p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.kind === 'spark') { p.vx *= 0.92; p.vy = p.vy * 0.92 + 500 * dt; }
    }
    this.list = this.list.filter((p) => p.life > 0);
  }
  draw(c: Ctx): void {
    for (const p of this.list) {
      const k = p.life / p.max;
      c.save(); c.globalAlpha = Math.min(1, k * 1.6);
      if (p.kind === 'spark') {
        glow(c, p.x, p.y, p.size * 4, p.color, 0.5);
        c.strokeStyle = p.color; c.lineWidth = p.size; c.lineCap = 'round'; c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x - p.vx * 0.025, p.y - p.vy * 0.025); c.stroke();
      } else if (p.kind === 'dust') { c.globalAlpha = k * 0.4; c.fillStyle = p.color; c.beginPath(); c.arc(p.x, p.y, p.size * (1.6 - k), 0, 7); c.fill(); }
      else if (p.kind === 'ring') { c.strokeStyle = p.color; c.lineWidth = 6 * k + 1; c.beginPath(); c.arc(p.x, p.y, p.size * (1 - k * k), 0, 7); c.stroke(); }
      else if (p.kind === 'slash') {
        c.translate(p.x, p.y); c.scale(p.dir ?? 1, 1); c.globalCompositeOperation = 'lighter'; c.fillStyle = p.color;
        c.beginPath(); c.arc(-14, 0, p.size, -1.25, 1.05); c.arc(-22, 2, p.size - 2, 0.9, -1.1, true); c.fill();
      } else if (p.kind === 'text') { c.font = `900 ${p.size}px "Exo 2",system-ui,sans-serif`; c.textAlign = 'center'; c.lineWidth = 4; c.strokeStyle = '#080d1d'; c.strokeText(p.text!, p.x, p.y); c.fillStyle = p.color; c.fillText(p.text!, p.x, p.y); }
      c.restore();
    }
  }
}

export type Weather = 'motes' | 'embers' | 'leaves' | 'sand' | 'bubbles' | 'rain' | 'snow';
export const WEATHER: Weather[] = ['motes', 'embers', 'leaves', 'sand', 'bubbles', 'rain', 'snow', 'embers'];
/** Ambient particles in screen space; stateless, so nothing accumulates.
 *  `lowFx` (settings.fxq off) draws a reduced set for weaker devices. */
export function weather(c: Ctx, kind: Weather, t: number, camX: number, w: number, h: number): void {
  const lowFx = (typeof save !== 'undefined' && !save.settings.fxq);
  const n = (kind === 'rain' ? 60 : 34) * (lowFx ? 0.4 : 1) | 0, wrap = (v: number, m: number) => ((v % m) + m) % m;
  c.save();
  for (let i = 0; i < n; i++) {
    const seed = i * 137.5, depth = 0.4 + (i % 5) * 0.15;
    const vy = { motes: -8, embers: -45, leaves: 34, sand: 10, bubbles: -30, rain: 620, snow: 40 }[kind] * depth;
    const vx = { motes: 6, embers: 12, leaves: -25, sand: -260, bubbles: 0, rain: -90, snow: -14 }[kind] * depth;
    const x = wrap(seed * 7.3 + vx * t - camX * depth * 0.6 + Math.sin(t * 1.3 + i) * 12, w + 20) - 10, y = wrap(seed * 3.1 + vy * t, h + 20) - 10;
    if (kind === 'rain') { c.strokeStyle = 'rgba(190,210,255,0.35)'; c.lineWidth = 1; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 3, y - 16 * depth); c.stroke(); }
    else if (kind === 'sand') { c.fillStyle = 'rgba(252,211,77,0.35)'; c.fillRect(x, y, 9 * depth, 1.5); }
    else if (kind === 'leaves') { c.fillStyle = 'rgba(132,204,22,0.55)'; c.beginPath(); c.ellipse(x, y, 4 * depth, 2 * depth, t * 2 + i, 0, 7); c.fill(); }
    else if (kind === 'bubbles') { c.strokeStyle = 'rgba(186,230,253,0.5)'; c.lineWidth = 1; c.beginPath(); c.arc(x, y, 4 * depth, 0, 7); c.stroke(); }
    else if (kind === 'embers') glow(c, x, y, 6 * depth, '#fb923c', 0.8);
    else { c.fillStyle = kind === 'snow' ? 'rgba(255,255,255,0.75)' : 'rgba(174,198,255,0.4)'; c.beginPath(); c.arc(x, y, (kind === 'snow' ? 2.4 : 1.6) * depth, 0, 7); c.fill(); }
  }
  c.restore();
}

let vig: HTMLCanvasElement | null = null;
export function vignette(c: Ctx, w: number, h: number): void {
  if (!vig) {
    vig = document.createElement('canvas'); vig.width = 320; vig.height = 180;
    const k = vig.getContext('2d')!, g = k.createRadialGradient(160, 90, 60, 160, 90, 190);
    g.addColorStop(0, 'rgba(2,4,14,0)'); g.addColorStop(1, 'rgba(2,4,14,0.62)'); k.fillStyle = g; k.fillRect(0, 0, 320, 180);
  }
  c.drawImage(vig, 0, 0, w, h);
}

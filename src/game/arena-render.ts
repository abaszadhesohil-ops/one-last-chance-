/** Draws the duel arena: fixed camera, so both players always see everything. */
import { ArenaState, ARENA_W, FLOOR_Y, PLATFORMS } from './arena.js';
import { drawHero, images, fx, Pose, VIEW_H } from './render.js';
import { glow, weather, vignette } from './fx.js';
import { tr } from '../i18n.js';
import { block } from './textures.js';
import { SKINS } from '../data/items.js';

export const LOOKS = [
  { skin: SKINS[0]!, scarf: '#de3730', color: '#4f8eff', name: 'BLUE' },
  { skin: SKINS[3]!, scarf: '#f8be00', color: '#fb923c', name: 'ORANGE' },
];
type Ctx = CanvasRenderingContext2D;

/** `w` and `h` are the canvas size in pixels. */
export function renderArena(c: Ctx, s: ArenaState, w: number, h: number, t: number, me: number): void {
  const k = Math.min(w / ARENA_W, h / VIEW_H), ox = (w - ARENA_W * k) / 2, oy = (h - VIEW_H * k) / 2;
  c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#080d1d'; c.fillRect(0, 0, w, h);
  c.save(); c.translate(ox, oy); c.scale(k, k); c.beginPath(); c.rect(0, 0, ARENA_W, VIEW_H); c.clip();
  const sh = fx.shake ? (Math.random() - 0.5) * fx.shake : 0;
  const img = images['night_city'];
  if (img?.complete && img.naturalWidth) {
    const z = Math.max(ARENA_W / img.naturalWidth, VIEW_H / img.naturalHeight);
    c.drawImage(img, (ARENA_W - img.naturalWidth * z) / 2 + sh * 0.3, (VIEW_H - img.naturalHeight * z) / 2, img.naturalWidth * z, img.naturalHeight * z);
    c.fillStyle = 'rgba(8,13,29,0.35)'; c.fillRect(0, 0, ARENA_W, VIEW_H);
  }
  weather(c, 'rain', t, 0, ARENA_W, VIEW_H);
  c.translate(sh, sh - 55);
  block(c, -20, FLOOR_Y, ARENA_W + 40, 160, '#1a1f30', '#8d4fff', 'neon');
  for (const p of PLATFORMS) { glow(c, p.x + p.w / 2, p.y + 14, p.w * 0.6, '#4f8eff', 0.3); block(c, p.x, p.y, p.w, 16, '#25304d', '#4f8eff', 'metal'); }
  s.f.forEach((f, i) => {
    const look = LOOKS[i]!, x = f.x + 11, y = f.y + 54;
    c.fillStyle = 'rgba(0,0,0,0.35)'; c.beginPath(); c.ellipse(x, y + 1, 18, 4, 0, 0, 7); c.fill();
    glow(c, x, y - 28, f.energy >= 1 ? 58 : 36, look.color, f.energy >= 1 ? 0.55 + Math.sin(t * 8) * 0.2 : 0.25);
    const pose: Pose = f.hp <= 0 ? 'defeat' : s.phase !== 'fight' && s.phase !== 'ready' && s.winner === i ? 'victory' : f.hurt > 0 ? 'hurt' : f.attack > 0 ? 'attack'
      : f.dash > 0 ? 'slide' : !f.ground ? (f.vy < 0 ? 'jump' : 'fall') : Math.abs(f.vx) > 60 ? 'run' : 'idle';
    if (f.dash > 0) { c.globalAlpha = 0.3; drawHero(c, x - f.face * 34, y, f.face, pose, f.anim, look.skin, look.scarf, ''); c.globalAlpha = 1; }
    drawHero(c, x, y, f.face, pose, pose === 'defeat' ? 1 : f.anim, look.skin, look.scarf, look.color);
    if (i === me) { c.fillStyle = look.color; c.beginPath(); c.moveTo(x - 6, y - 74); c.lineTo(x + 6, y - 74); c.lineTo(x, y - 66); c.fill(); }
  });
  fx.draw(c);
  c.translate(-sh, 55 - sh);
  vignette(c, ARENA_W, VIEW_H);
  if (fx.flash > 0) { c.fillStyle = `rgba(255,255,255,${fx.flash})`; c.fillRect(0, 0, ARENA_W, VIEW_H); }
  // health, energy and rounds
  s.f.forEach((f, i) => {
    const look = LOOKS[i]!, bw = 330, x = i ? ARENA_W - 24 - bw : 24;
    const bar = (yy: number, hh: number, v: number, col: string) => { c.fillStyle = '#080d1dd0'; c.fillRect(x, yy, bw, hh); c.fillStyle = col; const len = (bw - 4) * v; c.fillRect(i ? x + bw - 2 - len : x + 2, yy + 2, len, hh - 4); };
    bar(22, 18, f.hp / 100, look.color); bar(44, 8, f.energy, f.energy >= 1 ? '#d2bbff' : '#6001d1');
    c.font = '800 13px "Exo 2",system-ui,sans-serif'; c.textAlign = i ? 'right' : 'left'; c.fillStyle = '#fff';
    c.fillText(`${tr(look.name)}${i === me ? ` (${tr('YOU')})` : ''}  ${'●'.repeat(f.wins)}${'○'.repeat(Math.max(0, 2 - f.wins))}`, i ? x + bw : x, 68);
  });
  c.textAlign = 'center'; c.fillStyle = '#fff'; c.font = '900 30px "Exo 2",system-ui,sans-serif'; c.fillText(String(Math.max(0, Math.ceil(s.clock))), ARENA_W / 2, 42);
  const banner = s.phase === 'ready' ? (s.t > 0.8 ? tr('ROUND {0}', s.round) : tr('FIGHT!')) : s.phase === 'fight' ? '' : s.winner < 0 ? tr('DRAW') : tr(s.phase === 'match' ? '{0} WINS THE MATCH' : '{0} WINS THE ROUND', tr(LOOKS[s.winner]!.name));
  if (banner) { c.font = 'italic 900 46px "Exo 2",system-ui,sans-serif'; c.lineWidth = 8; c.strokeStyle = '#080d1d'; c.strokeText(banner, ARENA_W / 2, 140); c.fillStyle = '#f8be00'; c.fillText(banner, ARENA_W / 2, 140); }
  c.restore();
}

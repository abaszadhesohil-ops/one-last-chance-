/** Draws the duel arena: fixed camera, so both players always see everything.
 *  HUD: name plates, health / special-energy / ultimate bars, timer, combo counter, banners. */
import { ArenaState, ARENA_W, FLOOR_Y, PLATFORMS } from './arena.js';
import { drawHero, images, fx, Pose, VIEW_H } from './render.js';
import { glow, weather, vignette } from './fx.js';
import { tr } from '../i18n.js';
import { block } from './textures.js';
import { SKINS, SCARVES } from '../data/items.js';
import { save } from '../services/save.js';

type Ctx = CanvasRenderingContext2D;
import type { Skin } from '../data/items.js';

interface Look { skin: Skin; scarf: string; color: string; name: string; }

const STYLE_LOOKS: Record<string, { color: string; name: string }> = {
  rusher: { color: '#ef4444', name: 'RUSHER' }, tank: { color: '#f59e0b', name: 'TANK' },
  assassin: { color: '#a78bfa', name: 'ASSASSIN' }, tech: { color: '#38bdf8', name: 'TECH' },
};
/** Each side renders with its own chosen skin on its own device; the other side gets a fixed rival look.
 *  `style` colors the AI opponent in the 1V1 arena (empty for LAN). */
export function looks(style = ''): [Look, Look] {
  const mine: Look = { skin: SKINS.find((s) => s.id === save.skin) ?? SKINS[0]!, scarf: SCARVES[save.scarf] ?? '#de3730', color: '#4f8eff', name: 'YOU' };
  const rival = style && STYLE_LOOKS[style]
    ? { ...STYLE_LOOKS[style]!, skin: SKINS.find((s) => s.id === (style === 'rusher' ? 'ember' : style === 'tank' ? 'frost' : style === 'assassin' ? 'void' : 'ronin')) ?? SKINS[0]!, scarf: '#f8be00' }
    : { color: '#fb923c', name: 'RIVAL', skin: SKINS[3]!, scarf: '#f8be00' };
  return [mine, rival];
}
export const LOOKS = looks();

/** `w` and `h` are the canvas size in pixels. */
export function renderArena(c: Ctx, s: ArenaState, w: number, h: number, t: number, me: number, style = ''): void {
  const LOOK = looks(style);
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
    const look = LOOK[i]!, x = f.x + 11, y = f.y + 54;
    c.fillStyle = 'rgba(0,0,0,0.35)'; c.beginPath(); c.ellipse(x, y + 1, 18, 4, 0, 0, 7); c.fill();
    const charged = f.energy >= 1 || f.ult >= 1;
    glow(c, x, y - 28, charged ? 58 : 36, f.ult >= 1 ? '#f8be00' : look.color, charged ? 0.55 + Math.sin(t * 8) * 0.2 : 0.25);
    const pose: Pose = f.hp <= 0 ? 'defeat' : s.phase === 'round' || (s.phase === 'match' && s.winner === i) ? 'victory'
      : f.ultT > 0.4 ? 'ult' : f.blocking ? 'block' : f.hurt > 0 ? 'hurt' : f.attack > 0 ? 'attack'
        : f.dash > 0 ? 'slide' : !f.ground ? (f.vy < 0 ? 'jump' : 'fall') : Math.abs(f.vx) > 60 ? 'run' : 'idle';
    if (f.dash > 0) { c.globalAlpha = 0.3; drawHero(c, x - f.face * 34, y, f.face, pose, f.anim, look.skin, look.scarf, ''); c.globalAlpha = 1; }
    drawHero(c, x, y, f.face, pose, pose === 'defeat' ? 1 : f.anim, look.skin, look.scarf, look.color);
    if (f.blocking) { c.strokeStyle = '#67e8f9'; c.lineWidth = 3; c.globalAlpha = 0.8; c.beginPath(); c.arc(x, y - 27, 34, 0, 7); c.stroke(); c.globalAlpha = 1; }
    if (i === me) { c.fillStyle = look.color; c.beginPath(); c.moveTo(x - 6, y - 74); c.lineTo(x + 6, y - 74); c.lineTo(x, y - 66); c.fill(); }
  });
  fx.draw(c);
  c.translate(-sh, 55 - sh);
  vignette(c, ARENA_W, VIEW_H);
  if (fx.flash > 0) { c.fillStyle = `rgba(255,255,255,${fx.flash})`; c.fillRect(0, 0, ARENA_W, VIEW_H); }
  drawHud(c, s, me, LOOK, t);
  c.restore();
}

function drawHud(c: Ctx, s: ArenaState, me: number, LOOK: [Look, Look], t: number): void {
  // Bars: health (big), special energy (violet), ultimate charge (gold, pulses when ready).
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
    // Combo counter above the victim side bars.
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

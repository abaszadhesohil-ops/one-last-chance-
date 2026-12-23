/** Procedural tile textures, painted once per material and reused. Original art, no asset files. */
type Ctx = CanvasRenderingContext2D;
export type Material = 'stone' | 'metal' | 'bark' | 'sandstone' | 'coral' | 'neon' | 'snow' | 'ice' | 'wood';
export const WORLD_MATERIAL: Material[] = ['stone', 'metal', 'bark', 'sandstone', 'coral', 'neon', 'snow', 'neon'];
const tiles = new Map<string, CanvasPattern>();

function paint(k: Ctx, m: Material): void {
  let s = m.length * 991;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const speck = (n: number, color: string) => { k.fillStyle = color; for (let i = 0; i < n; i++) k.fillRect(Math.floor(r() * 96), Math.floor(r() * 96), 1 + r() * 2, 1 + r() * 2); };
  const bricks = (h: number, w: number) => {
    for (let y = 0, row = 0; y < 96; y += h, row++) for (let x = -(row % 2) * (w / 2); x < 96; x += w) {
      k.fillStyle = `rgba(255,255,255,${0.02 + r() * 0.07})`; k.fillRect(x + 1, y + 1, w - 2, h - 2);
      k.fillStyle = 'rgba(255,255,255,0.12)'; k.fillRect(x + 1, y + 1, w - 2, 1.5);
      k.fillStyle = 'rgba(0,0,0,0.38)'; k.fillRect(x, y + h - 2, w, 2); k.fillRect(x, y, 2, h);
    }
  };
  if (m === 'stone') bricks(24, 48);
  else if (m === 'sandstone') bricks(32, 48);
  else if (m === 'metal') {
    k.fillStyle = 'rgba(0,0,0,0.4)'; k.fillRect(0, 0, 96, 2); k.fillRect(0, 0, 2, 96); k.fillRect(0, 48, 96, 2);
    k.fillStyle = 'rgba(255,255,255,0.22)'; for (const [x, y] of [[8, 8], [86, 8], [8, 40], [86, 40], [8, 56], [86, 56], [8, 88], [86, 88]] as const) { k.beginPath(); k.arc(x, y, 2, 0, 7); k.fill(); }
    k.strokeStyle = 'rgba(248,190,0,0.14)'; k.lineWidth = 5; for (let x = -96; x < 96; x += 24) { k.beginPath(); k.moveTo(x, 96); k.lineTo(x + 40, 56); k.stroke(); }
  } else if (m === 'bark' || m === 'wood') {
    for (let x = 0; x < 96; x += 8) { k.strokeStyle = `rgba(0,0,0,${0.18 + r() * 0.25})`; k.lineWidth = 2; k.beginPath(); k.moveTo(x, 0); k.bezierCurveTo(x + 7 * r(), 32, x - 7 * r(), 64, x, 96); k.stroke(); }
  } else if (m === 'coral') {
    for (let i = 0; i < 26; i++) { k.strokeStyle = 'rgba(103,232,249,0.18)'; k.lineWidth = 2; k.beginPath(); k.arc(r() * 96, r() * 96, 3 + r() * 9, 0, 7); k.stroke(); }
  } else if (m === 'neon') {
    bricks(48, 48); k.fillStyle = 'rgba(232,121,249,0.35)'; k.fillRect(12, 22, 22, 2); k.fillRect(60, 70, 2, 18); k.fillStyle = 'rgba(79,142,255,0.4)'; k.fillRect(58, 20, 2, 2); k.fillRect(20, 72, 26, 2);
  } else if (m === 'snow') { bricks(32, 48); speck(60, 'rgba(255,255,255,0.35)'); }
  else { for (let i = 0; i < 9; i++) { k.strokeStyle = 'rgba(255,255,255,0.35)'; k.lineWidth = 1.5; const x = r() * 96, y = r() * 96; k.beginPath(); k.moveTo(x, y); k.lineTo(x + 14 + r() * 14, y - 10 - r() * 16); k.stroke(); } }
  speck(70, 'rgba(0,0,0,0.28)'); speck(40, 'rgba(255,255,255,0.09)');
}

/** Fills a textured, shaded block with a lit top edge. */
export function block(c: Ctx, x: number, y: number, w: number, h: number, base: string, edge: string, m: Material): void {
  let p = tiles.get(m);
  if (!p) {
    const cv = document.createElement('canvas'); cv.width = cv.height = 96; paint(cv.getContext('2d')!, m);
    p = c.createPattern(cv, 'repeat')!; tiles.set(m, p);
  }
  c.fillStyle = base; c.fillRect(x, y, w, h);
  c.save(); c.translate(x, y); c.fillStyle = p; c.fillRect(0, 0, w, h);
  const g = c.createLinearGradient(0, 0, 0, Math.min(h, 110)); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.55)');
  c.fillStyle = g; c.fillRect(0, 0, w, h);
  c.fillStyle = edge; c.fillRect(0, 0, w, 4); c.globalAlpha *= 0.3; c.fillRect(0, 4, w, 4); c.globalAlpha /= 0.3;
  if (m === 'snow') { c.fillStyle = '#eef8ff'; c.beginPath(); c.moveTo(0, 0); for (let i = 0; i <= w; i += 12) c.lineTo(i, 6 + ((i * 7) % 5)); c.lineTo(w, 0); c.fill(); }
  if (m === 'bark' || m === 'stone') { c.fillStyle = edge; for (let i = 6; i < w - 4; i += 17) c.fillRect(i, -3 - (i % 3), 2, 4 + (i % 3)); }
  c.restore();
}

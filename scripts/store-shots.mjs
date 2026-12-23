/** Persian store screenshots at 1920x1080, without defeat or damage scenes (needs Playwright). */
import { spawn, execSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require(execSync('npm root -g').toString().trim() + '/playwright'); }
const server = spawn('node', ['scripts/serve.mjs'], { env: { ...process.env, PORT: '5197' } });
await new Promise((r) => server.stdout.once('data', r));
mkdirSync('shots/store', { recursive: true });
const browser = await pw.chromium.launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 768, height: 432 }, deviceScaleFactor: 2.5 });
  const open = async () => { const p = await ctx.newPage(); await p.goto('http://localhost:5197'); return p; };
  const p = await open(), shot = (pg, n) => pg.screenshot({ path: `shots/store/${n}.png` });
  await p.click('[data-act="lang:fa"]'); await p.click('[data-act="start"] >> nth=0'); await p.waitForSelector('[data-act="go:map"]'); await p.waitForTimeout(400); await shot(p, '1_menu');
  await p.click('#screen [data-act="go:map"]'); await shot(p, '2_map');
  for (const [n, level] of [['3_city', 0], ['4_desert', 12], ['5_boss', 4]]) {
    await p.evaluate((l) => window.__olc.act(`intro:story:${l}`), level);
    if (level === 4) { await p.evaluate(() => window.__olc.act(`intro:story:7`)); await p.evaluate(() => window.__olc.act('fight')); }
    await p.waitForTimeout(level === 4 ? 900 : 700); await shot(p, n);
  }
  await p.evaluate(() => window.__olc.act('quit'));
  const guest = await open(); await guest.click('[data-act="start"] >> nth=0');
  await p.click('#screen [data-act="go:lan"]'); await guest.click('#screen [data-act="go:lan"]');
  await p.click('[data-act="lan:host"]'); await guest.click('[data-act="lan:search"]'); await guest.click('[data-act="lan:join:this-device"]');
  await p.bringToFront(); await p.waitForTimeout(3000);
  await p.evaluate(() => { const s = window.__olc.duel.arena.s; s.f[0].x = 420; s.f[1].x = 500; });
  await p.keyboard.press('KeyJ'); await p.waitForTimeout(100); await shot(p, '6_arena');
} finally { await browser.close(); server.kill(); }

/** Visual QA: screenshots of the new M3 screens (wheel, kitshop, lobby, archive, tournament, modes). */
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require('playwright'); }
const port = process.env.VISUAL_TEST_PORT ?? '5197';
const server = spawn('node', ['scripts/serve.mjs'], { env: { ...process.env, PORT: port } });
try {
  await new Promise((resolve, reject) => {
    server.stdout.once('data', resolve);
    server.once('error', reject);
    server.once('exit', (code) => reject(new Error(`test server exited before startup (${code})`)));
  });
} catch (e) { server.kill(); throw e; }
mkdirSync('shots', { recursive: true });
const browser = await pw.chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
try {
  const page = await browser.newPage({ viewport: { width: 844, height: 390 }, hasTouch: true });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  const shot = (n) => page.screenshot({ path: `shots/m3_${n}.png` });
  const tap = (act) => page.click(`#screen [data-act="${act}"]`);
  await page.goto(`http://localhost:${port}`);
  await tap('lang:en'); await tap('start'); await page.waitForSelector('[data-act="go:map"]');
  await page.evaluate(() => { window.__olc.save.coins = 4000; window.__olc.save.skillPoints = 4; window.__olc.act('go:menu'); });
  await tap('go:profile'); await page.waitForTimeout(200); await shot('m4_profile');
  await tap('go:skills'); await page.waitForTimeout(200); await shot('m4_skills');
  await page.evaluate(() => window.__olc.act('go:menu'));
  await tap('go:wheel'); await page.waitForTimeout(400); await shot('wheel');
  await tap('wheel:spin'); await page.waitForTimeout(3600); await shot('wheel_result');
  await tap('go:menu'); await tap('go:kitshop'); await page.waitForTimeout(300); await shot('kitshop');
  await tap('kittab:arenas'); await page.waitForTimeout(200); await shot('kitshop_arenas');
  await tap('go:menu'); await tap('go:archive'); await page.waitForTimeout(300); await shot('archive');
  await tap('go:menu'); await tap('go:modes'); await page.waitForTimeout(300); await shot('modes');
  await tap('run:zombie:0'); await page.waitForTimeout(1200); await shot('m4_zombie');
  await page.evaluate(() => window.__olc.act('quit'));
  await tap('go:modes'); await tap('go:training'); await page.waitForTimeout(200); await shot('m4_training_info');
  await tap('training:start'); await page.waitForTimeout(3600); await shot('m4_training');
  await page.evaluate(() => window.__olc.act('quit'));
  await tap('go:modes'); await tap('classic:start'); await page.waitForTimeout(3600); await shot('m4_classic');
  await page.evaluate(() => window.__olc.act('quit'));
  await tap('go:modes');
  await tap('tour:start'); await page.waitForTimeout(300); await shot('tournament');
  await tap('go:modes'); await page.evaluate(() => window.__olc.act('run:bossrush:0'));
  await page.waitForTimeout(600); await shot('bossrush_intro');
  await tap('fight'); await page.waitForTimeout(1500); await shot('bossrush_fight');
  await page.evaluate(() => window.__olc.act('quit'));
  // puzzle level visual (level 18 = 5-3 symbols)
  await page.evaluate(() => window.__olc.act('intro:story:18'));
  await page.waitForTimeout(500);
  await page.evaluate(() => { window.__olc.world.p.x = 5400; window.__olc.world.p.y = 306; });
  await page.waitForTimeout(500); await shot('puzzle_zone');
  await page.evaluate(() => window.__olc.act('quit'));
  console.log(errors.length ? 'ERRORS:\n' + errors.join('\n') : 'VISUAL QA CLEAN');
} finally { await browser.close(); server.kill(); }

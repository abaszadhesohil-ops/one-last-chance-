/** Two browser tabs play a duel through the real UI (needs Playwright). */
import { spawn, execSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require(execSync('npm root -g').toString().trim() + '/playwright'); }
const port = process.env.BROWSER_DUEL_TEST_PORT ?? '5198';
const server = spawn('node', ['scripts/serve.mjs'], { env: { ...process.env, PORT: port } });
try {
  await new Promise((resolve, reject) => {
    server.stdout.once('data', resolve);
    server.once('error', reject);
    server.once('exit', (code) => reject(new Error(`test server exited before startup (${code})`)));
  });
} catch (e) { server.kill(); throw e; }
mkdirSync('shots', { recursive: true });
const browser = await pw.chromium.launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 844, height: 390 } });
  const errors = [];
  const open = async () => {
    const p = await ctx.newPage(); p.on('pageerror', (e) => errors.push(e.message));
    await p.goto(`http://localhost:${port}`); if (await p.isVisible('[data-act="lang:en"]')) await p.click('[data-act="lang:en"]'); await p.click('[data-act="start"] >> nth=0'); await p.click('[data-act="go:lan"]'); return p;
  };
  const a = await open(), b = await open();
  await a.click('[data-act="lan:host"]'); await b.click('[data-act="lan:search"]');
  await b.click('[data-act="lan:join:this-device"]');
  // Lobby: both players confirm READY, the sprite-loading handshake then starts the fight.
  await a.waitForSelector('[data-act="lobby:ready"]'); await b.waitForSelector('[data-act="lobby:ready"]');
  await a.click('[data-act="lobby:ready"]'); await b.click('[data-act="lobby:ready"]');
  const status = (p) => p.evaluate(() => window.__olc.duel.status);
  await a.waitForTimeout(3000);
  assert.equal(await status(a), 'playing'); assert.equal(await status(b), 'playing');
  // the guest walks left; the host must see it
  const x = () => a.evaluate(() => window.__olc.duel.state.f[1].x);
  const before = await x();
  await b.bringToFront(); await b.keyboard.down('KeyA'); await b.waitForTimeout(900); await b.keyboard.up('KeyA');
  await a.waitForTimeout(200);
  assert.ok(await x() < before - 80, 'guest input moves the guest fighter on the host');
  const y0 = await x();
  await b.click('[data-action="left"]', { delay: 300 }); await a.waitForTimeout(300);
  assert.ok(await x() < y0, 'the touch buttons are reachable during a duel');
  await a.evaluate(() => { const s = window.__olc.duel.arena.s; s.f[0].x = 400; s.f[1].x = 440; s.f[0].face = 1; });
  await a.bringToFront(); await a.keyboard.press('KeyJ'); await a.waitForTimeout(120); await a.screenshot({ path: 'shots/duel_host.png' });
  await b.waitForTimeout(100);
  assert.ok(await b.evaluate(() => window.__olc.duel.state.f[1].hp) < 100, 'guest sees damage');
  await b.screenshot({ path: 'shots/duel_guest.png' });
  await a.evaluate(() => { const s = window.__olc.duel.arena.s; s.f[0].wins = 1; s.f[1].hp = 0; });
  await b.waitForSelector('[data-act="lan:rematch"]'); await b.screenshot({ path: 'shots/duel_end.png' });
  await b.click('[data-act="lan:rematch"]'); await a.waitForTimeout(600);
  assert.equal(await a.evaluate(() => window.__olc.duel.state.f[0].wins), 0, 'rematch');
  await b.click('#pausebtn'); await b.click('[data-act="lan:leave"]'); await a.waitForTimeout(400);
  assert.equal(await status(a), 'idle'); await a.screenshot({ path: 'shots/duel_left.png' });
  assert.deepEqual(errors, []);
  console.log('DUEL BROWSER TEST PASSED');
} finally { await browser.close(); server.kill(); }

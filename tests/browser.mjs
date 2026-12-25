/** Browser smoke test: real clicks, touch and reload persistence in Chromium (needs Playwright). */
import { spawn, execSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require(execSync('npm root -g').toString().trim() + '/playwright'); }
const port = process.env.BROWSER_TEST_PORT ?? '5199';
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
  page.on('response', (r) => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url()); });
  const shot = (n) => page.screenshot({ path: `shots/${n}.png` });
  const tap = (act) => page.click(`#screen [data-act="${act}"]`);
  const screen = () => page.evaluate(() => window.__olc.screen);
  await page.goto(`http://localhost:${port}`);
  await shot('00_language'); await tap('lang:en');
  await shot('01_splash');
  await tap('start'); await page.waitForSelector('[data-act="go:map"]'); await page.waitForTimeout(300); await shot('02_menu');
  for (const s of ['map', 'modes', 'heroes', 'custom', 'skins', 'daily', 'achievements', 'settings']) {
    await tap('go:' + s); assert.equal(await screen(), s); await shot('s_' + s); await tap('go:menu');
  }
  // shop transactions
  await tap('go:skins');
  assert.ok(await page.isDisabled('[data-act="buy:skin:ronin"]'), 'cannot buy without coins');
  await page.evaluate(() => { window.__olc.save.coins = 5000; }); await tap('go:weapons'); await tap('buy:weapon:katana');
  await tap('go:upgrades'); await tap('upgrade:vitality');
  let save = await page.evaluate(() => window.__olc.save);
  assert.equal(save.weapon, 'katana'); assert.equal(save.coins, 5000 - 1500 - 300); assert.equal(save.upgrades.vitality, 1);
  await page.reload();
  save = await page.evaluate(() => window.__olc.save);
  assert.equal(save.coins, 3200, 'progress survives reload');
  await tap('start'); await page.waitForSelector('[data-act="go:map"]');
  await tap('go:kitshop');
  await page.waitForFunction(() => {
    const imgs = [...document.querySelectorAll('.fighter-concept')];
    return imgs.length === 4 && imgs.every((img) => img.complete && img.naturalWidth > 0);
  });
  await tap('kittab:weapons');
  assert.equal(await page.locator('.card').count(), 14, 'all arena weapons are presented in the loadout');
  assert.ok(await page.locator('.weapon-concept').evaluateAll((imgs) => imgs.length === 3 && imgs.every((img) => img.complete && img.naturalWidth > 0)), 'weapon concept art loads');
  assert.ok(await page.locator('.card').filter({ hasText: 'STRENGTH:' }).count() >= 8, 'new weapons show strengths and weaknesses');
  await tap('go:menu');
  // gameplay with real multi-touch (run + jump at once)
  await tap('intro:story:0');
  assert.ok(await page.isVisible('.pad.right [data-action="jump"]'));
  const cdp = await page.context().newCDPSession(page);
  const centre = async (sel) => { const b = await page.locator(sel).boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
  const x0 = await page.evaluate(() => window.__olc.world.p.x);
  const right = { ...(await centre('.pad.left [data-action="right"]')), id: 1 }, jump = { ...(await centre('.pad.right [data-action="jump"]')), id: 2 };
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [right] });
  await page.waitForTimeout(500);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [right, jump] });
  await page.waitForTimeout(150);
  const mid = await page.evaluate(() => ({ x: window.__olc.world.p.x, air: !window.__olc.world.p.onGround }));
  await shot('03_play');
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  assert.ok(mid.x > x0 + 50, 'moved'); assert.ok(mid.air, 'jumped while running');
  await page.click('#pausebtn'); assert.equal(await screen(), 'pause'); await shot('04_pause');
  const t = await page.evaluate(() => window.__olc.world.time); await page.waitForTimeout(300);
  assert.equal(await page.evaluate(() => window.__olc.world.time), t, 'paused');
  await tap('go:settings'); await tap('go:pause'); assert.equal(await screen(), 'pause'); await tap('resume');
  await page.keyboard.press('Escape'); assert.equal(await screen(), 'pause'); await tap('resume');
  await page.evaluate(() => window.__olc.world.finish(true, 'test')); await page.waitForSelector('text=VICTORY'); await shot('05_victory');
  await tap('intro:story:1'); await page.evaluate(() => window.__olc.world.finish(false, 'Out of hearts')); await page.waitForSelector('text=GAME OVER'); await shot('06_gameover');
  await tap('quit');
  // boss flow
  await page.evaluate(() => window.__olc.act('intro:story:31')); await shot('07_bossintro'); await tap('fight');
  await page.waitForTimeout(1800); assert.ok(await page.isVisible('#bossbar')); await shot('08_boss');
  await page.evaluate(() => window.__olc.act('quit'));
  // every world renders, plus the other modes
  for (const lv of [4, 8, 12, 16, 20, 24]) { await page.evaluate((n) => { window.__olc.act(`intro:story:${n}`); window.__olc.world.p.x = 700; window.__olc.world.p.y = 100; }, lv); await page.waitForTimeout(700); await shot(`w_${lv / 4 + 1}`); }
  for (const m of ['endless', 'survival']) { await page.evaluate((n) => window.__olc.act(`run:${n}:0`), m); await page.waitForTimeout(900); await shot('m_' + m); }
  await page.evaluate(() => window.__olc.act('quit'));
  // ARENA 1V1: setup, difficulty + style, fight, nine-button pad, pause, quit
  await tap('go:modes'); await tap('go:arena'); assert.equal(await screen(), 'arena'); await shot('s_arena_setup');
  await tap('arena:diff:normal'); await tap('arena:style:tech'); await tap('arena:start');
  await page.waitForTimeout(3300); // countdown
  assert.ok(await page.isVisible('.pad.duelgrid'), 'nine-button duel pad shown');
  assert.ok(await page.isVisible('#ultbtn'), 'ultimate button exists');
  assert.equal(await page.locator('.pad.duelgrid .control-icon').count(), 9, 'every arena action has a supplied icon');
  assert.ok(await page.locator('.pad.duelgrid .control-icon').evaluateAll((imgs) => imgs.every((img) => img.complete && img.naturalWidth > 0)), 'arena icons load as images');
  assert.equal(await page.locator('.pad.duelgrid .control-icon').evaluateAll((imgs) => new Set(imgs.map((img) => new URL(img.src).pathname)).size), 9, 'each Arena action uses a distinct icon asset');
  await page.evaluate(() => { window.__olc.arena.state.f[0].energy = 1; window.__olc.arena.state.f[0].ult = 1; });
  for (const action of ['jump', 'special', 'ult', 'punch', 'kick', 'heavy', 'down', 'grab']) {
    const key = action === 'down' ? 'dash' : action;
    const before = await page.evaluate((field) => window.__olc.arena.mine[field], key);
    await page.locator(`.pad.duelgrid [data-action="${action}"]`).click({ force: true });
    await page.waitForTimeout(90);
    assert.ok(await page.evaluate(({ field, value }) => window.__olc.arena.mine[field] > value, { field: key, value: before }), `${action} button is wired to gameplay`);
  }
  const block = await page.locator('.pad.duelgrid [data-action="block"]').boundingBox();
  await page.mouse.move(block.x + block.width / 2, block.y + block.height / 2); await page.mouse.down(); await page.waitForTimeout(100);
  assert.ok(await page.evaluate(() => window.__olc.arena.mine.blockHeld), 'block is held while pressed');
  await page.mouse.up();
  await page.click('.pad.duelgrid [data-action="punch"]'); await page.waitForTimeout(500);
  assert.ok(await page.evaluate(() => window.__olc.arena.state.f[1].hp) <= 100, 'arena fight runs');
  await shot('s_arena_fight');
  await page.click('#pausebtn'); assert.equal(await screen(), 'arenapause'); await shot('s_arenapause');
  await tap('arena:resume'); await page.click('#pausebtn'); await tap('arena:quit'); assert.equal(await screen(), 'menu');
  // New progression and combat modes
  await tap('go:profile'); assert.equal(await screen(), 'profile');
  await page.evaluate(() => { window.__olc.save.skillPoints = 1; });
  await tap('go:skills'); assert.equal(await screen(), 'skills');
  await tap('skill:momentum');
  assert.ok(await page.evaluate(() => window.__olc.save.skills.includes('momentum')), 'skill unlock persists');
  await page.evaluate(() => window.__olc.act('go:menu'));
  await tap('go:modes'); await tap('run:zombie:0');
  assert.equal(await page.evaluate(() => window.__olc.world.run.mode), 'zombie');
  await page.waitForFunction(() => window.__olc.world.enemies.some((e) => e.kind === 'zombie'));
  await shot('m_zombie');
  await page.evaluate(() => window.__olc.act('quit'));
  await tap('go:modes'); await tap('go:training'); await tap('training:start');
  assert.equal(await page.evaluate(() => window.__olc.arena.mode), 'training');
  assert.equal(await page.evaluate(() => window.__olc.arena.ai), null, 'training dummy has no AI');
  await page.waitForTimeout(3300);
  const trainingHealth = await page.evaluate(() => window.__olc.arena.state.f.map((f) => f.hp));
  await page.waitForTimeout(1000);
  assert.deepEqual(await page.evaluate(() => window.__olc.arena.state.f.map((f) => f.hp)), trainingHealth, 'training dummy does not attack');
  await page.evaluate(() => {
    const [player, dummy] = window.__olc.arena.state.f;
    player.x = 400; dummy.x = 440; dummy.hp = 1;
  });
  await page.click('.pad.duelgrid [data-action="punch"]'); await page.waitForTimeout(700);
  assert.equal(await page.evaluate(() => window.__olc.arena.state.f[1].hp), 100, 'training dummy resets after knockout');
  assert.equal(await page.evaluate(() => window.__olc.arena.state.phase), 'fight', 'training keeps the session active');
  await shot('m_training');
  await page.evaluate(() => window.__olc.act('quit'));
  await tap('go:modes'); await tap('classic:start');
  assert.equal(await page.evaluate(() => window.__olc.arena.mode), 'classic');
  assert.deepEqual(await page.evaluate(() => window.__olc.arena.state.f.map((f) => f.char)), ['volt', 'ember']);
  assert.deepEqual(await page.evaluate(() => window.__olc.arena.state.f.map((f) => f.weapon)), ['sword', 'sword']);
  await shot('m_classic');
  await page.evaluate(() => window.__olc.act('quit'));
  assert.ok(await page.evaluate(() => window.__olc.audio.ctx.state === 'running' && window.__olc.audio.played > 5), 'audio playing');
  // resize
  await page.setViewportSize({ width: 640, height: 360 }); await page.waitForTimeout(300); await shot('09_small');
  await page.evaluate(() => window.__olc.act('quit')); await shot('10_small_menu');
  // Persian: chosen language is applied, remembered, and the screens render right-to-left
  await page.setViewportSize({ width: 844, height: 390 });
  await tap('go:settings'); await tap('lang:fa'); await shot('fa_settings'); await page.reload();
  assert.equal(await screen(), 'splash', 'language is remembered'); await shot('fa_splash');
  await tap('start'); await page.waitForSelector('[data-act="go:map"]'); await page.waitForTimeout(300); await shot('fa_menu');
  assert.equal(await page.getAttribute('#screen', 'dir'), 'rtl');
  for (const s of ['map', 'modes', 'skins', 'lan', 'achievements']) { await tap('go:' + s); await shot('fa_' + s); await tap('go:menu'); }
  await page.evaluate(() => window.__olc.act('intro:story:0')); await page.waitForTimeout(500); await shot('fa_play');
  await page.evaluate(() => window.__olc.world.finish(true, 'Cleared')); await page.waitForSelector('text=پیروزی'); await shot('fa_victory');
  assert.deepEqual(errors, []);
  console.log('BROWSER TEST PASSED');
} finally { await browser.close(); server.kill(); }

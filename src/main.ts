/** App shell: DOM screens (from the Stitch designs), game loop and lifecycle. */
import { WORLDS, LEVEL_COUNT, worldOf, levelName, objectiveOf, OBJECTIVE_TEXT } from './data/worlds.js';
import { SKINS, SCARVES, WEAPONS, UPGRADES, MAX_RANK, upgradeCost, ABILITIES, ACHIEVEMENTS, DAILY_POOL, CHALLENGES } from './data/items.js';
import { save, persist, resetSave, totalStars } from './services/save.js';
import { audio } from './services/audio.js';
import { input } from './services/input.js';
import { World, Run } from './game/world.js';
import { render, images, drawHero, drawBoss, fx, VIEW_H } from './game/render.js';
import { Duel } from './duel.js';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>('game'), ctx = canvas.getContext('2d')!;
const screenEl = $('screen'), hud = $('hud');
let world: World | null = null, paused = false, current = 'splash', camX = 0, viewW = 800, last = 0, acc = 0, resultShown = false, selectedWorld = 0, settingsFrom = 'menu';

const duel = new Duel(() => duelChanged());
let duelOver = false;
function duelChanged(): void {
  duelOver = false;
  if (duel.status === 'playing') show('duel');
  else if (current === 'duel' || current === 'duelpause' || current === 'duelend' || current === 'lan') show('lan');
}

/* ---------- screen templates ---------- */
const btn = (act: string, label: string, cls = '', disabled = false) => `<button class="btn ${cls}" data-act="${act}" ${disabled ? 'disabled' : ''}>${label}</button>`;
const coinPill = () => `<span class="pill coin">◉ ${save.coins.toLocaleString('en-US')}</span>`;
const header = (title: string, back = 'menu', extra = coinPill()) => `<header>${btn('go:' + back, '←', 'icon')}<h2>${title}</h2><div class="grow"></div>${extra}</header>`;
const page = (title: string, body: string, back = 'menu', extra?: string) => `<section class="page">${header(title, back, extra)}<div class="body">${body}</div></section>`;
const art = (name: string, body: string, cls = '') => `<section class="art ${cls}" style="background-image:url(img/${name}.webp)">${body}</section>`;
const shopTabs = (on: string) => `<nav class="tabs">${[['skins', 'SKINS'], ['weapons', 'WEAPONS'], ['upgrades', 'UPGRADES']].map(([id, n]) => btn('go:' + id, n!, id === on ? 'primary' : '')).join('')}</nav>`;
const bar = (v: number) => `<div class="bar"><i style="width:${Math.min(100, v * 100)}%"></i></div>`;
const buyCard = (kind: string, id: string, name: string, desc: string, price: number, owned: boolean, equipped: boolean, preview: string) =>
  `<article class="card ${equipped ? 'on' : ''}">${preview}<h3>${name}</h3><p>${desc}</p>${equipped ? btn('noop', '✓ EQUIPPED', 'ok', true)
    : owned ? btn(`equip:${kind}:${id}`, 'EQUIP', 'primary') : btn(`buy:${kind}:${id}`, `◉ ${price.toLocaleString('en-US')}`, 'gold', save.coins < price)}</article>`;
const heroCanvas = (skin: string) => `<canvas class="preview" width="110" height="90" data-skin="${skin}"></canvas>`;

function dailies() {
  const date = new Date().toLocaleDateString('en-CA');
  const seed = [...date].reduce((a, ch) => a + ch.charCodeAt(0), 0);
  const list = [0, 1, 2].map((i) => DAILY_POOL[(seed + i * 2) % DAILY_POOL.length]!);
  if (save.daily.date !== date) { save.daily = { date, base: Object.fromEntries(Object.entries(save.stats)), claimed: [] }; persist(); }
  return list.map((d) => ({ ...d, have: Math.min(d.goal, save.stats[d.stat] - (save.daily.base[d.stat] ?? 0)), claimed: save.daily.claimed.includes(d.id) }));
}
const claimable = () => dailies().filter((d) => d.have >= d.goal && !d.claimed).length;

const SCREENS: Record<string, () => string> = {
  splash: () => `<section class="splash" data-act="start"><small>ONE SHADOW · ONE SCARF · THIRTY-TWO TRIALS</small><h1>ONE LAST<br><em>CHANCE</em></h1>${btn('start', 'TAP TO ENTER →', 'gold big')}</section>`,
  loading: () => art('gameplay_hud', `<div class="bottom"><h2>LOADING…</h2><p>Tip: tap ▼ while running to slide under walls. Tap it standing still or mid-air to dodge.</p><div class="bar"><i id="load" style="width:0%"></i></div></div>`),
  menu: () => art('main_menu', `<div class="top">${btn('go:daily', `📅 DAILY${claimable() ? ` <b class="badge">${claimable()}</b>` : ''}`)}${btn('go:achievements', '🏆 TROPHIES')}<div class="grow"></div>${coinPill()}${btn('go:settings', '⚙', 'icon')}</div>
    <div class="menu"><small>STAGE ${levelName(save.unlocked - 1)} · ${WORLDS[worldOf(save.unlocked - 1)]!.name.toUpperCase()}</small><h1>ONE LAST<br><em>CHANCE</em></h1>
    ${btn(`intro:story:${save.unlocked - 1}`, 'PLAY ▶', 'gold big')}
    <div class="row">${btn('go:map', 'STORY MAP')}${btn('go:modes', 'MODES')}${btn('go:lan', '⚔ LAN ARENA', 'primary')}</div>
    <div class="row">${btn('go:heroes', 'HERO')}${btn('go:custom', 'CUSTOMIZE')}${btn('go:skins', 'SHOP')}</div></div>`, 'menu-art'),
  lan: () => {
    const s = duel.status, ip = duel.address;
    const body = s === 'idle' ? `<div class="grid"><article class="card"><h3>Create room</h3><p>This phone hosts the match.</p>${btn('lan:host', 'HOST', 'gold big')}</article>
        <article class="card"><h3>Join room</h3><p>Find a friend's room.</p>${btn('lan:search', 'SEARCH', 'primary big')}</article></div>`
      : s === 'hosting' ? `<article class="card"><h3>Room is open</h3><p>On the other phone: LAN ARENA → SEARCH.</p>${ip ? `<p>If it does not appear, type this address there: <b class="mono">${ip.replace(/[^\w.\-]/g, '')}</b></p>` : ''}${btn('lan:cancel', 'CANCEL')}</article>`
      : `<div class="settings">${duel.rooms.map((r) => btn('lan:join:' + r.replace(/[^\w.\-]/g, ''), `▶ JOIN ${r.replace(/[^\w.\-]/g, '')}`, 'gold big')).join('')}
        <div class="row"><input id="ip" inputmode="decimal" placeholder="192.168.1.5" aria-label="Room address">${btn('lan:manual', 'JOIN', 'primary')}${btn('lan:cancel', 'CANCEL')}</div></div>`;
    return page('LAN ARENA', `<p>Two players on the same Wi-Fi or hotspot. No internet needed. Best of three rounds.</p><p><b>${duel.message}</b></p>${body}`);
  },
  duel: () => '',
  duelpause: () => `<section class="overlay"><div class="modal"><h2>LEAVE MATCH?</h2><p>The match keeps running.</p>${btn('lan:resume', 'KEEP FIGHTING', 'gold big')}${btn('lan:leave', 'LEAVE')}</div></section>`,
  duelend: () => `<section class="duelend">${btn('lan:rematch', '↻ REMATCH', 'gold big')}${btn('lan:leave', 'LEAVE')}</section>`,
  map: () => art('story_mode_map', page('STORY MODE MAP', `<div class="grid">${WORLDS.map((w, i) => {
    const open = save.unlocked > i * 4, stars = [0, 1, 2, 3].reduce((a, k) => a + (save.stars[i * 4 + k] ?? 0), 0);
    return `<button class="card world" data-act="world:${i}" ${open ? '' : 'disabled'}><small>CHAPTER ${i + 1}</small><h3>${w.name}</h3><p>${open ? w.hint : '🔒 Clear the previous chapter'}</p><span>★ ${stars}/12</span></button>`;
  }).join('')}</div>`, 'menu', `<span class="pill">★ ${totalStars()} / 96</span>`)),
  levels: () => page('LEVEL SELECT', `<nav class="tabs">${WORLDS.map((_, i) => btn('world:' + i, String(i + 1), i === selectedWorld ? 'primary' : '', save.unlocked <= i * 4)).join('')}</nav>
    <h3>${WORLDS[selectedWorld]!.name}</h3><div class="grid four">${[0, 1, 2, 3].map((k) => {
    const n = selectedWorld * 4 + k, s = save.stars[n] ?? 0;
    return `<button class="card level ${k === 3 ? 'boss' : ''} ${n === save.unlocked - 1 ? 'on' : ''}" data-act="intro:story:${n}" ${n < save.unlocked ? '' : 'disabled'}><h2>${n < save.unlocked ? levelName(n) : '🔒'}</h2><p>${k === 3 ? '☠ ' + WORLDS[selectedWorld]!.boss.name : OBJECTIVE_TEXT[objectiveOf(n)]}</p><span class="stars">${'★'.repeat(s)}${'☆'.repeat(3 - s)}</span>${save.secrets.includes(n) ? '<i>💎</i>' : ''}</button>`;
  }).join('')}</div>`, 'map', `<span class="pill">★ ${totalStars()} / 96</span>`),
  modes: () => page('GAME MODES', `<div class="grid">
    <article class="card on"><h3>LAN Arena</h3><p>Fight a friend on the same Wi-Fi.</p>${btn('go:lan', 'PLAY', 'gold')}</article>
    <article class="card"><h3>Story</h3><p>32 levels, 8 bosses.</p>${btn('go:map', 'OPEN MAP', 'primary')}</article>
    <article class="card"><h3>Endless</h3><p>Run as far as you can. Best: ${save.stats.endlessBest} m</p>${btn('run:endless:0', 'START', 'gold')}</article>
    <article class="card"><h3>Survival</h3><p>Hold the arena. Best wave: ${save.stats.waveBest}</p>${btn('run:survival:0', 'START', 'gold')}</article>
    <article class="card"><h3>Challenge</h3><p>${save.challengesWon.length}/${CHALLENGES.length} won</p>${btn('go:challenges', 'VIEW', 'primary')}</article></div>`),
  challenges: () => page('CHALLENGE MODE', `<div class="grid">${CHALLENGES.map((c) => `<article class="card"><h3>${c.name}</h3><p>${c.desc}. First win: ◉ ${c.reward}</p>${btn(`run:challenge:${c.level}:${c.id}`, save.challengesWon.includes(c.id) ? '✓ REPLAY' : 'START', 'gold')}</article>`).join('')}</div>`, 'modes'),
  heroes: () => page('CHARACTER SELECT', `<div class="grid">${SKINS.map((s) => {
    const owned = save.skins.includes(s.id);
    return `<article class="card ${save.skin === s.id ? 'on' : ''}">${heroCanvas(s.id)}<h3>${s.name}</h3><p>${s.perk}</p>${save.skin === s.id ? btn('noop', '✓ SELECTED', 'ok', true) : owned ? btn('equip:skin:' + s.id, 'SELECT', 'primary') : btn('go:skins', '🔒 IN SHOP')}</article>`;
  }).join('')}</div>`),
  custom: () => page('CHARACTER LOADOUT', `<div class="loadout"><div class="stage">${heroCanvas(save.skin)}</div><div>
    <h3>Scarf dye</h3><div class="row">${Object.entries(SCARVES).map(([id, col]) => `<button class="swatch ${save.scarf === id ? 'on' : ''}" style="background:${col}" data-act="equip:scarf:${id}" aria-label="${id}"></button>`).join('')}</div>
    <h3>Weapon</h3><div class="row">${WEAPONS.filter((w) => save.weapons.includes(w.id)).map((w) => btn('equip:weapon:' + w.id, w.name, save.weapon === w.id ? 'primary' : '')).join('')}</div>
    <h3>Special ability</h3><div class="row">${ABILITIES.filter((a) => save.abilities.includes(a.id)).map((a) => btn('equip:ability:' + a.id, a.name, save.ability === a.id ? 'primary' : '')).join('')}</div>
    ${btn('go:skins', '🛍 OPEN SHOP', 'gold')}</div></div>`),
  skins: () => page('SHOP', `${shopTabs('skins')}<div class="grid">${SKINS.map((s) => buyCard('skin', s.id, s.name, s.perk, s.price, save.skins.includes(s.id), save.skin === s.id, heroCanvas(s.id))).join('')}</div>`),
  weapons: () => page('ARMORY', `${shopTabs('weapons')}<div class="grid">${WEAPONS.map((w) => buyCard('weapon', w.id, w.name, `Damage ${w.dmg} · ${w.ranged ? 'Ranged' : 'Reach ' + w.range} · ${w.cool}s`, w.price, save.weapons.includes(w.id), save.weapon === w.id, `<div class="blade" style="background:${w.color}"></div>`)).join('')}</div>`),
  upgrades: () => page('UPGRADES', `${shopTabs('upgrades')}<div class="grid">${UPGRADES.map((u) => {
    const r = save.upgrades[u.id], cost = upgradeCost(u.base, r);
    return `<article class="card"><h3>${u.name}</h3><p>${u.desc}</p>${bar(r / MAX_RANK)}<small>LVL ${r}/${MAX_RANK}</small>${r >= MAX_RANK ? btn('noop', 'MAXED', 'ok', true) : btn('upgrade:' + u.id, `UPGRADE ◉ ${cost}`, 'gold', save.coins < cost)}</article>`;
  }).join('')}${ABILITIES.map((a) => buyCard('ability', a.id, a.name, a.desc, a.price, save.abilities.includes(a.id), save.ability === a.id, '<small>SPECIAL</small>')).join('')}</div>`),
  achievements: () => page('ACHIEVEMENTS', `<div class="grid">${ACHIEVEMENTS.map((a) => {
    const v = save.stats[a.stat], done = v >= a.goal, got = save.claimed.includes(a.id);
    return `<article class="card ${done && !got ? 'on' : ''}"><h3>${a.name}</h3><p>${a.desc}</p>${bar(v / a.goal)}<small>${Math.min(v, a.goal)} / ${a.goal}</small>${got ? btn('noop', '✓ CLAIMED', 'ok', true) : btn('claim:' + a.id, `CLAIM +${a.reward}`, 'gold', !done)}</article>`;
  }).join('')}</div>`),
  daily: () => page('DAILY CHALLENGES', `<p>New missions at midnight.</p><div class="grid">${dailies().map((d) => `<article class="card"><h3>${d.name}</h3>${bar(d.have / d.goal)}<small>${d.have} / ${d.goal}</small>${d.claimed ? btn('noop', '✓ CLAIMED', 'ok', true) : btn('daily:' + d.id, `CLAIM +${d.reward}`, 'gold', d.have < d.goal)}</article>`).join('')}</div>`),
  settings: () => {
    const s = save.settings;
    const slider = (k: string, n: string, v: number, min = 0, max = 1) => `<label>${n}<input type="range" min="${min}" max="${max}" step="0.05" value="${v}" data-set="${k}"></label>`;
    const toggle = (k: 'shake' | 'vibrate', n: string) => `<label>${n}${btn('toggle:' + k, s[k] ? 'ON' : 'OFF', s[k] ? 'primary' : '')}</label>`;
    return page('SETTINGS', `<div class="settings">${slider('master', 'Master volume', s.master)}${slider('music', 'Music', s.music)}${slider('sfx', 'Effects', s.sfx)}${slider('buttonScale', 'Touch button size', s.buttonScale, 0.8, 1.3)}${toggle('shake', 'Screen shake')}${toggle('vibrate', 'Vibration')}
      <p>Keyboard: A/D or arrows move · Space jump · S slide/dodge · J attack · K special · E use · Esc pause</p>${btn('go:privacy', 'PRIVACY')}${btn('reset', 'RESET ALL PROGRESS', 'danger')}</div>`, settingsFrom);
  },
  privacy: () => page('PRIVACY', `<div class="settings" dir="rtl" lang="fa"><p>این بازی هیچ اطلاعات شخصی جمع‌آوری نمی‌کند، حساب کاربری ندارد و تبلیغ نمایش نمی‌دهد.</p><p>پیشرفت بازی فقط روی همین دستگاه ذخیره می‌شود و با «حذف همه پیشرفت» پاک می‌شود.</p><p>دسترسی شبکه و وای‌فای فقط برای اتصال دو گوشی در آرنای محلی استفاده می‌شود. در این حالت آدرس محلی دستگاه و دکمه‌های فشرده‌شده فقط برای گوشی مقابل فرستاده می‌شود.</p><p>دسترسی لرزش فقط برای بازخورد ضربه‌هاست.</p></div>`, 'settings'),
  bossintro: () => {
    const b = WORLDS[worldOf(world!.run.level)]!.boss;
    return art(world!.run.level === 31 ? 'boss_introduction' : 'game_over_screen', `<div class="intro"><small class="warn">⚠ WARNING · STAGE ${levelName(world!.run.level)} BOSS</small><h1><em>${b.name}</em></h1><p>${b.title}</p><p>MAX HP ${b.hp} · 2 PHASES</p><canvas id="bossview" width="260" height="190"></canvas><div class="row">${btn('quit', 'RETREAT')}${btn('fight', 'FIGHT ⚔', 'gold big')}</div></div>`);
  },
  pause: () => `<section class="overlay"><div class="modal"><small>${runTitle()}</small><h2>PAUSED</h2><p>${objectiveLine()}</p>${btn('resume', '▶ RESUME', 'gold big')}${btn('restart', '↻ RESTART')}<div class="row">${btn('mute:music', `MUSIC: ${save.settings.music ? 'ON' : 'OFF'}`)}${btn('mute:sfx', `SFX: ${save.settings.sfx ? 'ON' : 'OFF'}`)}</div>${btn('go:settings', '⚙ SETTINGS')}${btn('quit', '⌂ MAIN MENU')}</div></section>`,
  victory: () => {
    const r = world!.result!, n = world!.run.level, story = world!.run.mode === 'story';
    return art('victory_screen', `<div class="result"><small>${runTitle()} CLEARED</small><h1><em class="gold-text">VICTORY!</em></h1>${story ? `<div class="bigstars">${'★'.repeat(r.stars)}<span>${'★'.repeat(3 - r.stars)}</span></div>` : ''}
      <p>Clear time <b>${fmt(r.time)}</b></p><p>Coins collected <b>+${r.coins}</b></p><p>Bonus <b>+${r.bonus}</b></p>
      ${story && n === LEVEL_COUNT - 1 ? '<p><b>ZERO PRIME has fallen. Campaign complete!</b></p>' : ''}
      ${story && n < LEVEL_COUNT - 1 ? btn('intro:story:' + (n + 1), 'NEXT STAGE →', 'gold big') : ''}<div class="row">${btn('restart', '↻ REPLAY')}${btn('quit', '⌂ HOME')}</div></div>`, 'right');
  },
  gameover: () => {
    const r = world!.result!, m = world!.run.mode;
    return art('game_over_screen', `<div class="result"><small>${runTitle()}${m === 'story' || m === 'challenge' ? ` · ${r.progress}% REACHED` : ''}</small><h1><em>GAME OVER</em></h1><p>${r.reason}</p>
      ${m === 'endless' ? `<p>Distance <b>${r.score} m</b> · Best <b>${save.stats.endlessBest} m</b></p>` : ''}${m === 'survival' ? `<p>Wave <b>${r.score}</b> · Best <b>${save.stats.waveBest}</b></p>` : ''}
      <p>Coins salvaged <b>+${r.coins}</b></p>${btn('restart', '↻ RETRY', 'gold big')}<div class="row">${btn('go:upgrades', 'UPGRADE')}${btn('quit', '⌂ HOME')}</div></div>`, 'right');
  },
};

const fmt = (t: number) => `${String(Math.floor(t / 60)).padStart(2, '0')}:${(t % 60).toFixed(2).padStart(5, '0')}`;
const runTitle = () => { const r = world!.run; return r.mode === 'story' ? `STAGE ${levelName(r.level)}` : r.mode === 'challenge' ? world!.challenge!.name.toUpperCase() : r.mode.toUpperCase(); };
function objectiveLine(): string {
  const w = world!;
  if (w.run.mode === 'endless') return `${w.score} m`;
  if (w.run.mode === 'survival') return `Wave ${w.wave} · ${w.enemies.length} left`;
  if (w.challenge) return `${w.challenge.desc} · ${Math.max(0, w.challenge.time - w.time).toFixed(0)}s${w.challenge.rule === 'coins' ? ` · ${w.coins}/30` : ''}`;
  const o = w.L.objective;
  return OBJECTIVE_TEXT[o] + (o === 'shards' ? ` (${w.shards}/3)` : o === 'hunt' ? ` (${w.enemies.filter((e) => e.marked).length} left)` : '');
}

/* ---------- navigation ---------- */
function show(name: string): void {
  if (name === 'settings') settingsFrom = current === 'pause' ? 'pause' : current === 'settings' ? settingsFrom : 'menu';
  const keep = name === current ? screenEl.querySelector('.body')?.scrollTop ?? 0 : 0;
  current = name;
  screenEl.innerHTML = name ? SCREENS[name]!() : '';
  screenEl.hidden = !name || name === 'duel';
  const dueling = duel.status === 'playing';
  hud.hidden = !(dueling ? name === 'duel' : world && (name === '' || name === 'pause'));
  hud.classList.toggle('duel', dueling);
  canvas.hidden = !world && !dueling;
  const body = screenEl.querySelector('.body'); if (body) body.scrollTop = keep;
  for (const cv of screenEl.querySelectorAll<HTMLCanvasElement>('.preview')) {
    const c = cv.getContext('2d')!, skin = SKINS.find((s) => s.id === cv.dataset['skin'])!;
    drawHero(c, 58, 82, 1, 'idle', 0.3, skin, SCARVES[save.scarf]!, WEAPONS.find((w) => w.id === save.weapon)!.color, 1.3);
  }
}
function startRun(run: Run): void {
  fx.clear(); world = new World(run); paused = false; resultShown = false; input.clear(); camX = 0;
  audio.setTheme(world.worldIndex);
  if (world.bossIntroPending) {
    show('bossintro');
    const c = $<HTMLCanvasElement>('bossview').getContext('2d')!, def = WORLDS[world.worldIndex]!.boss;
    drawBoss(c, { def, x: 130 - 35 * def.size, y: 185 - 100 * def.size, w: 70 * def.size, h: 100 * def.size, vx: 0, vy: 0, hp: 1, max: 1, dir: -1, state: 'idle', t: 0, move: 'charge', next: 0, hurt: 0, phase: 1, dead: false }, 0);
  } else show('');
}
function quit(to = 'menu'): void { if (world && !world.result && world.coins) { save.coins += world.coins; persist(); } world = null; input.clear(); audio.setTheme(0); show(to); }
function pause(): void { if (world && !world.result && current === '') { paused = true; input.clear(); show('pause'); } }
function resume(): void { paused = false; input.clear(); show(''); }
function back(): boolean {
  if (current === '') pause(); else if (current === 'pause') resume(); else if (current === 'settings' && settingsFrom === 'pause') show('pause');
  else if (current === 'duel') show('duelpause'); else if (current === 'duelpause') show('duel'); else if (current === 'duelend' || current === 'lan') { duel.leave(); duel.message = ''; show('menu'); }
  else if (current === 'privacy') show('settings');
  else if (['victory', 'gameover', 'bossintro'].includes(current)) quit(); else if (current === 'menu' || current === 'splash') return false;
  else show(current === 'levels' ? 'map' : current === 'challenges' ? 'modes' : 'menu');
  return true;
}

function act(a: string): void {
  const [cmd, x = '', y = '', z] = a.split(':');
  switch (cmd) {
    case 'start': {
      audio.unlock(); show('loading');
      const names = ['main_menu', 'night_city', 'gameplay_hud', 'story_mode_map', 'victory_screen', 'game_over_screen', 'boss_introduction'];
      let done = 0;
      void Promise.all(names.map((n) => new Promise<void>((ok) => {
        const img = new Image(); images[n] = img;
        img.onload = img.onerror = () => { done++; const el = document.getElementById('load'); if (el) el.style.width = `${(done / names.length) * 100}%`; ok(); };
        img.src = `img/${n}.webp`;
      }))).then(() => setTimeout(() => show('menu'), 300));
      return;
    }
    case 'lan':
      if (x === 'host') void duel.host();
      else if (x === 'search') void duel.search();
      else if (x === 'join') void duel.join(y);
      else if (x === 'manual') void duel.join($<HTMLInputElement>('ip').value.trim());
      else if (x === 'cancel') { duel.leave(); duel.message = ''; show('lan'); }
      else if (x === 'resume') { input.clear(); show('duel'); }
      else if (x === 'rematch') { duel.rematch(); }
      else if (x === 'leave') { duel.leave(); duel.message = ''; audio.setTheme(0); show('menu'); }
      return;
    case 'go':
      if (current === 'lan') { duel.leave(); duel.message = ''; }
      if (world && x !== 'settings') { if (current === 'settings' && x === 'pause') { show('pause'); return; } quit(x); return; }
      show(x); return;
    case 'world': selectedWorld = +x; show('levels'); return;
    case 'intro': case 'run': startRun(cmd === 'intro' ? { mode: 'story', level: +y } : { mode: x as Run['mode'], level: +y, challenge: z }); return;
    case 'fight': world!.startBoss(); camX = world!.p.x - 100; show(''); return;
    case 'resume': resume(); return;
    case 'restart': startRun(world!.run); return;
    case 'quit': quit(); return;
    case 'buy': {
      const item = x === 'skin' ? SKINS.find((s) => s.id === y) : x === 'weapon' ? WEAPONS.find((s) => s.id === y) : ABILITIES.find((s) => s.id === y);
      const list = (x === 'skin' ? save.skins : x === 'weapon' ? save.weapons : save.abilities) as string[];
      if (!item || list.includes(y) || save.coins < item.price) return;
      save.coins -= item.price; list.push(y); audio.play('coin'); act(`equip:${x}:${y}`); return;
    }
    case 'equip': (save as unknown as Record<string, string>)[x] = y; break;
    case 'upgrade': {
      const u = UPGRADES.find((k) => k.id === x)!, r = save.upgrades[u.id], cost = upgradeCost(u.base, r);
      if (r >= MAX_RANK || save.coins < cost) return;
      save.coins -= cost; save.upgrades[u.id] = r + 1; audio.play('coin'); break;
    }
    case 'claim': { const k = ACHIEVEMENTS.find((q) => q.id === x)!; if (save.claimed.includes(x) || save.stats[k.stat] < k.goal) return; save.claimed.push(x); save.coins += k.reward; audio.play('win'); break; }
    case 'daily': { const d = dailies().find((q) => q.id === x)!; if (d.claimed || d.have < d.goal) return; save.daily.claimed.push(x); save.coins += d.reward; audio.play('win'); break; }
    case 'toggle': save.settings[x as 'shake' | 'vibrate'] = !save.settings[x as 'shake' | 'vibrate']; break;
    case 'mute': save.settings[x as 'music' | 'sfx'] = save.settings[x as 'music' | 'sfx'] ? 0 : 0.7; break;
    case 'reset': { // two taps: native confirm() is blocked in some web views
      const el = screenEl.querySelector<HTMLElement>('[data-act="reset"]')!;
      if (!el.dataset['armed']) { el.dataset['armed'] = '1'; el.textContent = 'TAP AGAIN TO ERASE EVERYTHING'; return; }
      resetSave(); applyScale(); break;
    }
    default: return;
  }
  persist(); show(current);
}

/* ---------- HUD, sizing, loop ---------- */
const applyScale = () => document.documentElement.style.setProperty('--btn', String(save.settings.buttonScale));
function updateHud(): void {
  const w = world!, p = w.p;
  const set = (id: string, v: string) => { const el = $(id); if (el.innerHTML !== v) el.innerHTML = v; };
  set('hp', '♥'.repeat(Math.max(0, p.hp)) + `<span>${'♥'.repeat(Math.max(0, p.maxHp - p.hp))}</span>`);
  set('stage', runTitle()); set('timer', fmt(w.time).slice(0, 5)); set('coins', `◉ ${w.coins}`);
  set('goal', objectiveLine()); set('msg', w.messageT > 0 ? w.message : '');
  $('flow').style.width = `${p.energy * 100}%`;
  $('specialbtn').classList.toggle('ready', p.energy >= 1);
  $('usebtn').classList.toggle('ready', w.L.items.some((i) => i.kind === 'lever' && !i.got && Math.abs(i.x - p.x) < 60));
  const b = w.boss;
  $('bossbar').hidden = !b || b.dead;
  if (b) { set('bossname', `☠ ${b.def.name} · PHASE ${b.phase === 2 ? 'II' : 'I'} · ${Math.ceil(b.hp)} / ${b.max}`); $('bossfill').style.width = `${(b.hp / b.max) * 100}%`; }
}
function resize(): void {
  const dpr = Math.min(devicePixelRatio || 1, 1.5), w = innerWidth, h = innerHeight;
  canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
  // Show 450 logical px of height, but never less than 640 of width (portrait / narrow windows).
  viewW = Math.max(640, VIEW_H * (w / h));
}
function frame(ts: number): void {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (ts - last) / 1000 || 0); last = ts;
  if (duel.status === 'playing') {
    const over = duel.update(dt);
    if (duel.status !== 'playing') return;
    duel.draw(ctx);
    if (over !== duelOver) { duelOver = over; input.clear(); show(over ? 'duelend' : 'duel'); }
    return;
  }
  if (!world || paused || current === 'bossintro' || (resultShown && current !== '')) return;
  acc += dt;
  const STEP = 1 / 60;
  while (acc >= STEP) {
    acc -= STEP; fx.update(STEP);
    if (fx.freeze > 0) { fx.freeze -= STEP; continue; } // brief hit-stop
    input.step(); world.update(STEP);
  }
  draw();
  updateHud();
  if (world.result && world.endDelay <= 0 && !resultShown) { resultShown = true; show(world.result.won ? 'victory' : 'gameover'); }
}
function draw(): void {
  const w = world!, k = canvas.width / viewW, offY = (canvas.height - VIEW_H * k) / 2;
  const target = w.p.x - viewW * 0.38 + w.p.face * 40;
  camX += (target - camX) * 0.12;
  const a = w.boss && !w.boss.dead ? w.L.arena! : null;
  if (a) camX = Math.max(a.x - 40, Math.min(a.x + a.w + 40 - viewW, camX));
  camX = Math.max(-200, camX);
  if (w.run.mode === 'survival') camX = viewW > 1080 ? 500 - viewW / 2 : Math.max(-40, Math.min(1040 - viewW, camX));
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#080d1d'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(k, 0, 0, k, 0, offY);
  render(ctx, w, viewW, camX);
}

/* ---------- wiring ---------- */
document.addEventListener('click', (e) => {
  const el = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
  if (!el || (el as HTMLButtonElement).disabled) return;
  audio.unlock(); audio.play('click'); act(el.dataset['act']!);
});
document.addEventListener('input', (e) => {
  const el = e.target as HTMLInputElement, k = el.dataset['set'];
  if (!k) return;
  (save.settings as unknown as Record<string, number>)[k] = +el.value; applyScale(); persist();
});
$('pausebtn').addEventListener('click', () => { if (current === 'duel') show('duelpause'); else pause(); });
input.attach($('touch'));
addEventListener('keydown', (e) => { if (e.code === 'Escape' || e.code === 'KeyP') back(); });
addEventListener('resize', () => { resize(); if (world) draw(); });
addEventListener('contextmenu', (e) => e.preventDefault());
document.addEventListener('touchmove', (e) => { if (!(e.target as HTMLElement).closest('.body, input')) e.preventDefault(); }, { passive: false });
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (duel.status !== 'idle') { duel.leave(); duel.message = 'Match closed: the game went to the background'; show('lan'); } pause(); audio.suspend(); } else audio.resume(); });
// Android hardware back button when running inside Capacitor.
type CapApp = { addListener(n: string, f: () => void): void; exitApp(): void };
const capApp = (window as unknown as { Capacitor?: { Plugins?: { App?: CapApp } } }).Capacitor?.Plugins?.App;
capApp?.addListener('backButton', () => { if (!back()) capApp.exitApp(); });

applyScale(); resize(); show('splash'); requestAnimationFrame(frame);

/** Test hook used by tests/e2e.mjs. */
(window as unknown as { __olc: unknown }).__olc = { get world() { return world; }, get save() { return save; }, get screen() { return current; }, duel, audio, input, act };

/** App shell: DOM screens (from the Stitch designs), game loop and lifecycle. */
import { WORLDS, LEVEL_COUNT, worldOf, levelName, objectiveOf, OBJECTIVE_TEXT } from './data/worlds.js';
import { SKINS, SCARVES, WEAPONS, UPGRADES, MAX_RANK, upgradeCost, ABILITIES, ACHIEVEMENTS, DAILY_POOL, CHALLENGES } from './data/items.js';
import { save, persist, resetSave, totalStars } from './services/save.js';
import { audio } from './services/audio.js';
import { input } from './services/input.js';
import { World, Run } from './game/world.js';
import { render, images, drawHero, drawBoss, fx, VIEW_H } from './game/render.js';
import { Duel } from './duel.js';
import { ArenaGame, DIFFS, STYLES, ArenaResult } from './arena-local.js';
import type { Diff, Style } from './game/ai.js';
import { tr, isFa } from './i18n.js';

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

const ag = new ArenaGame();
let arenaResult: ArenaResult | null = null;
function quitArena(to = 'menu'): void { ag.stop(); arenaResult = null; input.clear(); audio.setTheme(0); show(to); }

/* ---------- screen templates ---------- */
const btn = (act: string, label: string, cls = '', disabled = false) => `<button class="btn ${cls}" data-act="${act}" ${disabled ? 'disabled' : ''}>${label}</button>`;
const coinPill = () => `<span class="pill coin">◉ ${save.coins.toLocaleString('en-US')}</span>`;
const header = (title: string, back = 'menu', extra = coinPill()) => `<header>${btn('go:' + back, '←', 'icon')}<h2>${tr(title)}</h2><div class="grow"></div>${extra}</header>`;
const page = (title: string, body: string, back = 'menu', extra?: string) => `<section class="page">${header(title, back, extra)}<div class="body">${body}</div></section>`;
const art = (name: string, body: string, cls = '') => `<section class="art ${cls}" style="background-image:url(img/${name}.webp)">${body}</section>`;
const shopTabs = (on: string) => `<nav class="tabs">${[['skins', 'SKINS'], ['weapons', 'WEAPONS'], ['upgrades', 'UPGRADES']].map(([id, n]) => btn('go:' + id, tr(n!), id === on ? 'primary' : '')).join('')}</nav>`;
const bar = (v: number) => `<div class="bar"><i style="width:${Math.min(100, v * 100)}%"></i></div>`;
const buyCard = (kind: string, id: string, name: string, desc: string, price: number, owned: boolean, equipped: boolean, preview: string) =>
  `<article class="card ${equipped ? 'on' : ''}">${preview}<h3>${tr(name)}</h3><p>${desc}</p>${equipped ? btn('noop', tr('✓ EQUIPPED'), 'ok', true)
    : owned ? btn(`equip:${kind}:${id}`, tr('EQUIP'), 'primary') : btn(`buy:${kind}:${id}`, `◉ ${price.toLocaleString('en-US')}`, 'gold', save.coins < price)}</article>`;
const heroCanvas = (skin: string) => `<canvas class="preview" width="110" height="90" data-skin="${skin}"></canvas>`;

function dailies() {
  const date = new Date().toLocaleDateString('en-CA');
  const seed = [...date].reduce((a, ch) => a + ch.charCodeAt(0), 0);
  const list = [0, 1, 2].map((i) => DAILY_POOL[(seed + i * 2) % DAILY_POOL.length]!);
  if (save.daily.date !== date) { save.daily = { date, base: Object.fromEntries(Object.entries(save.stats)), claimed: [] }; persist(); }
  return list.map((d) => ({ ...d, have: Math.min(d.goal, save.stats[d.stat] - (save.daily.base[d.stat] ?? 0)), claimed: save.daily.claimed.includes(d.id) }));
}
const claimable = () => dailies().filter((d) => d.have >= d.goal && !d.claimed).length;

const PRIVACY_EN = [
  'This game collects no personal information, has no accounts and shows no ads.',
  'Progress is stored only on this device and is erased by “Reset all progress”.',
  'Network and Wi-Fi access are used only to connect two phones in the LAN arena. Your local address and button presses are sent only to the other phone.',
  'Vibration is used only as hit feedback.',
];
const SCREENS: Record<string, () => string> = {
  splash: () => `<section class="splash" data-act="start"><small>${tr('ONE SHADOW · ONE SCARF · THIRTY-TWO TRIALS')}</small><h1>ONE LAST<br><em>CHANCE</em></h1>${btn('start', tr('TAP TO ENTER →'), 'gold big')}</section>`,
  loading: () => art('gameplay_hud', `<div class="bottom"><h2>${tr('LOADING…')}</h2><p>${tr('Tip: tap ▼ while running to slide under walls. Tap it standing still or mid-air to dodge.')}</p><div class="bar"><i id="load" style="width:0%"></i></div></div>`),
  menu: () => art('main_menu', `<div class="top">${btn('go:daily', `${tr('📅 DAILY')}${claimable() ? ` <b class="badge">${claimable()}</b>` : ''}`)}${btn('go:achievements', tr('🏆 TROPHIES'))}<div class="grow"></div>${coinPill()}${btn('go:settings', '⚙', 'icon')}</div>
    <div class="menu"><small>${tr('STAGE {0}', levelName(save.unlocked - 1))} · ${tr(WORLDS[worldOf(save.unlocked - 1)]!.name).toUpperCase()}</small><h1>ONE LAST<br><em>CHANCE</em></h1>
    ${btn(`intro:story:${save.unlocked - 1}`, tr('PLAY ▶'), 'gold big')}
    <div class="row">${btn('go:map', tr('STORY MAP'))}${btn('go:modes', tr('MODES'))}${btn('go:lan', tr('⚔ LAN ARENA'), 'primary')}</div>
    <div class="row">${btn('go:heroes', tr('HERO'))}${btn('go:custom', tr('CUSTOMIZE'))}${btn('go:skins', tr('SHOP'))}</div></div>`, 'menu-art'),
  lan: () => {
    const s = duel.status, ip = duel.address;
    const body = s === 'idle' ? `<div class="grid"><article class="card"><h3>${tr('Create room')}</h3><p>${tr('This phone hosts the match.')}</p>${btn('lan:host', tr('HOST'), 'gold big')}</article>
        <article class="card"><h3>${tr('Join room')}</h3><p>${tr('Find a friend\'s room.')}</p>${btn('lan:search', tr('SEARCH'), 'primary big')}</article></div>`
      : s === 'hosting' ? `<article class="card"><h3>${tr('Room is open')}</h3><p>${tr('On the other phone: LAN ARENA → SEARCH.')}</p>${ip ? `<p>${tr('If it does not appear, type this address there:')} <b class="mono" dir="ltr">${ip.replace(/[^\w.\-]/g, '')}</b></p>` : ''}${btn('lan:cancel', tr('CANCEL'))}</article>`
      : `<div class="settings">${duel.rooms.map((r) => btn('lan:join:' + r.replace(/[^\w.\-]/g, ''), tr('▶ JOIN {0}', `<bdi dir=ltr>${r.replace(/[^\w.\-]/g, '')}</bdi>`), 'gold big')).join('')}
        <div class="row"><input id="ip" inputmode="decimal" dir="ltr" placeholder="192.168.1.5" aria-label="${tr('Room address')}">${btn('lan:manual', tr('JOIN'), 'primary')}${btn('lan:cancel', tr('CANCEL'))}</div></div>`;
    return page('LAN ARENA', `<p>${tr('Two players on the same Wi-Fi or hotspot. No internet needed. Best of three rounds.')}</p><p><b>${reasonText(duel.message)}</b></p>${body}`);
  },
  duel: () => '',
  duelpause: () => `<section class="overlay"><div class="modal"><h2>${tr('LEAVE MATCH?')}</h2><p>${tr('The match keeps running.')}</p>${btn('lan:resume', tr('KEEP FIGHTING'), 'gold big')}${btn('lan:leave', tr('LEAVE'))}</div></section>`,
  duelend: () => `<section class="duelend">${btn('lan:rematch', tr('↻ REMATCH'), 'gold big')}${btn('lan:leave', tr('LEAVE'))}</section>`,
  map: () => art('story_mode_map', page('STORY MODE MAP', `<div class="grid">${WORLDS.map((w, i) => {
    const open = save.unlocked > i * 4, stars = [0, 1, 2, 3].reduce((a, k) => a + (save.stars[i * 4 + k] ?? 0), 0);
    return `<button class="card world" data-act="world:${i}" ${open ? '' : 'disabled'}><small>${tr('CHAPTER {0}', i + 1)}</small><h3>${tr(w.name)}</h3><p>${open ? tr(w.hint) : tr('🔒 Clear the previous chapter')}</p><span><bdi dir=ltr>★ ${stars}/12</bdi></span></button>`;
  }).join('')}</div>`, 'menu', `<span class="pill"><bdi dir=ltr>★ ${totalStars()} / 96</bdi></span>`)),
  levels: () => page('LEVEL SELECT', `<nav class="tabs">${WORLDS.map((_, i) => btn('world:' + i, String(i + 1), i === selectedWorld ? 'primary' : '', save.unlocked <= i * 4)).join('')}</nav>
    <h3>${tr(WORLDS[selectedWorld]!.name)}</h3><div class="grid four">${[0, 1, 2, 3].map((k) => {
    const n = selectedWorld * 4 + k, s = save.stars[n] ?? 0;
    return `<button class="card level ${k === 3 ? 'boss' : ''} ${n === save.unlocked - 1 ? 'on' : ''}" data-act="intro:story:${n}" ${n < save.unlocked ? '' : 'disabled'}><h2>${n < save.unlocked ? levelName(n) : '🔒'}</h2><p>${k === 3 ? '☠ ' + tr(WORLDS[selectedWorld]!.boss.name) : tr(OBJECTIVE_TEXT[objectiveOf(n)])}</p><span class="stars">${'★'.repeat(s)}${'☆'.repeat(3 - s)}</span>${save.secrets.includes(n) ? '<i>💎</i>' : ''}</button>`;
  }).join('')}</div>`, 'map', `<span class="pill"><bdi dir=ltr>★ ${totalStars()} / 96</bdi></span>`),
  modes: () => page('GAME MODES', `<div class="grid">
    <article class="card on"><h3>${tr('ARENA 1V1')}</h3><p>${tr('Fight the AI. Four difficulties, four styles.')}</p>${btn('go:arena', tr('FIGHT ⚔'), 'gold')}</article>
    <article class="card"><h3>${tr('LAN Arena')}</h3><p>${tr('Fight a friend on the same Wi-Fi.')}</p>${btn('go:lan', tr('PLAY'), 'gold')}</article>
    <article class="card"><h3>${tr('Story')}</h3><p>${tr('32 levels, 8 bosses.')}</p>${btn('go:map', tr('OPEN MAP'), 'primary')}</article>
    <article class="card"><h3>${tr('Endless')}</h3><p>${tr('Run as far as you can. Best: {0} m', save.stats.endlessBest)}</p>${btn('run:endless:0', tr('START'), 'gold')}</article>
    <article class="card"><h3>${tr('Survival')}</h3><p>${tr('Hold the arena. Best wave: {0}', save.stats.waveBest)}</p>${btn('run:survival:0', tr('START'), 'gold')}</article>
    <article class="card"><h3>${tr('Challenge')}</h3><p>${tr('{0}/{1} won', save.challengesWon.length, CHALLENGES.length)}</p>${btn('go:challenges', tr('VIEW'), 'primary')}</article></div>`),
  arena: () => {
    const opts = (vals: readonly string[], cur: string, act: string) => vals.map((v) => btn(`${act}:${v}`, tr(v.toUpperCase()), v === cur ? 'primary' : '')).join('');
    return page('ARENA 1V1', `<h3>${tr('DIFFICULTY')}</h3><div class="row">${opts(DIFFS, ag.diff, 'arena:diff')}</div>
      <h3>${tr('OPPONENT STYLE')}</h3><div class="row">${opts(STYLES, ag.style, 'arena:style')}</div>
      <article class="card"><h3>${tr('HOW TO FIGHT')}</h3><p>${tr('Chain punch, kick and heavy into combos. Hold BLOCK — a perfectly timed block stuns the attacker. GRAB breaks a blocking foe. Fill the gold bar, then unleash your ULTIMATE: it can be blocked or dodged.')}</p></article>
      <p class="padhelp">⚔ ${tr('PUNCH')} · K ${tr('KICK')} · H ${tr('HEAVY')} » ${tr('DASH')} · B ${tr('BLOCK')} · G ${tr('GRAB')} · ✦ ${tr('SPECIAL')} · ★ ${tr('ULTIMATE')} · ▲ ${tr('JUMP')}</p>
      ${btn('arena:start', tr('FIGHT ⚔'), 'gold big')}`, 'modes');
  },
  arenapause: () => `<section class="overlay"><div class="modal"><h2>${tr('PAUSED')}</h2>${btn('arena:resume', tr('▶ RESUME'), 'gold big')}${btn('arena:quit', tr('⌂ MAIN MENU'))}</div></section>`,
  arenaend: () => {
    const r = arenaResult!;
    return `<section class="result"><small>${tr('ARENA 1V1')} · ${tr(r.diff.toUpperCase())} · ${tr(ag.style.toUpperCase())}</small>
      <h1><em class="${r.won ? 'gold-text' : ''}">${tr(r.won ? 'VICTORY!' : 'DEFEAT')}</em></h1>
      <p>${tr('Rounds')} <b><bdi dir=ltr>${r.wins} – ${r.losses}</bdi></b></p>
      <p>${tr('Best combo')} <b><bdi dir=ltr>×${r.bestCombo}</bdi></b></p>
      <p>${tr('Coins collected')} <b>+${r.coins}</b></p>
      <div class="row">${btn('arena:rematch', tr('↻ REMATCH'), 'gold big')}${btn('go:arena', tr('CHANGE RIVAL'))}${btn('arena:quit', tr('⌂ HOME'))}</div></section>`;
  },
  challenges: () => page('CHALLENGE MODE', `<div class="grid">${CHALLENGES.map((c) => `<article class="card"><h3>${tr(c.name)}</h3><p>${tr(c.desc)}. ${tr('First win: ◉ {0}', c.reward)}</p>${btn(`run:challenge:${c.level}:${c.id}`, save.challengesWon.includes(c.id) ? tr('✓ REPLAY') : tr('START'), 'gold')}</article>`).join('')}</div>`, 'modes'),
  heroes: () => page('CHARACTER SELECT', `<div class="grid">${SKINS.map((s) => {
    const owned = save.skins.includes(s.id);
    return `<article class="card ${save.skin === s.id ? 'on' : ''}">${heroCanvas(s.id)}<h3>${tr(s.name)}</h3><p>${tr(s.perk)}</p>${save.skin === s.id ? btn('noop', tr('✓ SELECTED'), 'ok', true) : owned ? btn('equip:skin:' + s.id, tr('SELECT'), 'primary') : btn('go:skins', tr('🔒 IN SHOP'))}</article>`;
  }).join('')}</div>`),
  custom: () => page('CHARACTER LOADOUT', `<div class="loadout"><div class="stage">${heroCanvas(save.skin)}</div><div>
    <h3>${tr('Scarf dye')}</h3><div class="row">${Object.entries(SCARVES).map(([id, col]) => `<button class="swatch ${save.scarf === id ? 'on' : ''}" style="background:${col}" data-act="equip:scarf:${id}" aria-label="${id}"></button>`).join('')}</div>
    <h3>${tr('Weapon')}</h3><div class="row">${WEAPONS.filter((w) => save.weapons.includes(w.id)).map((w) => btn('equip:weapon:' + w.id, tr(w.name), save.weapon === w.id ? 'primary' : '')).join('')}</div>
    <h3>${tr('Special ability')}</h3><div class="row">${ABILITIES.filter((a) => save.abilities.includes(a.id)).map((a) => btn('equip:ability:' + a.id, tr(a.name), save.ability === a.id ? 'primary' : '')).join('')}</div>
    ${btn('go:skins', tr('🛍 OPEN SHOP'), 'gold')}</div></div>`),
  skins: () => page('SHOP', `${shopTabs('skins')}<div class="grid">${SKINS.map((s) => buyCard('skin', s.id, s.name, tr(s.perk), s.price, save.skins.includes(s.id), save.skin === s.id, heroCanvas(s.id))).join('')}</div>`),
  weapons: () => page('ARMORY', `${shopTabs('weapons')}<div class="grid">${WEAPONS.map((w) => buyCard('weapon', w.id, w.name, `${tr('Damage {0}', w.dmg)} · ${w.ranged ? tr('Ranged') : tr('Reach {0}', w.range)} · ${tr('{0}s', w.cool)}`, w.price, save.weapons.includes(w.id), save.weapon === w.id, `<div class="blade" style="background:${w.color}"></div>`)).join('')}</div>`),
  upgrades: () => page('UPGRADES', `${shopTabs('upgrades')}<div class="grid">${UPGRADES.map((u) => {
    const r = save.upgrades[u.id], cost = upgradeCost(u.base, r);
    return `<article class="card"><h3>${tr(u.name)}</h3><p>${tr(u.desc)}</p>${bar(r / MAX_RANK)}<small>${tr('LVL {0}', `<bdi dir=ltr>${r}/${MAX_RANK}</bdi>`)}</small>${r >= MAX_RANK ? btn('noop', tr('MAXED'), 'ok', true) : btn('upgrade:' + u.id, tr('UPGRADE ◉ {0}', cost), 'gold', save.coins < cost)}</article>`;
  }).join('')}${ABILITIES.map((a) => buyCard('ability', a.id, a.name, tr(a.desc), a.price, save.abilities.includes(a.id), save.ability === a.id, `<small>${tr('SPECIAL')}</small>`)).join('')}</div>`),
  achievements: () => page('ACHIEVEMENTS', `<div class="grid">${ACHIEVEMENTS.map((a) => {
    const v = save.stats[a.stat], done = v >= a.goal, got = save.claimed.includes(a.id);
    return `<article class="card ${done && !got ? 'on' : ''}"><h3>${tr(a.name)}</h3><p>${tr(a.desc)}</p>${bar(v / a.goal)}<small><bdi dir=ltr>${Math.min(v, a.goal)} / ${a.goal}</bdi></small>${got ? btn('noop', tr('✓ CLAIMED'), 'ok', true) : btn('claim:' + a.id, tr('CLAIM +{0}', a.reward), 'gold', !done)}</article>`;
  }).join('')}</div>`),
  daily: () => page('DAILY CHALLENGES', `<p>${tr('New missions at midnight.')}</p><div class="grid">${dailies().map((d) => `<article class="card"><h3>${tr(d.name)}</h3>${bar(d.have / d.goal)}<small><bdi dir=ltr>${d.have} / ${d.goal}</bdi></small>${d.claimed ? btn('noop', tr('✓ CLAIMED'), 'ok', true) : btn('daily:' + d.id, tr('CLAIM +{0}', d.reward), 'gold', d.have < d.goal)}</article>`).join('')}</div>`),
  settings: () => {
    const s = save.settings;
    const slider = (k: string, n: string, v: number, min = 0, max = 1) => `<label>${tr(n)}<input type="range" dir="ltr" min="${min}" max="${max}" step="0.05" value="${v}" data-set="${k}"></label>`;
    const toggle = (k: 'shake' | 'vibrate' | 'dmg' | 'fxq', n: string) => `<label>${tr(n)}${btn('toggle:' + k, s[k] ? tr('ON') : tr('OFF'), s[k] ? 'primary' : '')}</label>`;
    return page('SETTINGS', `<div class="settings">${slider('master', 'Master volume', s.master)}${slider('music', 'Music', s.music)}${slider('sfx', 'Effects', s.sfx)}${slider('buttonScale', 'Touch button size', s.buttonScale, 0.8, 1.3)}${toggle('shake', 'Screen shake')}${toggle('vibrate', 'Vibration')}${toggle('dmg', 'Damage numbers')}${toggle('fxq', 'Full effects')}
      <label>${tr('Language')}<span class="row">${btn('lang:fa', 'فارسی', isFa() ? 'primary' : '')}${btn('lang:en', 'English', isFa() ? '' : 'primary')}</span></label><p>${tr('Keyboard: A/D or arrows move · Space jump · S slide/dash · J punch · K kick · L heavy · B block · G grab · C special · U ultimate · E use · Esc pause')}</p>${btn('go:privacy', tr('PRIVACY'))}${btn('reset', tr('RESET ALL PROGRESS'), 'danger')}</div>`, settingsFrom);
  },
  privacy: () => page('PRIVACY', `<div class="settings">${[1, 2, 3, 4].map((i) => `<p>${tr('privacy.' + i) === 'privacy.' + i ? PRIVACY_EN[i - 1] : tr('privacy.' + i)}</p>`).join('')}</div>`, 'settings'),
  language: () => `<section class="splash lang"><h1>ONE LAST<br><em>CHANCE</em></h1><p dir="rtl">زبان بازی را انتخاب کن</p><p>Choose your language</p><div class="row">${btn('lang:fa', 'فارسی', 'gold big')}${btn('lang:en', 'English', 'primary big')}</div></section>`,
  bossintro: () => {
    const b = WORLDS[worldOf(world!.run.level)]!.boss;
    return art(world!.run.level === 31 ? 'boss_introduction' : 'game_over_screen', `<div class="intro"><small class="warn">${tr('⚠ WARNING · STAGE {0} BOSS', levelName(world!.run.level))}</small><h1><em>${tr(b.name)}</em></h1><p>${tr(b.title)}</p><p>${tr('MAX HP {0} · 2 PHASES', b.hp)}</p><canvas id="bossview" width="260" height="190"></canvas><div class="row">${btn('quit', tr('RETREAT'))}${btn('fight', tr('FIGHT ⚔'), 'gold big')}</div></div>`);
  },
  pause: () => `<section class="overlay"><div class="modal"><small>${runTitle()}</small><h2>${tr('PAUSED')}</h2><p>${objectiveLine()}</p>${btn('resume', tr('▶ RESUME'), 'gold big')}${btn('restart', tr('↻ RESTART'))}<div class="row">${btn('mute:music', `${tr('MUSIC: {0}', save.settings.music ? tr('ON') : tr('OFF'))}`)}${btn('mute:sfx', `${tr('SFX: {0}', save.settings.sfx ? tr('ON') : tr('OFF'))}`)}</div>${btn('go:settings', tr('⚙ SETTINGS'))}${btn('quit', tr('⌂ MAIN MENU'))}</div></section>`,
  victory: () => {
    const r = world!.result!, n = world!.run.level, story = world!.run.mode === 'story';
    return art('victory_screen', `<div class="result"><small>${tr('{0} CLEARED', runTitle())}</small><h1><em class="gold-text">${tr('VICTORY!')}</em></h1>${story ? `<div class="bigstars">${'★'.repeat(r.stars)}<span>${'★'.repeat(3 - r.stars)}</span></div>` : ''}
      <p>${tr('Clear time')} <b>${fmt(r.time)}</b></p><p>${tr('Coins collected')} <b>+${r.coins}</b></p><p>${tr('Bonus')} <b>+${r.bonus}</b></p>
      ${story && n === LEVEL_COUNT - 1 ? `<p><b>${tr('ZERO PRIME has fallen. Campaign complete!')}</b></p>` : ''}
      ${story && n < LEVEL_COUNT - 1 ? btn('intro:story:' + (n + 1), tr('NEXT STAGE →'), 'gold big') : ''}<div class="row">${btn('restart', tr('↻ REPLAY'))}${btn('quit', tr('⌂ HOME'))}</div></div>`, 'right');
  },
  gameover: () => {
    const r = world!.result!, m = world!.run.mode;
    return art('game_over_screen', `<div class="result"><small>${runTitle()}${m === 'story' || m === 'challenge' ? ` · ${tr('{0}% REACHED', r.progress)}` : ''}</small><h1><em>${tr('GAME OVER')}</em></h1><p>${reasonText(r.reason)}</p>
      ${m === 'endless' ? `<p>${tr('Distance')} <b>${tr('{0} m', r.score)}</b> · ${tr('Best')} <b>${tr('{0} m', save.stats.endlessBest)}</b></p>` : ''}${m === 'survival' ? `<p>${tr('Wave')} <b>${r.score}</b> · ${tr('Best')} <b>${save.stats.waveBest}</b></p>` : ''}
      <p>${tr('Coins salvaged')} <b>+${r.coins}</b></p>${btn('restart', tr('↻ RETRY'), 'gold big')}<div class="row">${btn('go:upgrades', tr('UPGRADE'))}${btn('quit', tr('⌂ HOME'))}</div></div>`, 'right');
  },
};

/** Result and lobby messages are stored in English; some carry a name. */
function reasonText(s: string): string {
  const boss = /^(.*) defeated$/.exec(s);
  return boss ? tr('{0} defeated', tr(boss[1]!)) : tr(s);
}
const fmt = (t: number) => `${String(Math.floor(t / 60)).padStart(2, '0')}:${(t % 60).toFixed(2).padStart(5, '0')}`;
const runTitle = () => { const r = world!.run; return r.mode === 'story' ? tr('STAGE {0}', levelName(r.level)) : r.mode === 'challenge' ? tr(world!.challenge!.name).toUpperCase() : tr(r.mode.toUpperCase()); };
function objectiveLine(): string {
  const w = world!;
  if (w.run.mode === 'endless') return tr('{0} m', w.score);
  if (w.run.mode === 'survival') return tr('Wave {0} · {1} left', w.wave, w.enemies.length);
  if (w.challenge) return `${tr(w.challenge.desc)} · ${tr('{0}s', Math.max(0, w.challenge.time - w.time).toFixed(0))}${w.challenge.rule === 'coins' ? ` · <bdi dir=ltr>${w.coins}/30</bdi>` : ''}`;
  const o = w.L.objective;
  return tr(OBJECTIVE_TEXT[o]) + (o === 'shards' ? ` <bdi dir=ltr>(${w.shards}/3)</bdi>` : o === 'hunt' ? ` (${tr('{0} left', w.enemies.filter((e) => e.marked).length)})` : '');
}

/* ---------- navigation ---------- */
function show(name: string): void {
  if (name === 'settings') settingsFrom = current === 'pause' ? 'pause' : current === 'settings' ? settingsFrom : 'menu';
  const keep = name === current ? screenEl.querySelector('.body')?.scrollTop ?? 0 : 0;
  current = name;
  document.documentElement.lang = isFa() ? 'fa' : 'en';
  document.documentElement.classList.toggle('fa', isFa());
  screenEl.dir = isFa() ? 'rtl' : 'ltr';
  screenEl.innerHTML = name ? SCREENS[name]!() : '';
  screenEl.hidden = !name || name === 'duel';
  const dueling = duel.status === 'playing' || ag.playing;
  hud.hidden = !(dueling ? name === 'duel' || name === '' || name === 'arenapause' : world && (name === '' || name === 'pause'));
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
  if (ag.playing) { if (current === '') show('arenapause'); else if (current === 'arenapause') show(''); else if (current === 'arenaend') quitArena(); return true; }
  if (current === '') pause(); else if (current === 'pause') resume(); else if (current === 'settings' && settingsFrom === 'pause') show('pause');
  else if (current === 'duel') show('duelpause'); else if (current === 'duelpause') show('duel'); else if (current === 'duelend' || current === 'lan') { duel.leave(); duel.message = ''; show('menu'); }
  else if (current === 'privacy') show('settings');
  else if (['victory', 'gameover', 'bossintro'].includes(current)) quit(); else if (current === 'menu' || current === 'splash' || current === 'language') return false;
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
    case 'lang':
      save.settings.lang = x; persist();
      $('usebtn').textContent = tr('USE');
      show(current === 'language' ? 'splash' : current); return;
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
    case 'arena':
      if (x === 'start' || x === 'rematch') { audio.unlock(); arenaResult = null; ag.start(ag.diff, ag.style); show(''); }
      else if (x === 'diff') { ag.diff = y as Diff; persist(); show('arena'); }
      else if (x === 'style') { ag.style = y as Style; persist(); show('arena'); }
      else if (x === 'resume') { input.clear(); show(''); }
      else if (x === 'quit') quitArena();
      else show('arena');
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
    case 'toggle': save.settings[x as 'shake' | 'vibrate' | 'dmg' | 'fxq'] = !save.settings[x as 'shake' | 'vibrate' | 'dmg' | 'fxq']; break;
    case 'mute': save.settings[x as 'music' | 'sfx'] = save.settings[x as 'music' | 'sfx'] ? 0 : 0.7; break;
    case 'reset': { // two taps: native confirm() is blocked in some web views
      const el = screenEl.querySelector<HTMLElement>('[data-act="reset"]')!;
      if (!el.dataset['armed']) { el.dataset['armed'] = '1'; el.textContent = tr('TAP AGAIN TO ERASE EVERYTHING'); return; }
      const lang = save.settings.lang; resetSave(); save.settings.lang = lang; applyScale(); break;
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
  if (b) { set('bossname', `☠ ${tr(b.def.name)} · ${tr('PHASE {0}', b.phase)} · <bdi dir=ltr>${Math.ceil(b.hp)} / ${b.max}</bdi>`); $('bossfill').style.width = `${(b.hp / b.max) * 100}%`; }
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
  if (ag.playing) {
    if (!arenaResult && current !== 'arenapause') {
      const over = ag.update(dt);
      if (over) { arenaResult = ag.finish(); input.clear(); show('arenaend'); }
    }
    ag.draw(ctx);
    const me = ag.state.f[0]!;
    $('duelspecial').classList.toggle('ready', me.energy >= 1);
    $('ultbtn').classList.toggle('ready', me.ult >= 1);
    return;
  }
  if (duel.status === 'playing') {
    const over = duel.update(dt);
    if (duel.status !== 'playing') return;
    duel.draw(ctx);
    const me = duel.state.f[duel.me]!;
    $('duelspecial').classList.toggle('ready', me.energy >= 1);
    $('ultbtn').classList.toggle('ready', me.ult >= 1);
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
$('pausebtn').addEventListener('click', () => { if (current === 'duel') show('duelpause'); else if (ag.playing && current === '' && !arenaResult) show('arenapause'); else pause(); });
input.attach($('touch'));
addEventListener('keydown', (e) => { if (e.code === 'Escape' || e.code === 'KeyP') back(); });
addEventListener('resize', () => { resize(); if (world) draw(); });
addEventListener('contextmenu', (e) => e.preventDefault());
document.addEventListener('touchmove', (e) => { if (!(e.target as HTMLElement).closest('.body, input')) e.preventDefault(); }, { passive: false });
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (duel.status !== 'idle') { duel.leave(); duel.message = 'Match closed: the game went to the background'; show('lan'); } if (ag.playing && !arenaResult && current === '') show('arenapause'); pause(); audio.suspend(); } else audio.resume(); });
// Android hardware back button when running inside Capacitor.
type CapApp = { addListener(n: string, f: () => void): void; exitApp(): void };
const capApp = (window as unknown as { Capacitor?: { Plugins?: { App?: CapApp } } }).Capacitor?.Plugins?.App;
capApp?.addListener('backButton', () => { if (!back()) capApp.exitApp(); });

applyScale(); resize(); $('usebtn').textContent = tr('USE'); show(save.settings.lang ? 'splash' : 'language'); requestAnimationFrame(frame);

/** Test hook used by tests/e2e.mjs. */
(window as unknown as { __olc: unknown }).__olc = { get world() { return world; }, get save() { return save; }, get screen() { return current; }, duel, arena: ag, audio, input, act };

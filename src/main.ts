/** App shell: DOM screens (from the Stitch designs), game loop and lifecycle. */
import { WORLDS, LEVEL_COUNT, worldOf, levelName, objectiveOf, OBJECTIVE_TEXT } from './data/worlds.js';
import { SKINS, SCARVES, WEAPONS, UPGRADES, MAX_RANK, upgradeCost, ABILITIES, ACHIEVEMENTS, DAILY_POOL, CHALLENGES, SKILL_TREE } from './data/items.js';
import { save, persist, resetSave, totalStars, addStat, awardXP, xpForLevel, levelForXP } from './services/save.js';
import { audio } from './services/audio.js';
import { input } from './services/input.js';
import { World, Run } from './game/world.js';
import { render, images, drawHero, drawBoss, fx, VIEW_H } from './game/render.js';
import { Duel } from './duel.js';
import { ArenaGame, DIFFS, STYLES, ArenaResult } from './arena-local.js';
import type { Diff, Style } from './game/ai.js';
import { FIGHTERS } from './data/fighters.js';
import { ARSENAL } from './data/arsenal.js';
import { ARENAS } from './data/arenas.js';
import { TRIALS } from './data/trials.js';
import { CharId } from './game/sprites.js';
import { tr, isFa } from './i18n.js';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>('game'), ctx = canvas.getContext('2d')!;
const screenEl = $('screen'), hud = $('hud');
let world: World | null = null, paused = false, current = 'splash', camX = 0, viewW = 800, last = 0, acc = 0, resultShown = false, selectedWorld = 0, settingsFrom = 'menu';
let kitTab: 'fighters' | 'weapons' | 'arenas' = 'fighters';
let tour: { stage: number } | null = null;
let wheelAngle = 0, wheelSpinning = false, wheelResult: { label: string; detail: string } | null = null;

const todayKey = () => new Date().toLocaleDateString('en-CA');

const duel = new Duel(() => duelChanged());
let duelOver = false;
function duelChanged(): void {
  // Live state packets arrive ~30/s: only transition screens, never wipe overlays.
  // NOTE: duelOver (end-of-match latch) is owned by the frame loop, not reset here.
  if (duel.status === 'playing') {
    if (current !== 'duel' && current !== 'duelpause' && current !== 'duelend') show('duel');
    return;
  }
  if (duel.status === 'lobby' || duel.status === 'loading') { show('lobby'); return; }
  if (current === 'duel' || current === 'duelpause' || current === 'duelend' || current === 'lobby') show('lan');
  // Room browser: re-render as discovered rooms arrive.
  if (current === 'lan' && duel.status !== 'idle') show('lan');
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
const currentLevel = () => levelForXP(save.xp);
const xpFraction = () => {
  const level = currentLevel(), start = xpForLevel(level), next = xpForLevel(level + 1);
  return Math.max(0, Math.min(1, (save.xp - start) / (next - start)));
};

/* ---------- Lucky Wheel (crypto-fair, offline economy) ---------- */
interface WheelSeg { label: string; color: string; weight: number; grant(): string; }
const dupCoins = (price: number): string => { save.coins += price; return tr('DUPLICATE → coins back') + ` ◉${price}`; };
const WHEEL_SEGS: WheelSeg[] = [
  { label: '◉100', color: '#f8be00', weight: 20, grant: () => { save.coins += 100; return '◉100'; } },
  { label: '◉250', color: '#e8a300', weight: 14, grant: () => { save.coins += 250; return '◉250'; } },
  { label: '◉500', color: '#d68f00', weight: 8, grant: () => { save.coins += 500; return '◉500'; } },
  { label: '✦ TOKEN', color: '#8d4fff', weight: 10, grant: () => { save.spins = Math.min(5, save.spins + 1); addStat('spins'); return tr('{0} spin tokens', save.spins); } },
  { label: '❀ SCARF', color: '#de3730', weight: 8, grant: () => '' },
  { label: '⚔ WEAPON', color: '#49D7F4', weight: 10, grant: () => '' },
  { label: '◑ ARENA', color: '#16A34A', weight: 8, grant: () => '' },
  { label: '◆ KIT', color: '#FFBA38', weight: 6, grant: () => '' },
  { label: '★ JACKPOT', color: '#ff5a50', weight: 2, grant: () => { save.coins += 1500; return '◉1500'; } },
];
// Grants with duplicate handling: owned rewards convert into coins.
WHEEL_SEGS[4]!.grant = () => { if (save.scarf !== 'violet') { save.scarf = 'violet'; return tr('Scarf dye') + ': violet'; } return dupCoins(300); };
WHEEL_SEGS[5]!.grant = () => {
  const locked = ARSENAL.filter((w) => w.price > 0 && !save.arenaWeapons.includes(w.id));
  if (!locked.length) return dupCoins(500);
  const w = locked[Math.floor(Math.random() * locked.length)]!;
  save.arenaWeapons.push(w.id); save.arenaWeapon = w.id; return w.name;
};
WHEEL_SEGS[6]!.grant = () => {
  const locked = ARENAS.filter((a) => a.price > 0 && !save.arenas.includes(a.id));
  if (!locked.length) return dupCoins(400);
  const a = locked[Math.floor(Math.random() * locked.length)]!;
  save.arenas.push(a.id); save.arena = a.id; return a.name;
};
WHEEL_SEGS[7]!.grant = () => {
  const locked = FIGHTERS.filter((f) => f.price > 0 && !save.kits.includes(f.id));
  if (!locked.length) return dupCoins(600);
  const f = locked[Math.floor(Math.random() * locked.length)]!;
  save.kits.push(f.id); save.kit = f.id; return f.name;
};
const SEG_ARC = (Math.PI * 2) / WHEEL_SEGS.length;
function pickSegment(): number {
  const total = WHEEL_SEGS.reduce((a, s) => a + s.weight, 0);
  const bytes = new Uint32Array(1); crypto.getRandomValues(bytes); // fair, offline
  let v = (bytes[0]! / 4294967296) * total;
  for (let i = 0; i < WHEEL_SEGS.length; i++) { v -= WHEEL_SEGS[i]!.weight; if (v < 0) return i; }
  return WHEEL_SEGS.length - 1;
}
function paintWheel(): void {
  const cv = document.getElementById('wheelcv') as HTMLCanvasElement | null;
  if (!cv) return;
  const c = cv.getContext('2d')!, cx = cv.width / 2, cy = cv.height / 2, R = cv.width / 2 - 12;
  c.clearRect(0, 0, cv.width, cv.height);
  c.save(); c.translate(cx, cy); c.rotate(wheelAngle);
  WHEEL_SEGS.forEach((s, i) => {
    c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, R, i * SEG_ARC, (i + 1) * SEG_ARC); c.closePath();
    c.fillStyle = s.color; c.globalAlpha = 0.92; c.fill();
    c.globalAlpha = 1; c.strokeStyle = '#080d1d'; c.lineWidth = 3; c.stroke();
    c.save(); c.rotate(i * SEG_ARC + SEG_ARC / 2); c.translate(R * 0.62, 0); c.rotate(Math.PI / 2);
    c.fillStyle = '#0b0e14'; c.font = `900 ${Math.round(R * 0.14)}px "Exo 2",system-ui,sans-serif`; c.textAlign = 'center';
    c.fillText(s.label, 0, 4); c.restore();
  });
  c.restore();
  c.fillStyle = '#080d1d'; c.beginPath(); c.arc(cx, cy, R * 0.16, 0, 7); c.fill();
  c.fillStyle = '#f8be00'; c.beginPath(); c.moveTo(cx - 12, 6); c.lineTo(cx + 12, 6); c.lineTo(cx, 30); c.closePath(); c.fill();
}
function grantSpin(i: number): void {
  const seg = WHEEL_SEGS[i]!;
  const detail = seg.grant();
  const dup = detail.includes(tr('DUPLICATE → coins back'));
  save.wheelLog.unshift({ what: dup ? `${seg.label} · ${detail}` : detail, date: todayKey() });
  if (save.wheelLog.length > 20) save.wheelLog.length = 20;
  wheelResult = { label: seg.label, detail };
  persist();
}
function spinWheel(): void {
  if (wheelSpinning) return;
  const free = save.spinDate !== todayKey();
  if (!free && save.spins <= 0) { wheelResult = { label: '✕', detail: tr('Come back tomorrow for a free spin') }; persist(); show('wheel'); return; }
  if (free) save.spinDate = todayKey(); else save.spins--;
  const win = pickSegment();
  wheelSpinning = true; wheelResult = null;
  const target = Math.PI * 2 * 5 + (WHEEL_SEGS.length - win - 0.5) * SEG_ARC + (Math.random() - 0.5) * SEG_ARC * 0.6;
  const from = wheelAngle, t0 = performance.now(), dur = 2800;
  const tick = (t: number): void => {
    const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3);
    wheelAngle = from + (target - from) * e;
    paintWheel();
    if (k < 1) requestAnimationFrame(tick);
    else { wheelSpinning = false; grantSpin(win); audio.play('win'); show('wheel'); }
  };
  audio.play('special');
  requestAnimationFrame(tick);
}

const PRIVACY_EN = [
  'This game collects no personal information, has no accounts and shows no ads.',
  'Progress is stored only on this device and is erased by “Reset all progress”.',
  'Network and Wi-Fi access are used only to connect two phones in the LAN arena. Your local address and button presses are sent only to the other phone.',
  'Vibration is used only as hit feedback.',
];
/* ---------- Mystery archive + tournament bracket ---------- */
const ARCHIVE: { title: string; text: string }[] = [
  { title: 'EVAC ORDER 7', text: '“The town knew first. The sirens sang at 04:04 and nobody asked why.” — Peace Town civil defense' },
  { title: 'MAINTENANCE LOG', text: '“Unit FORGE-9 reports a second shadow in the assembly bay. Requesting [REDACTED].” — Robot Factory, shift 44' },
  { title: 'FIELD NOTE', text: '“The roots hum at night. THORNMOTHER is not a name. It is a job title.” — Dark Forest survey' },
  { title: 'CARAVAN LEDGER', text: '“We buried the sun. The pharaoh counts the days. He is at 4,431.” — Lost Desert trade route' },
  { title: 'SOS RECOVERY', text: '“The drowned streets answer back. Do not reply to the abyss. It is learning grammar.” — Underwater City' },
  { title: 'GLITCH REPORT', text: '“NEON WRAITH was a person once. The towers kept the pattern. The pattern kept the grudge.” — Neon City' },
  { title: 'FINAL TRANSMISSION', text: '“The mountain is not waking. It is counting. We heard seven.” — Ice Mountain survey team' },
  { title: 'ZERO PRIME DOSSIER', text: '“Subject ZERO was given one last chance under the crimson eclipse. The tower was built around the moment it failed.”' },
];
const TOUR_STAGES: { name: string; diff: Diff; style: Style }[] = [
  { name: 'SEMIFINAL', diff: 'easy', style: 'rusher' },
  { name: 'SEMIFINAL', diff: 'hard', style: 'tank' },
  { name: 'FINAL', diff: 'expert', style: 'assassin' },
];

const SCREENS: Record<string, () => string> = {
  splash: () => `<section class="splash" data-act="start"><small>${tr('ONE SHADOW · ONE SCARF · THIRTY-TWO TRIALS')}</small><h1>ONE LAST<br><em>CHANCE</em></h1>${btn('start', tr('TAP TO ENTER →'), 'gold big')}</section>`,
  loading: () => art('gameplay_hud', `<div class="bottom"><h2>${tr('LOADING…')}</h2><p>${tr('Tip: tap ▼ while running to slide under walls. Tap it standing still or mid-air to dodge.')}</p><div class="bar"><i id="load" style="width:0%"></i></div></div>`),
  menu: () => art('main_menu', `<div class="top">${btn('go:daily', `${tr('📅 DAILY')}${claimable() ? ` <b class="badge">${claimable()}</b>` : ''}`)}${btn('go:achievements', tr('🏆 TROPHIES'))}${btn('go:profile', `${tr('PROFILE')} · ${tr('LVL {0}', currentLevel())}`, 'primary')}<div class="grow"></div>${coinPill()}${btn('go:settings', '⚙', 'icon')}</div>
    <div class="menu"><small>${tr('STAGE {0}', levelName(save.unlocked - 1))} · ${tr(WORLDS[worldOf(save.unlocked - 1)]!.name).toUpperCase()}</small><h1>ONE LAST<br><em>CHANCE</em></h1>
    ${btn(`intro:story:${save.unlocked - 1}`, tr('PLAY ▶'), 'gold big')}
    <div class="row">${btn('go:map', tr('STORY MAP'))}${btn('go:modes', tr('MODES'))}${btn('go:lan', tr('⚔ LAN ARENA'), 'primary')}</div>
    <div class="row">${btn('go:heroes', tr('HERO'))}${btn('go:kitshop', tr('FIGHTERS'))}${btn('go:wheel', `${tr('LUCKY WHEEL')}${save.spins > 0 || save.spinDate !== todayKey() ? ' <b class="badge">✦</b>' : ''}`, 'gold')}</div>
    <div class="row">${btn('go:custom', tr('CUSTOMIZE'))}${btn('go:skins', tr('SHOP'))}${btn('go:archive', tr('MYSTERY ARCHIVE'))}</div></div>`, 'menu-art'),
  lan: () => {
    const s = duel.status, ip = duel.address;
    const body = s === 'idle' ? `<div class="grid"><article class="card"><h3>${tr('Create room')}</h3><p>${tr('This phone hosts the match.')}</p>${btn('lan:host', tr('HOST'), 'gold big')}</article>
        <article class="card"><h3>${tr('Join room')}</h3><p>${tr('Find a friend\'s room.')}</p>${btn('lan:search', tr('SEARCH'), 'primary big')}</article></div>`
      : s === 'hosting' ? `<article class="card"><h3>${tr('Room is open')}</h3><p>${tr('On the other phone: LAN ARENA → SEARCH.')}</p>${ip ? `<p>${tr('If it does not appear, type this address there:')} <b class="mono" dir="ltr">${ip.replace(/[^\w.\-]/g, '')}</b></p>` : ''}${btn('lan:cancel', tr('CANCEL'))}</article>`
      : s === 'searching' || s === 'joining' ? `<div class="settings">
        ${duel.rooms.length ? duel.rooms.map((r) => btn('lan:join:' + r.ip.replace(/[^\w.\-]/g, ''), tr('▶ JOIN {0}', `<bdi dir=ltr>${(r.name || r.ip).replace(/[^\w.\-]/g, '')}</bdi>`), 'gold big')).join('') : `<p>${tr('Looking for rooms on this Wi-Fi…')}</p>`}
        <div class="row"><input id="ip" inputmode="decimal" dir="ltr" placeholder="192.168.1.5" aria-label="${tr('Room address')}">${btn('lan:manual', tr('JOIN'), 'primary')}${btn('lan:cancel', tr('CANCEL'))}</div></div>`
      : `<div class="settings"><p>${tr('Loading fighters…')}</p>${btn('lan:cancel', tr('CANCEL'))}</div>`;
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
    <article class="card"><h3>${tr('TOURNAMENT')}</h3><p>${tr('Four rising rivals. One crown.')}</p>${btn('tour:start', tr('ENTER'), 'gold')}</article>
    <article class="card"><h3>${tr('BOSS RUSH')}</h3><p>${tr('Start from boss 1 — every kill heals')}</p>${btn('run:bossrush:0', tr('START'), 'gold')}</article>
    <article class="card"><h3>${tr('Endless')}</h3><p>${tr('Run as far as you can. Best: {0} m', save.stats.endlessBest)}</p>${btn('run:endless:0', tr('START'), 'gold')}</article>
    <article class="card"><h3>${tr('Survival')}</h3><p>${tr('Hold the arena. Best wave: {0}', save.stats.waveBest)}</p>${btn('run:survival:0', tr('START'), 'gold')}</article>
    <article class="card"><h3>${tr('ZOMBIE MODE')}</h3><p>${tr('Endless undead waves. Build your score and survive.')}</p>${btn('run:zombie:0', tr('START'), 'gold')}</article>
    <article class="card"><h3>${tr('CLASSIC BATTLE')}</h3><p>${tr('A clean best-of-three duel with the original fighters.')}</p>${btn('classic:start', tr('FIGHT ⚔'), 'gold')}</article>
    <article class="card"><h3>${tr('TRAINING MODE')}</h3><p>${tr('Practice every move against a harmless, resetting dummy.')}</p>${btn('go:training', tr('TRAIN'), 'primary')}</article>
    <article class="card"><h3>${tr('Challenge')}</h3><p>${tr('{0}/{1} won', save.challengesWon.length, CHALLENGES.length)}</p>${btn('go:challenges', tr('VIEW'), 'primary')}</article></div>`),
  training: () => page('TRAINING MODE', `<article class="card on"><h3>${tr('A safe place to learn the full moveset')}</h3><p>${tr('The dummy never attacks and resets when knocked out. Practice punch, kick, heavy, grab, block, dash, jump, special and ultimate without a timer or score pressure.')}</p><p class="padhelp">${tr('Keyboard: J punch · K kick · L heavy · G grab · B block · S dash · C special · U ultimate · Space jump')}</p>${btn('training:start', tr('ENTER TRAINING'), 'gold big')}</article>`, 'modes'),
  profile: () => {
    const level = currentLevel(), next = xpForLevel(level + 1);
    return page('PLAYER PROFILE', `<div class="profile-hero card on"><small>${tr('PLAYER LEVEL')}</small><h1><em class="gold-text">${level}</em></h1><p class="mono">${tr('{0} / {1} XP', save.xp, next)}</p>${bar(xpFraction())}<p>${tr('Earn XP by finishing runs and winning arena matches. One skill point per level.')}</p><div class="row">${btn('go:skills', `${tr('SKILL TREE')} · ${tr('SKILL POINTS: {0}', save.skillPoints)}`, 'gold big')}${btn('go:achievements', tr('ACHIEVEMENTS'))}</div></div>
      <div class="grid"><article class="card"><h3>${tr('CAMPAIGN')}</h3><p>${tr('STAGE {0}', levelName(save.unlocked - 1))} · ${tr('{0} / 96 stars', totalStars())}</p></article>
      <article class="card"><h3>${tr('ARENA RECORD')}</h3><p>${tr('{0} wins · {1} losses', save.stats.arenaWins, save.stats.arenaLosses)}</p></article>
      <article class="card"><h3>${tr('COMBAT')}</h3><p>${tr('{0} enemies defeated · best combo ×{1}', save.stats.kills, save.stats.bestCombo)}</p></article>
      <article class="card"><h3>${tr('COLLECTION')}</h3><p>${tr('{0} / {1} skins unlocked', save.skins.length, SKINS.length)}</p></article></div>`, 'menu', coinPill());
  },
  skills: () => page('SKILL TREE', `<p>${tr('Skill points: {0}', save.skillPoints)}</p><div class="skill-tree">${SKILL_TREE.map((node) => {
    const owned = save.skills.includes(node.id), ready = node.requires.every((id) => save.skills.includes(id));
    return `<article class="card ${owned ? 'on' : ''}"><small>${tr(owned ? 'UNLOCKED' : ready ? 'AVAILABLE' : 'PREREQUISITE REQUIRED')}</small><h3>${tr(node.name)}</h3><p>${tr(node.desc)}</p>${node.requires.length ? `<small>${tr('Requires: {0}', node.requires.map((id) => tr(SKILL_TREE.find((n) => n.id === id)!.name)).join(', '))}</small>` : ''}${owned ? btn('noop', tr('✓ UNLOCKED'), 'ok', true) : btn('skill:' + node.id, `${tr('UNLOCK')} · ✦ ${node.cost}`, ready && save.skillPoints >= node.cost ? 'gold' : '', !ready || save.skillPoints < node.cost)}</article>`;
  }).join('')}</div>`, 'profile'),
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
    return `<section class="result"><small>${tr(ag.mode === 'classic' ? 'CLASSIC BATTLE' : 'ARENA 1V1')} · ${tr(r.diff.toUpperCase())} · ${tr(ag.style.toUpperCase())}</small>
      <h1><em class="${r.won ? 'gold-text' : ''}">${tr(r.won ? 'VICTORY!' : 'DEFEAT')}</em></h1>
      <p>${tr('Rounds')} <b><bdi dir=ltr>${r.wins} – ${r.losses}</bdi></b></p>
      <p>${tr('Best combo')} <b><bdi dir=ltr>×${r.bestCombo}</bdi></b></p>
      <p>${tr('Coins collected')} <b>+${r.coins}</b></p>
      <p>${tr('XP earned')} <b>+${r.xp}</b></p>${r.levels ? `<p class="gold-text">${tr('LEVEL UP! +{0} skill point(s)', r.levels)}</p>` : ''}
      <div class="row">${btn('arena:rematch', tr('↻ REMATCH'), 'gold big')}${btn('go:arena', tr('CHANGE RIVAL'))}${btn('arena:quit', tr('⌂ HOME'))}</div></section>`;
  },
  challenges: () => page('CHALLENGE MODE', `<div class="grid">${CHALLENGES.map((c) => `<article class="card"><h3>${tr(c.name)}</h3><p>${tr(c.desc)}. ${tr('First win: ◉ {0}', c.reward)}</p>${btn(`run:challenge:${c.level}:${c.id}`, save.challengesWon.includes(c.id) ? tr('✓ REPLAY') : tr('START'), 'gold')}</article>`).join('')}</div>`, 'modes'),
  heroes: () => page('CHARACTER SELECT', `<div class="grid">${SKINS.map((s) => {
    const owned = save.skins.includes(s.id);
    return `<article class="card ${save.skin === s.id ? 'on' : ''}">${heroCanvas(s.id)}<h3>${tr(s.name)}</h3><p>${tr(s.perk)}</p><span class="skin-motif" style="--accent:${s.accent ?? s.outline}">${tr('UNIQUE FIGHTER STYLE')}</span>${save.skin === s.id ? btn('noop', tr('✓ SELECTED'), 'ok', true) : owned ? btn('equip:skin:' + s.id, tr('SELECT'), 'primary') : btn('go:skins', tr('🔒 IN SHOP'))}</article>`;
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
    return page('SETTINGS', `<div class="settings">${slider('master', 'Master volume', s.master)}${slider('music', 'Music', s.music)}${slider('sfx', 'Effects', s.sfx)}${slider('buttonScale', 'Touch button size', s.buttonScale, 0.8, 1.3)}${slider('touchSensitivity', 'Joystick sensitivity', s.touchSensitivity, 0.6, 1.6)}<label>${tr('Control layout')}<span class="row">${btn('layout:classic', tr('CLASSIC'), s.touchLayout === 'classic' ? 'primary' : '')}${btn('layout:compact', tr('COMPACT'), s.touchLayout === 'compact' ? 'primary' : '')}</span></label>${toggle('shake', 'Screen shake')}${toggle('vibrate', 'Vibration')}${toggle('dmg', 'Damage numbers')}${toggle('fxq', 'Full effects')}
      <label>${tr('Language')}<span class="row">${btn('lang:fa', 'فارسی', isFa() ? 'primary' : '')}${btn('lang:en', 'English', isFa() ? '' : 'primary')}</span></label><p>${tr('Keyboard: A/D or arrows move · Space jump · S slide/dash · J punch · K kick · L heavy · B block · G grab · C special · U ultimate · E use · Esc pause')}</p>${btn('go:privacy', tr('PRIVACY'))}${btn('reset', tr('RESET ALL PROGRESS'), 'danger')}</div>`, settingsFrom);
  },
  privacy: () => page('PRIVACY', `<div class="settings">${[1, 2, 3, 4].map((i) => `<p>${tr('privacy.' + i) === 'privacy.' + i ? PRIVACY_EN[i - 1] : tr('privacy.' + i)}</p>`).join('')}</div>`, 'settings'),
  language: () => `<section class="splash lang"><h1>ONE LAST<br><em>CHANCE</em></h1><p dir="rtl">زبان بازی را انتخاب کن</p><p>Choose your language</p><div class="row">${btn('lang:fa', 'فارسی', 'gold big')}${btn('lang:en', 'English', 'primary big')}</div></section>`,
  wheel: () => {
    const free = save.spinDate !== todayKey();
    return page('LUCKY WHEEL', `<div class="wheelbox"><canvas id="wheelcv" width="300" height="300"></canvas>
      <div class="row">${btn('wheel:spin', wheelSpinning ? '…' : tr('SPIN!'), 'gold big', wheelSpinning)}</div>
      <p class="mono">${free ? `🎁 ${tr('Free daily spin')}` : tr('{0} spin tokens', save.spins)}</p>
      ${wheelResult ? `<div class="modal reward"><h3>${wheelResult.label}</h3><p>${wheelResult.detail}</p>${btn('noop', tr('OK'), 'gold')}</div>` : ''}</div>
      <h3>${tr('REWARD HISTORY')}</h3><div class="settings">${save.wheelLog.length ? save.wheelLog.map((l) => `<p class="mono"><bdi dir=ltr>${l.date}</bdi> · ${l.what}</p>`).join('') : `<p>${tr('No spins yet')}</p>`}</div>`, 'menu');
  },
  kitshop: () => {
    const tabs = `<nav class="tabs">${[['fighters', 'FIGHTERS'], ['weapons', 'DUEL WEAPONS'], ['arenas', 'ARENAS']].map(([id, n]) => btn('kittab:' + id, tr(n!), kitTab === id ? 'primary' : '')).join('')}</nav>`;
    const fighterArt: Record<string, string> = {
      ember: '01_red_flame.webp', volt: '02_blue_lightning.webp', wraith: '03_purple_void.webp', frost: '06_ice_guardian.webp',
    };
    const body = kitTab === 'fighters'
      ? FIGHTERS.map((f) => buyCard('kit', f.id, f.name, `${f.desc} · ${f.perk}`, f.price, save.kits.includes(f.id), save.kit === f.id,
        `<img class="fighter-concept" src="img/fighter-concepts/${fighterArt[f.id]}" alt="${tr(f.name)} concept"><div class="blade" style="background:${f.color}"></div>`)).join('')
      : kitTab === 'weapons'
        ? ARSENAL.map((w) => buyCard('aweapon', w.id, w.name,
          `${w.desc} · ${tr('HEAVY: {0}', w.heavyName)} · ${tr('SPECIAL: {0}', w.abilityName)} · ${tr('STRENGTH: {0}', w.strength)} · ${tr('WEAKNESS: {0}', w.weakness)}`,
          w.price, save.arenaWeapons.includes(w.id), save.arenaWeapon === w.id,
          `${w.art ? `<img class="weapon-concept" src="img/weapon-concepts/${w.art}" alt="${tr(w.name)} concept">` : ''}<div class="blade" style="background:${w.color}"></div>`)).join('')
        : ARENAS.map((a) => `<article class="card ${save.arena === a.id ? 'on' : ''}"><div class="arenaswatch" style="background:linear-gradient(135deg,${a.sky[0]},${a.sky[1]})"></div><h3>${a.name}</h3><p>${a.desc}</p>${save.arena === a.id ? btn('noop', tr('✓ EQUIPPED'), 'ok', true) : save.arenas.includes(a.id) ? btn('equip:arena:' + a.id, tr('EQUIP'), 'primary') : btn('buy:arena:' + a.id, a.price ? `◉ ${a.price.toLocaleString('en-US')}` : tr('FREE'), 'gold', save.coins < a.price)}</article>`).join('');
    return page('Duel loadout', tabs + `<div class="grid">${body}</div>`, 'menu');
  },
  lobby: () => {
    const mine = duel.lobby.mine, theirs = duel.lobby.theirs;
    const kitRow = save.kits.map((k) => btn('lobby:char:' + k, tr(FIGHTERS.find((f) => f.id === k)!.name), mine.char === k ? 'primary' : '')).join('');
    const wpnRow = save.arenaWeapons.map((w) => btn('lobby:weapon:' + w, tr(ARSENAL.find((x) => x.id === w)!.name), mine.weapon === w ? 'primary' : '')).join('');
    const arenaRow = duel.me === 0 ? save.arenas.map((a) => btn('lobby:arena:' + a, tr(ARENAS.find((x) => x.id === a)!.name), duel.lobby.arena === a ? 'primary' : '')).join('') : '';
    const pick = (p: typeof mine) => `${tr(FIGHTERS.find((f) => f.id === p.char)!.name)} · ${tr(ARSENAL.find((w) => w.id === p.weapon)!.name)}${p.ready ? ' · ✔' : ''}`;
    return page('MULTIPLAYER LOBBY', `<div class="lobbypicks">
      <div class="card"><h3>${tr('YOU')}</h3><canvas class="preview" id="lobbyp1" width="120" height="96"></canvas><p class="mono">${pick(mine)}</p></div>
      <div class="card"><h3>${duel.me === 0 ? tr('RIVAL') : tr('YOU')}</h3><canvas class="preview" id="lobbyp2" width="120" height="96"></canvas><p class="mono">${pick(theirs)}</p></div></div>
      <h3>${tr('FIGHTER')}</h3><div class="row">${kitRow}</div>
      <h3>${tr('WEAPON')}</h3><div class="row">${wpnRow}</div>
      <h3>${tr('ARENA')}</h3><div class="row">${duel.me === 0 ? arenaRow : `<p>${tr('Only the host picks the arena')} — <b>${tr(ARENAS.find((x) => x.id === duel.lobby.arena)!.name)}</b></p>`}</div>
      ${duel.me === 0 ? `<p class="dim">${tr('You are the host: pick the arena')}</p>` : ''}
      <p><b>${theirs.ready ? tr('RIVAL IS READY') : tr('WAITING FOR RIVAL…')}</b></p>
      ${duel.status === 'loading' ? `<p class="mono">${tr('Loading fighters…')}</p>` : ''}
      <div class="row">${duel.status === 'loading' ? '' : btn('lobby:ready', mine.ready ? tr('UNREADY') : tr('READY'), mine.ready ? 'primary' : 'gold big')}${btn('lan:leave', tr('LEAVE'))}</div>`, 'lan');
  },
  archive: () => page('MYSTERY ARCHIVE', `<p>${tr('Recovered fragments')}</p><div class="grid">${ARCHIVE.map((a, i) => {
    const open = save.unlocked > i * 4;
    return open ? `<article class="card on"><h3>${a.title}</h3><p class="mono">${a.text}</p></article>` : `<article class="card"><h3>🔒 ${tr('CHAPTER {0}', i + 1)}</h3><p>${tr('🔒 Fragment locked — progress the campaign')}</p></article>`;
  }).join('')}</div>`, 'menu'),
  tour: () => {
    const stage = TOUR_STAGES[tour?.stage ?? 0]!;
    return page('TOURNAMENT', `<p>${tr('Four rising rivals. One crown.')}</p>
      <div class="bracket">${TOUR_STAGES.map((s, i) => `<div class="card ${i === tour?.stage ? 'on' : ''} ${i < (tour?.stage ?? 0) ? 'won' : ''}"><h3>${tr(s.name)}</h3><p>${tr(s.style.toUpperCase())} · ${tr(s.diff.toUpperCase())}</p></div>`).join('')}</div>
      <p>${tr('Tournament — Stage {0} of 3', (tour?.stage ?? 0) + 1)}</p>
      <div class="row">${btn('tour:fight', tr('FIGHT ⚔'), 'gold big')}${btn('tour:quit', tr('⌂ MAIN MENU'))}</div>`, 'modes');
  },
  tourend: () => {
    const r = arenaResult!, won = r.won, stage = (tour?.stage ?? 0) + 1;
    if (!won) { tour = null; return `<section class="result"><h1><em>${tr('Eliminated')}</em></h1><p>${tr('Tournament — Stage {0} of 3', stage)}</p><p>${tr('XP earned')} <b>+${r.xp}</b></p><div class="row">${btn('tour:quit', tr('⌂ MAIN MENU'))}</div></section>`; }
    if (stage >= TOUR_STAGES.length) {
      save.coins += 1000; addStat('tourney'); persist(); tour = null;
      return `<section class="result"><small>${tr('TOURNAMENT')}</small><h1><em class="gold-text">${tr('CHAMPION!')}</em></h1><p>${tr('COLLECT YOUR PRIZE')} <b>+◉1000</b></p><p>${tr('XP earned')} <b>+${r.xp}</b></p><div class="row">${btn('arena:quit', tr('⌂ HOME'))}</div></section>`;
    }
    return `<section class="result"><small>${tr('TOURNAMENT')}</small><h1><em class="gold-text">${tr('VICTORY!')}</em></h1><p>${tr('Tournament — Stage {0} of 3', stage)}</p><p>${tr('XP earned')} <b>+${r.xp}</b></p><div class="row">${btn('tour:next', tr('NEXT STAGE →'), 'gold big')}${btn('tour:quit', tr('⌂ HOME'))}</div></section>`;
  },
  bossintro: () => {
    const b = WORLDS[worldOf(world!.run.level)]!.boss;
    return art(world!.run.level === 31 ? 'boss_introduction' : 'game_over_screen', `<div class="intro"><small class="warn">${tr('⚠ WARNING · STAGE {0} BOSS', levelName(world!.run.level))}</small><h1><em>${tr(b.name)}</em></h1><p>${tr(b.title)}</p><p>${tr('MAX HP {0} · {1} PHASES', b.hp, b.phases ?? 2)}</p><canvas id="bossview" width="260" height="190"></canvas><div class="row">${btn('quit', tr('RETREAT'))}${btn('fight', tr('FIGHT ⚔'), 'gold big')}</div></div>`);
  },
  pause: () => `<section class="overlay"><div class="modal"><small>${runTitle()}</small><h2>${tr('PAUSED')}</h2><p>${objectiveLine()}</p>${btn('resume', tr('▶ RESUME'), 'gold big')}${btn('restart', tr('↻ RESTART'))}<div class="row">${btn('mute:music', `${tr('MUSIC: {0}', save.settings.music ? tr('ON') : tr('OFF'))}`)}${btn('mute:sfx', `${tr('SFX: {0}', save.settings.sfx ? tr('ON') : tr('OFF'))}`)}</div>${btn('go:settings', tr('⚙ SETTINGS'))}${btn('quit', tr('⌂ MAIN MENU'))}</div></section>`,
  victory: () => {
    const r = world!.result!, n = world!.run.level, story = world!.run.mode === 'story', m = world!.run.mode;
    return art('victory_screen', `<div class="result"><small>${tr('{0} CLEARED', runTitle())}</small><h1><em class="gold-text">${tr('VICTORY!')}</em></h1>${story ? `<div class="bigstars">${'★'.repeat(r.stars)}<span>${'★'.repeat(3 - r.stars)}</span></div>` : ''}
      <p>${tr('Clear time')} <b>${fmt(r.time)}</b></p><p>${tr('Coins collected')} <b>+${r.coins}</b></p><p>${tr('Bonus')} <b>+${r.bonus}</b></p><p>${tr('XP earned')} <b>+${r.xp}</b></p>${r.levels ? `<p class="gold-text">${tr('LEVEL UP! +{0} skill point(s)', r.levels)}</p>` : ''}
      ${m === 'bossrush' ? `<p>${tr('BOSS {0} / 8', r.score)}</p>` : ''}
      ${story && n === LEVEL_COUNT - 1 ? `<p><b>${tr('ZERO PRIME has fallen. Campaign complete!')}</b></p>` : ''}
      ${story && n < LEVEL_COUNT - 1 ? btn('intro:story:' + (n + 1), tr('NEXT STAGE →'), 'gold big') : ''}<div class="row">${btn('restart', tr('↻ REPLAY'))}${btn('quit', tr('⌂ HOME'))}</div></div>`, 'right');
  },
  gameover: () => {
    const r = world!.result!, m = world!.run.mode;
    return art('game_over_screen', `<div class="result"><small>${runTitle()}${m === 'story' || m === 'challenge' ? ` · ${tr('{0}% REACHED', r.progress)}` : ''}</small><h1><em>${tr('GAME OVER')}</em></h1><p>${reasonText(r.reason)}</p>
      ${m === 'endless' ? `<p>${tr('Distance')} <b>${tr('{0} m', r.score)}</b> · ${tr('Best')} <b>${tr('{0} m', save.stats.endlessBest)}</b></p>` : ''}${m === 'survival' || m === 'zombie' ? `<p>${tr('Wave')} <b>${r.score}</b> · ${tr('Best')} <b>${save.stats.waveBest}</b></p>` : ''}${m === 'bossrush' ? `<p>${tr('BOSS {0} / 8', r.score)}</p>` : ''}
      <p>${tr('XP earned')} <b>+${r.xp}</b></p>${r.levels ? `<p class="gold-text">${tr('LEVEL UP! +{0} skill point(s)', r.levels)}</p>` : ''}
      <p>${tr('Coins salvaged')} <b>+${r.coins}</b></p>${btn('restart', tr('↻ RETRY'), 'gold big')}<div class="row">${btn('go:upgrades', tr('UPGRADE'))}${btn('quit', tr('⌂ HOME'))}</div></div>`, 'right');
  },
};

/** Result and lobby messages are stored in English; some carry a name. */
function reasonText(s: string): string {
  const boss = /^(.*) defeated$/.exec(s);
  return boss ? tr('{0} defeated', tr(boss[1]!)) : tr(s);
}
const fmt = (t: number) => `${String(Math.floor(t / 60)).padStart(2, '0')}:${(t % 60).toFixed(2).padStart(5, '0')}`;
const runTitle = () => { const r = world!.run; return r.mode === 'story' ? tr('STAGE {0}', levelName(r.level)) : r.mode === 'challenge' ? tr(world!.challenge!.name).toUpperCase() : r.mode === 'zombie' ? tr('ZOMBIE MODE') : tr(r.mode.toUpperCase()); };
function objectiveLine(): string {
  const w = world!;
  if (w.run.mode === 'endless') return tr('{0} m', w.score);
  if (w.run.mode === 'survival' || w.run.mode === 'zombie') return tr('Wave {0} · {1} left', w.wave, w.enemies.length);
  if (w.run.mode === 'bossrush') return tr('BOSS {0} / 8', w.bossIndex + 1);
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
    const c = cv.getContext('2d')!;
    if (cv.id === 'lobbyp1' || cv.id === 'lobbyp2') {
      const idx = cv.id === 'lobbyp1' ? duel.lobby.mine : duel.lobby.theirs;
      const fd = FIGHTERS.find((f) => f.id === idx.char) ?? FIGHTERS[0]!;
      const look = { body: '#0b0e14', outline: fd.color, eye: '#ffffff' };
      drawHero(c, 60, 84, 1, 'idle', 0.3, look, fd.color, ARSENAL.find((w) => w.id === idx.weapon)!.color, 1.35);
      continue;
    }
    const skin = SKINS.find((s) => s.id === cv.dataset['skin'])!;
    drawHero(c, 58, 82, 1, 'idle', 0.3, skin, SCARVES[save.scarf]!, WEAPONS.find((w) => w.id === save.weapon)!.color, 1.3);
  }
  if (name === 'wheel') requestAnimationFrame(paintWheel);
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
  else if (current === 'duel') show('duelpause'); else if (current === 'duelpause') show('duel'); else if (current === 'duelend' || current === 'lan' || current === 'lobby') { duel.leave(); duel.message = ''; show('menu'); }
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
    case 'lobby':
      if (x === 'char') { duel.lobby.mine.char = y as CharId; duel.syncLobby(); show('lobby'); }
      else if (x === 'weapon') { duel.lobby.mine.weapon = y; duel.syncLobby(); show('lobby'); }
      else if (x === 'arena') { duel.lobby.arena = y; duel.syncLobby(); show('lobby'); }
      else if (x === 'ready') duel.toggleReady();
      return;
    case 'wheel':
      if (x === 'spin') spinWheel();
      return;
    case 'kittab': kitTab = x as typeof kitTab; show('kitshop'); return;
    case 'tour':
      if (x === 'start') { tour = { stage: 0 }; show('tour'); }
      else if (x === 'next') { tour = { stage: (tour?.stage ?? 0) + 1 }; show('tour'); }
      else if (x === 'fight') {
        const st = TOUR_STAGES[tour?.stage ?? 0]!;
        audio.unlock(); arenaResult = null; ag.start(st.diff, st.style, 'tournament'); show('');
      } else if (x === 'quit') { tour = null; quitArena(); }
      return;
    case 'arena':
      if (x === 'start' || x === 'rematch') { audio.unlock(); arenaResult = null; ag.start(ag.diff, ag.style, x === 'rematch' ? ag.mode : 'ranked'); show(''); }
      else if (x === 'diff') { ag.diff = y as Diff; persist(); show('arena'); }
      else if (x === 'style') { ag.style = y as Style; persist(); show('arena'); }
      else if (x === 'resume') { input.clear(); show(''); }
      else if (x === 'quit') quitArena();
      else show('arena');
      return;
    case 'classic':
      if (x === 'start') { audio.unlock(); tour = null; arenaResult = null; ag.start('normal', 'rusher', 'classic'); show(''); }
      return;
    case 'training':
      if (x === 'start') { audio.unlock(); tour = null; arenaResult = null; ag.start('easy', 'tank', 'training'); show(''); }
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
      const item = x === 'skin' ? SKINS.find((s) => s.id === y) : x === 'weapon' ? WEAPONS.find((s) => s.id === y)
        : x === 'ability' ? ABILITIES.find((s) => s.id === y) : x === 'kit' ? FIGHTERS.find((s) => s.id === y)
          : x === 'aweapon' ? ARSENAL.find((s) => s.id === y) : ARENAS.find((s) => s.id === y);
      const list = (x === 'skin' ? save.skins : x === 'weapon' ? save.weapons : x === 'ability' ? save.abilities
        : x === 'kit' ? save.kits : x === 'aweapon' ? save.arenaWeapons : save.arenas) as string[];
      if (!item || list.includes(y) || save.coins < item.price) return;
      save.coins -= item.price; list.push(y); audio.play('coin'); act(`equip:${x}:${y}`); return;
    }
    case 'equip': (save as unknown as Record<string, string>)[x] = y; break;
    case 'upgrade': {
      const u = UPGRADES.find((k) => k.id === x)!, r = save.upgrades[u.id], cost = upgradeCost(u.base, r);
      if (r >= MAX_RANK || save.coins < cost) return;
      save.coins -= cost; save.upgrades[u.id] = r + 1; audio.play('coin'); break;
    }
    case 'skill': {
      const node = SKILL_TREE.find((item) => item.id === x);
      if (!node || save.skills.includes(node.id) || save.skillPoints < node.cost || !node.requires.every((id) => save.skills.includes(id))) return;
      save.skillPoints -= node.cost; save.skills.push(node.id); audio.play('win'); break;
    }
    case 'claim': { const k = ACHIEVEMENTS.find((q) => q.id === x)!; if (save.claimed.includes(x) || save.stats[k.stat] < k.goal) return; save.claimed.push(x); save.coins += k.reward; audio.play('win'); break; }
    case 'daily': { const d = dailies().find((q) => q.id === x)!; if (d.claimed || d.have < d.goal) return; save.daily.claimed.push(x); save.coins += d.reward; audio.play('win'); break; }
    case 'toggle': save.settings[x as 'shake' | 'vibrate' | 'dmg' | 'fxq'] = !save.settings[x as 'shake' | 'vibrate' | 'dmg' | 'fxq']; break;
    case 'layout': save.settings.touchLayout = x === 'compact' ? 'compact' : 'classic'; applyTouchLayout(); break;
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
const applyTouchLayout = () => document.documentElement.classList.toggle('compact-controls', save.settings.touchLayout === 'compact');
function updateArenaButtons(f: ArenaGame['state']['f'][number]): void {
  const actions: Record<string, [number, number, boolean?]> = {
    punch: [f.cool, 0.8], kick: [f.cool, 0.8], heavy: [f.cool, 1.1], grab: [f.cool, 1],
    down: [f.dashCd, 0.9], special: [1 - f.energy, 1, f.energy >= 1], ult: [1 - f.ult, 1, f.ult >= 1],
  };
  for (const [action, [remaining, duration, ready]] of Object.entries(actions)) {
    document.querySelectorAll<HTMLButtonElement>(`.pad.duelgrid [data-action="${action}"]`).forEach((button) => {
      const cooling = remaining > 0.015 && !ready;
      button.classList.toggle('cooldown', cooling);
      button.classList.toggle('ready', !!ready);
      button.setAttribute('aria-disabled', cooling ? 'true' : 'false');
      button.style.setProperty('--cooldown', `${Math.max(0, Math.min(1, remaining / duration))}turn`);
    });
  }
  document.querySelectorAll<HTMLButtonElement>('.pad.duelgrid [data-action="block"]').forEach((button) => button.classList.toggle('blocking', f.blocking));
}
function updateHud(): void {
  const w = world!, p = w.p;
  const set = (id: string, v: string) => { const el = $(id); if (el.innerHTML !== v) el.innerHTML = v; };
  set('hp', '♥'.repeat(Math.max(0, p.hp)) + `<span>${'♥'.repeat(Math.max(0, p.maxHp - p.hp))}</span>`);
  set('stage', runTitle()); set('timer', fmt(w.time).slice(0, 5)); set('coins', `◉ ${w.coins}`);
  set('goal', objectiveLine()); set('msg', w.messageT > 0 ? w.message : '');
  $('flow').style.width = `${p.energy * 100}%`;
  $('specialbtn').classList.toggle('ready', p.energy >= 1);
  $('usebtn').classList.toggle('ready', w.L.items.some((i) => i.kind === 'lever' && !i.got && Math.abs(i.x - p.x) < 60)
    || (w.L.puzzle ? w.L.puzzle.pads.some((pad) => !w.puzzleDone && Math.abs(pad.x - (p.x + 11)) < 46) : false));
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
      if (over) { arenaResult = ag.finish(); input.clear(); show(tour ? 'tourend' : 'arenaend'); }
    }
    ag.draw(ctx);
    const me = ag.state.f[0]!;
    updateArenaButtons(me);
    return;
  }
  if (duel.status === 'playing') {
    const over = duel.update(dt);
    if (duel.status !== 'playing') return;
    duel.draw(ctx);
    const me = duel.state.f[duel.me]!;
    updateArenaButtons(me);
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
  if (k === 'touchSensitivity') input.sensitivity = save.settings.touchSensitivity;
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

applyScale(); applyTouchLayout(); input.sensitivity = save.settings.touchSensitivity; resize(); $('usebtn').textContent = tr('USE'); show(save.settings.lang ? 'splash' : 'language'); requestAnimationFrame(frame);

/** Test hook used by tests/e2e.mjs. */
(window as unknown as { __olc: unknown }).__olc = { get world() { return world; }, get save() { return save; }, get screen() { return current; }, duel, arena: ag, audio, input, act };

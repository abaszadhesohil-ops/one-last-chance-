/** LAN duel: room discovery, lobby, match loop and the small protocol between the two phones.
 *  Protocol v3: full combat kit + kits/weapons/arena negotiation + lobby ready states. */
import { Arena, ArenaState, Controls, noControls, Fighter } from './game/arena.js';
import { renderArena, ArenaView } from './game/arena-render.js';
import { loadChar, CharId, CHAR_IDS } from './game/sprites.js';
import { fx } from './game/render.js';
import { createLink, Link } from './services/net.js';
import { input } from './services/input.js';
import { audio, buzz, weaponSound } from './services/audio.js';
import { save } from './services/save.js';
import { fighterDef } from './data/fighters.js';
import { arenaDef, ARENAS } from './data/arenas.js';
import { ARSENAL } from './data/arsenal.js';

export const PROTOCOL = 4;
const TIMEOUT = 6000, GRACE = 12000;
export type DuelStatus = 'idle' | 'hosting' | 'searching' | 'joining' | 'lobby' | 'loading' | 'playing';
export interface Room { ip: string; name: string; }
export interface LobbyPick { char: CharId; weapon: string; ready: boolean; }
export const cleanPick = (v: unknown, fallback: LobbyPick): LobbyPick => {
  const p = (v ?? {}) as Record<string, unknown>;
  return {
    char: CHAR_IDS.includes(p['char'] as CharId) ? p['char'] as CharId : fallback.char,
    weapon: ARSENAL.some((w) => w.id === p['weapon']) ? p['weapon'] as string : fallback.weapon,
    ready: p['ready'] === true,
  };
};
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const flag = (v: unknown) => v === true;
/** Network data is untrusted: keep only the expected fields and types. */
export function cleanControls(v: unknown): Controls {
  const c = (v ?? {}) as Record<string, unknown>;
  return {
    left: flag(c['left']), right: flag(c['right']), jumpHeld: flag(c['jumpHeld']), blockHeld: flag(c['blockHeld']),
    jump: num(c['jump']), punch: num(c['punch']), kick: num(c['kick']), heavy: num(c['heavy']),
    dash: num(c['dash']), special: num(c['special']), ult: num(c['ult']), grab: num(c['grab']),
  };
}
const MOVES = ['none', 'punch', 'kick', 'heavy', 'air', 'grab', 'special', 'ult'];
const validFighter = (f: unknown): boolean => {
  const a = f as Record<string, unknown>;
  return !!a && Number.isFinite(a['x']) && Number.isFinite(a['y']) && Number.isFinite(a['hp']) && Number.isFinite(a['wins'])
    && Number.isFinite(a['ult']) && Number.isFinite(a['ultT']) && Number.isFinite(a['chain']) && Number.isFinite(a['counter'])
    && Number.isFinite(a['slow']) && (a['slow'] as number) >= 0.35 && (a['slow'] as number) <= 1
    && Number.isFinite(a['slowT']) && (a['slowT'] as number) >= 0
    && Number.isFinite(a['pullDir']) && Math.abs(a['pullDir'] as number) <= 1
    && Number.isFinite(a['pullT']) && (a['pullT'] as number) >= 0
    && typeof a['blocking'] === 'boolean' && MOVES.includes(a['move'] as string)
    && (a['char'] === 'base' || CHAR_IDS.includes(a['char'] as CharId))
    && (a['weapon'] === 'sword' || ARSENAL.some((w) => w.id === a['weapon']));
};
export const validShot = (q: unknown): boolean => {
  const a = q as Record<string, unknown>;
  return !!a && Number.isFinite(a['x']) && Number.isFinite(a['y']) && Number.isFinite(a['vx']) && Number.isFinite(a['vy']) && Number.isFinite(a['r'])
    && Number.isFinite(a['dmg']) && Number.isFinite(a['life']) && (a['owner'] === 0 || a['owner'] === 1)
    && typeof a['kind'] === 'string' && typeof a['color'] === 'string' && (a['color'] as string).length < 12
    && ['windup', 'slow', 'slowT', 'tickT'].every((key) => a[key] === undefined || Number.isFinite(a[key]));
};
export const validState = (s: unknown): s is ArenaState => {
  const a = s as ArenaState;
  return !!a && Array.isArray(a.f) && a.f.length === 2 && a.f.every(validFighter)
    && ['ready', 'fight', 'round', 'match'].includes(a.phase) && Array.isArray(a.events) && a.events.length <= 80
    && a.events.every((e) => typeof e.type === 'string' && Number.isFinite(e.x) && Number.isFinite(e.y))
    && Array.isArray(a.shots) && a.shots.length <= 12 && a.shots.every(validShot);
};

export interface DuelLobby { mine: LobbyPick; theirs: LobbyPick; arena: string; }

export class Duel {
  status: DuelStatus = 'idle'; me = 0; message = ''; address = ''; rooms: Room[] = [];
  arena: Arena; state: ArenaState; view = new ArenaView();
  loadProgress = -1;
  lobby: DuelLobby = { mine: { char: 'volt', weapon: 'sword', ready: false }, theirs: { char: 'volt', weapon: 'sword', ready: false }, arena: 'training' };
  private link: Link | null = null;
  private mine = noControls(); private theirs = noControls();
  private sendT = 0; private lastHeard = 0; private searchTimer = 0; private acc = 0; private time = 0; private reconn = 0;
  private loaded = false; private peerLoaded = false;
  constructor(private changed: () => void) {
    this.arena = new Arena(); this.state = this.arena.s;
    this.lobby.mine = { char: (save.kit as CharId) || 'volt', weapon: save.arenaWeapon || 'sword', ready: false };
    this.lobby.arena = save.arena || 'training';
  }
  get native(): boolean { return !!this.link?.native; }

  syncLobby(): void { this.link?.send({ k: 'lobby', p: this.lobby.mine, a: this.lobby.arena }); this.changed(); }
  toggleReady(): void {
    this.lobby.mine.ready = !this.lobby.mine.ready;
    this.syncLobby();
    this.tryStart();
  }

  private open(): Link {
    this.leave();
    let link: Link;
    const live = () => this.link === link;
    link = this.link = createLink({
      open: () => { if (!live()) return; this.lastHeard = Date.now(); if (this.me === 1) link.send({ k: 'hello', v: PROTOCOL }); else this.message = 'Player found…'; },
      message: (m) => { if (live()) this.receive(m); },
      closed: (reason) => { if (live()) this.fail(reason); },
      found: (ip, name) => { if (live() && ip && !this.rooms.some((r) => r.ip === ip)) { this.rooms.push({ ip, name: name || ip }); this.changed(); } },
    });
    return link;
  }
  async host(name = ''): Promise<void> {
    const link = this.open(); this.me = 0; this.status = 'hosting'; this.message = 'Waiting for the other player…'; this.changed();
    try { this.address = await link.host({ name: name || 'ONE LAST CHANCE' }); } catch { if (this.link === link) this.fail('Could not open a room.'); return; }
    this.changed();
  }
  async search(): Promise<void> {
    const link = this.open(); this.me = 1; this.status = 'searching'; this.rooms = []; this.message = 'Looking for rooms on this Wi-Fi…'; this.changed();
    try { await link.search(); } catch { /* manual address entry still works */ }
    if (this.link === link && !link.native) this.searchTimer = window.setInterval(() => void link.search(), 800);
  }
  async join(ip: string): Promise<void> {
    if (!this.link || !/^(this-device|(\d{1,3}\.){3}\d{1,3})$/.test(ip)) { this.message = 'Enter an address like 192.168.1.5'; this.changed(); return; }
    const link = this.link; window.clearInterval(this.searchTimer);
    this.status = 'joining'; this.message = 'Connecting…'; this.changed();
    try { await link.join(ip); } catch { if (this.link === link) this.fail('Could not connect. Check that both phones are on the same Wi-Fi.'); }
  }
  leave(): void {
    window.clearInterval(this.searchTimer);
    const link = this.link; this.link = null; link?.close();
    this.status = 'idle'; this.address = ''; this.rooms = []; this.mine = noControls(); this.theirs = noControls(); this.acc = 0;
    this.loadProgress = -1; this.lobby.theirs = { char: 'volt', weapon: 'sword', ready: false };
    this.view = new ArenaView(); fx.clear();
  }
  private fail(reason: string): void { this.leave(); this.message = reason; this.changed(); }

  private startMatch(): void {
    this.status = 'loading'; this.message = ''; this.loadProgress = 0;
    const kits: [CharId, CharId] = [this.lobby.mine.char, this.lobby.theirs.char];
    const weapons: [string, string] = [this.lobby.mine.weapon, this.lobby.theirs.weapon];
    const def = arenaDef(this.lobby.arena);
    this.arena = new Arena({ kits, weapons, platforms: def.platforms });
    this.state = this.arena.s;
    this.view.setKits(kits);
    const mineIdx = this.me === 0 ? 0 : 1;
    const mineKit = kits[mineIdx]!, otherKit = kits[1 - mineIdx]!;
    const jobs: Promise<unknown>[] = [];
    // Sheets may be absent (procedural fallback) — a failed load must not block the handshake.
    jobs.push(loadChar(mineKit).then((imgs) => { this.view.attach(mineIdx as 0 | 1, imgs); this.loadProgress = 0.5; }).catch(() => { this.loadProgress = 0.5; }));
    if (otherKit !== mineKit) jobs.push(loadChar(otherKit).then((imgs) => { this.view.attach((1 - mineIdx) as 0 | 1, imgs); this.loadProgress = 1; }).catch(() => { this.loadProgress = 1; }));
    void Promise.all(jobs).then(() => {
      this.loadProgress = 1; this.loaded = true;
      if (this.me === 1) this.link?.send({ k: 'loadok' });
      this.maybeBegin();
    });
    this.changed();
  }
  private maybeBegin(): void {
    if (this.loaded && this.peerLoaded && this.status === 'loading') this.beginFight();
  }
  private beginFight(): void {
    this.status = 'playing'; this.message = ''; this.mine = noControls(); this.theirs = noControls();
    this.lastHeard = Date.now(); this.acc = 0; this.reconn = 0; fx.clear(); input.clear(); audio.setTheme(5);
    this.changed();
  }

  private receive(m: unknown): void {
    const msg = m as { k?: string; v?: number; c?: unknown; s?: unknown; p?: unknown; a?: unknown; n?: string } | null;
    if (!msg || typeof msg.k !== 'string') return;
    this.lastHeard = Date.now();
    if (this.me === 0) {
      if (msg.k === 'hello' && this.status === 'hosting') {
        if (msg.v !== PROTOCOL) { this.link?.send({ k: 'version' }); this.fail('The other phone has a different game version'); return; }
        this.link?.send({ k: 'welcome' });
        this.status = 'lobby'; this.lobby.mine.ready = false; this.lobby.theirs = cleanPick(null, { ...this.lobby.mine, ready: false, char: 'volt', weapon: 'sword' });
        this.syncLobby();
      } else if (msg.k === 'lobby') {
        this.lobby.theirs = cleanPick(msg.p, this.lobby.theirs);
        this.tryStart();
      } else if (msg.k === 'input' && this.status === 'playing') this.theirs = cleanControls(msg.c);
      else if (msg.k === 'rematch' && this.state.phase === 'match') this.restart();
      else if (msg.k === 'loadok') { this.peerLoaded = true; this.maybeBegin(); }
    } else {
      if (msg.k === 'version') this.fail('The other phone has a different game version');
      else if (msg.k === 'welcome') {
        this.status = 'lobby'; this.lobby.mine.ready = false; this.lobby.theirs = { char: 'volt', weapon: 'sword', ready: false };
        this.syncLobby();
      }
      else if (msg.k === 'lobby') {
        this.lobby.theirs = cleanPick(msg.p, this.lobby.theirs);
        if (typeof msg.a === 'string' && ARENAS.some((x) => x.id === msg.a) && this.me === 1) this.lobby.arena = msg.a;
        this.tryStart();
      }
      else if (msg.k === 'state' && (this.status === 'playing' || this.status === 'loading') && validState(msg.s)) {
        if (this.status === 'loading') { this.status = 'playing'; this.message = ''; }
        const fresh = msg.s.events; this.state = msg.s; this.effects(fresh);
      }
      else if (msg.k === 'rematch') { /* host driven */ }
    }
    this.changed();
  }
  private tryStart(): void {
    if (this.status === 'lobby' && this.lobby.mine.ready && this.lobby.theirs.ready) this.startMatch();
  }
  rematch(): void { if (this.me === 0) this.restart(); else this.link?.send({ k: 'rematch' }); }
  private restart(): void { this.arena.rematch(); this.state = this.arena.s; this.theirs = { ...this.theirs }; fx.clear(); }

  private readInput(): void {
    input.step();
    const c = this.mine;
    c.left = input.held('left'); c.right = input.held('right'); c.jumpHeld = input.held('jump'); c.blockHeld = input.held('block');
    if (input.pressed('jump')) c.jump++;
    if (input.pressed('attack') || input.pressed('punch')) c.punch++;
    if (input.pressed('kick')) c.kick++;
    if (input.pressed('heavy')) c.heavy++;
    if (input.pressed('down')) c.dash++;
    if (input.pressed('special')) c.special++;
    if (input.pressed('ult')) c.ult++;
    if (input.pressed('grab')) c.grab++;
  }
  private effects(events: ArenaState['events']): void {
    for (const e of events) {
      const ev = save.settings.dmg ? e : { ...e, n: undefined };
      const f: Fighter | undefined = this.state.f[ev.p === 1 ? 1 : 0];
      fx.event(ev, fighterDef(f!.char).color, f!.face);
      if (ev.type === 'swing') audio.play(ev.s === 'kick' ? 'kick' : ev.s === 'grab' ? 'grab' : ev.s === 'heavy' ? 'heavy' : ev.s ? weaponSound(ev.s) : 'attack');
      else if (ev.type === 'hit' || ev.type === 'big') { audio.play('hit'); if (ev.p === this.me) buzz(ev.type === 'big' ? 70 : 30); }
      else if (ev.type === 'jump') audio.play('jump');
      else if (ev.type === 'land') audio.play('land');
      else if (ev.type === 'dash') audio.play('dash');
      else if (ev.type === 'special') audio.play(ev.s ? weaponSound(ev.s, 'special') : 'special');
      else if (ev.type === 'shot') audio.play('attack');
      else if (ev.type === 'block') audio.play('block');
      else if (ev.type === 'perfect') { audio.play('perfect'); if (ev.p === this.me) buzz(40); }
      else if (ev.type === 'counter') audio.play('perfect');
      else if (ev.type === 'break') { audio.play('break'); if (ev.p === this.me) buzz(60); }
      else if (ev.type === 'throw' || ev.type === 'grab') audio.play('grab');
      else if (ev.type === 'ult') audio.play('ult');
      else if (ev.type === 'combo') audio.play('combo');
      else if (ev.type === 'ko') audio.play(ev.p === this.me ? 'lose' : 'win');
    }
  }
  update(dt: number): boolean {
    if (this.status !== 'playing') return false;
    const silent = Date.now() - this.lastHeard;
    if (silent > TIMEOUT && this.reconn === 0) { this.reconn = Date.now(); this.message = 'Reconnecting…'; this.changed(); }
    if (silent > GRACE) { this.fail('Connection lost'); return false; }
    this.time += dt; this.acc += dt;
    const STEP = 1 / 60;
    while (this.acc >= STEP) {
      this.acc -= STEP; this.readInput(); this.sendT += STEP;
      if (this.me === 0) {
        if (fx.freeze > 0) fx.freeze -= STEP; else this.arena.step(STEP, [this.mine, this.theirs]);
        this.state = this.arena.s;
      }
      fx.update(STEP);
      if (this.sendT >= 1 / 30) {
        this.sendT = 0;
        if (this.me === 0) {
          this.link?.send({ k: 'state', s: this.state });
          this.effects(this.state.events); this.state.events = [];
        } else this.link?.send({ k: 'input', c: this.mine });
      }
    }
    if (this.reconn !== 0 && silent <= TIMEOUT) { this.reconn = 0; this.message = ''; this.changed(); }
    return this.state.phase === 'match';
  }
  draw(c: CanvasRenderingContext2D): void {
    const def = arenaDef(this.lobby.arena);
    renderArena(c, this.state, c.canvas.width, c.canvas.height, this.time, this.me, '', this.view,
      { kits: [this.lobby.mine.char, this.lobby.theirs.char], weapons: [this.lobby.mine.weapon, this.lobby.theirs.weapon], arena: this.lobby.arena, platforms: def.platforms });
  }
}

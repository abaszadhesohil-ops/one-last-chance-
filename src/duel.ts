/** LAN duel: lobby, match loop and the small protocol between the two phones. Protocol v2: full combat kit. */
import { Arena, ArenaState, Controls, noControls } from './game/arena.js';
import { renderArena, LOOKS } from './game/arena-render.js';
import { fx } from './game/render.js';
import { createLink, Link } from './services/net.js';
import { input } from './services/input.js';
import { audio, buzz } from './services/audio.js';
import { save } from './services/save.js';

export const PROTOCOL = 2;
const TIMEOUT = 6000;
export type DuelStatus = 'idle' | 'hosting' | 'searching' | 'joining' | 'playing';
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
const MOVES = ['none', 'punch', 'kick', 'heavy', 'air', 'grab', 'ult'];
const validFighter = (f: unknown): boolean => {
  const a = f as Record<string, unknown>;
  return !!a && Number.isFinite(a['x']) && Number.isFinite(a['y']) && Number.isFinite(a['hp']) && Number.isFinite(a['wins'])
    && Number.isFinite(a['ult']) && Number.isFinite(a['ultT']) && Number.isFinite(a['chain'])
    && typeof a['blocking'] === 'boolean' && MOVES.includes(a['move'] as string);
};
const validState = (s: unknown): s is ArenaState => {
  const a = s as ArenaState;
  return !!a && Array.isArray(a.f) && a.f.length === 2 && a.f.every(validFighter)
    && ['ready', 'fight', 'round', 'match'].includes(a.phase) && Array.isArray(a.events) && a.events.length <= 80
    && a.events.every((e) => typeof e.type === 'string' && Number.isFinite(e.x) && Number.isFinite(e.y));
};

export class Duel {
  status: DuelStatus = 'idle'; me = 0; message = ''; address = ''; rooms: string[] = [];
  arena = new Arena(); state: ArenaState = this.arena.s;
  private link: Link | null = null;
  private mine = noControls(); private theirs = noControls();
  private sendT = 0; private lastHeard = 0; private searchTimer = 0; private acc = 0; private time = 0;
  constructor(private changed: () => void) {}
  get native(): boolean { return !!this.link?.native; }

  private open(): Link {
    this.leave();
    let link: Link;
    // A closed or replaced link must not affect the current one.
    const live = () => this.link === link;
    link = this.link = createLink({
      open: () => { if (!live()) return; this.lastHeard = Date.now(); if (this.me === 1) link.send({ k: 'hello', v: PROTOCOL }); else this.message = 'Player found…'; },
      message: (m) => { if (live()) this.receive(m); },
      closed: (reason) => { if (live()) this.fail(reason); },
      found: (ip) => { if (live() && ip && !this.rooms.includes(ip)) { this.rooms.push(ip); this.changed(); } },
    });
    return link;
  }
  async host(): Promise<void> {
    const link = this.open(); this.me = 0; this.status = 'hosting'; this.message = 'Waiting for the other player…'; this.changed();
    try { this.address = await link.host(); } catch { if (this.link === link) this.fail('Could not open a room.'); return; }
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
    this.status = 'idle'; this.address = ''; this.rooms = []; this.mine = noControls(); this.theirs = noControls(); this.acc = 0; fx.clear();
  }
  private fail(reason: string): void { this.leave(); this.message = reason; this.changed(); }
  private start(): void {
    this.status = 'playing'; this.message = ''; this.mine = noControls(); this.theirs = noControls(); this.arena = new Arena(); this.state = this.arena.s;
    this.lastHeard = Date.now(); this.acc = 0; fx.clear(); input.clear(); audio.setTheme(5); this.changed();
  }
  private receive(m: unknown): void {
    const msg = m as { k?: string; v?: number; c?: unknown; s?: unknown } | null;
    if (!msg || typeof msg.k !== 'string') return;
    this.lastHeard = Date.now();
    if (this.me === 0) {
      if (msg.k === 'hello' && this.status === 'hosting') {
        if (msg.v !== PROTOCOL) { this.link?.send({ k: 'version' }); this.fail('The other phone has a different game version'); return; }
        this.link?.send({ k: 'welcome' }); this.start();
      } else if (msg.k === 'input' && this.status === 'playing') this.theirs = cleanControls(msg.c);
      else if (msg.k === 'rematch' && this.state.phase === 'match') this.restart();
    } else {
      if (msg.k === 'version') this.fail('The other phone has a different game version');
      else if (msg.k === 'welcome') this.start();
      else if (msg.k === 'state' && this.status === 'playing' && validState(msg.s)) {
        const fresh = msg.s.events; this.state = msg.s; this.effects(fresh);
      }
    }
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
      const f = this.state.f[ev.p === 1 ? 1 : 0];
      // hit and ko events name the victim; the others name the actor
      fx.event(ev, LOOKS[ev.p === 1 ? 1 : 0]!.color, f.face);
      if (ev.type === 'swing') audio.play('attack');
      else if (ev.type === 'hit' || ev.type === 'big') { audio.play('hit'); if (ev.p === this.me) buzz(ev.type === 'big' ? 70 : 30); }
      else if (ev.type === 'jump') audio.play('jump');
      else if (ev.type === 'land') audio.play('land');
      else if (ev.type === 'dash') audio.play('dash');
      else if (ev.type === 'special') audio.play('special');
      else if (ev.type === 'block') audio.play('block');
      else if (ev.type === 'perfect') { audio.play('perfect'); if (ev.p === this.me) buzz(40); }
      else if (ev.type === 'break') { audio.play('break'); if (ev.p === this.me) buzz(60); }
      else if (ev.type === 'throw' || ev.type === 'grab') audio.play('grab');
      else if (ev.type === 'ult') audio.play('ult');
      else if (ev.type === 'combo') audio.play('combo');
      else if (ev.type === 'ko') audio.play(ev.p === this.me ? 'lose' : 'win');
    }
  }
  /** Returns true when the match-over buttons should be showing. */
  update(dt: number): boolean {
    if (this.status !== 'playing') return false;
    if (Date.now() - this.lastHeard > TIMEOUT) { this.fail('Connection lost'); return false; }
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
    return this.state.phase === 'match';
  }
  draw(c: CanvasRenderingContext2D): void { renderArena(c, this.state, c.canvas.width, c.canvas.height, this.time, this.me); }
}

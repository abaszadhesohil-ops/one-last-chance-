/** LAN duel: lobby, match loop and the small protocol between the two phones. */
import { Arena, ArenaState, Controls, noControls } from './game/arena.js';
import { renderArena, LOOKS } from './game/arena-render.js';
import { fx } from './game/render.js';
import { createLink, Link } from './services/net.js';
import { input } from './services/input.js';
import { audio, buzz } from './services/audio.js';

export const PROTOCOL = 1;
const TIMEOUT = 6000;
export type DuelStatus = 'idle' | 'hosting' | 'searching' | 'joining' | 'playing';
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
/** Network data is untrusted: keep only the expected fields and types. */
export function cleanControls(v: unknown): Controls {
  const c = (v ?? {}) as Record<string, unknown>;
  return { left: c['left'] === true, right: c['right'] === true, jumpHeld: c['jumpHeld'] === true, jump: num(c['jump']), attack: num(c['attack']), dash: num(c['dash']), special: num(c['special']) };
}
const validState = (s: unknown): s is ArenaState => {
  const a = s as ArenaState;
  return !!a && Array.isArray(a.f) && a.f.length === 2 && a.f.every((f) => !!f && Number.isFinite(f.x) && Number.isFinite(f.y) && Number.isFinite(f.hp) && Number.isFinite(f.wins))
    && ['ready', 'fight', 'round', 'match'].includes(a.phase) && Array.isArray(a.events) && a.events.length <= 80;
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
    try { this.address = await link.host(); } catch (e) { if (this.link === link) this.fail(`Could not open a room. ${(e as Error).message ?? ''}`); return; }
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
    c.left = input.held('left'); c.right = input.held('right'); c.jumpHeld = input.held('jump');
    if (input.pressed('jump')) c.jump++;
    if (input.pressed('attack')) c.attack++;
    if (input.pressed('down')) c.dash++;
    if (input.pressed('special')) c.special++;
  }
  private effects(events: ArenaState['events']): void {
    for (const e of events) {
      const f = this.state.f[e.p === 1 ? 1 : 0];
      // hit and ko events name the victim; the others name the actor
      fx.event(e, LOOKS[e.p === 1 ? 1 : 0]!.color, f.face);
      if (e.type === 'swing') audio.play('attack');
      else if (e.type === 'hit' || e.type === 'big') { audio.play('hit'); if (e.p === this.me) buzz(e.type === 'big' ? 70 : 30); }
      else if (e.type === 'jump') audio.play('jump');
      else if (e.type === 'dash') audio.play('dash');
      else if (e.type === 'special') audio.play('special');
      else if (e.type === 'ko') audio.play(e.p === this.me ? 'lose' : 'win');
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

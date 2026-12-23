/** Local ARENA 1V1: the player vs the AI fighter, on the same simulation as the LAN duel. */
import { Arena, ArenaState, Controls, noControls } from './game/arena.js';
import { AI, Diff, Style } from './game/ai.js';
import { renderArena, looks } from './game/arena-render.js';
import { fx } from './game/render.js';
import { input } from './services/input.js';
import { audio, buzz } from './services/audio.js';
import { save, persist, addStat, maxStat } from './services/save.js';

export const DIFFS: Diff[] = ['easy', 'normal', 'hard', 'expert'];
export const STYLES: Style[] = ['rusher', 'tank', 'assassin', 'tech'];
export const DIFF_COINS = [60, 100, 160, 240];

export interface ArenaResult { won: boolean; coins: number; bestCombo: number; wins: number; losses: number; diff: Diff; }

export class ArenaGame {
  arena = new Arena(); state: ArenaState = this.arena.s;
  playing = false; diff: Diff = 'normal'; style: Style = 'rusher';
  private ai: AI | null = null;
  private mine = noControls();
  private time = 0; private acc = 0; private over = false;

  start(diff: Diff, style: Style): void {
    this.diff = diff; this.style = style;
    this.arena = new Arena(); this.state = this.arena.s;
    this.ai = new AI(diff, style, 1);
    this.mine = noControls(); this.time = 0; this.acc = 0; this.over = false; this.playing = true;
    fx.clear(); input.clear(); audio.setTheme(5);
  }
  stop(): void { this.playing = false; this.ai = null; fx.clear(); }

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
    const [look] = looks(this.style);
    for (const e of events) {
      const ev = save.settings.dmg ? e : { ...e, n: undefined };
      const f = this.state.f[ev.p === 1 ? 1 : 0];
      fx.event(ev, look.color, f.face);
      if (ev.type === 'swing') audio.play('attack');
      else if (ev.type === 'hit' || ev.type === 'big') { audio.play('hit'); if (ev.p === 0) buzz(ev.type === 'big' ? 70 : 30); }
      else if (ev.type === 'jump') audio.play('jump');
      else if (ev.type === 'land') audio.play('land');
      else if (ev.type === 'dash') audio.play('dash');
      else if (ev.type === 'special') audio.play('special');
      else if (ev.type === 'block') audio.play('block');
      else if (ev.type === 'perfect') { audio.play('perfect'); if (ev.p === 0) buzz(40); }
      else if (ev.type === 'break') { audio.play('break'); if (ev.p === 0) buzz(60); }
      else if (ev.type === 'throw' || ev.type === 'grab') audio.play('grab');
      else if (ev.type === 'ult') { audio.play('ult'); addStat('ults', 1); }
      else if (ev.type === 'combo') audio.play('combo');
      else if (ev.type === 'ko') audio.play(ev.p === 0 ? 'lose' : 'win');
    }
  }
  /** Advances the fight; returns true when the match is over. */
  update(dt: number): boolean {
    if (!this.playing) return false;
    this.time += dt; this.acc += dt;
    const STEP = 1 / 60;
    while (this.acc >= STEP) {
      this.acc -= STEP;
      this.readInput();
      const theirs = this.ai ? this.ai.controls(this.state, STEP) : noControls();
      if (fx.freeze > 0) fx.freeze -= STEP; else this.arena.step(STEP, [this.mine, theirs]);
      this.state = this.arena.s;
      fx.update(STEP);
    }
    this.effects(this.state.events); this.state.events = [];
    return this.state.phase === 'match';
  }
  draw(c: CanvasRenderingContext2D): void { renderArena(c, this.state, c.canvas.width, c.canvas.height, this.time, 0, this.style); }

  /** Sets rewards and stats once the match ends. */
  finish(): ArenaResult {
    const won = this.state.winner === 0, f = this.state.f[0]!;
    const combo = Math.max(f.bestCombo, this.state.f[1]!.hp <= 0 ? f.bestCombo : 0);
    const coins = won ? DIFF_COINS[DIFFS.indexOf(this.diff)]! + combo * 2 : 15;
    addStat(won ? 'arenaWins' : 'arenaLosses', 1);
    maxStat('bestCombo', combo);
    save.coins += coins; persist();
    this.over = true;
    return { won, coins, bestCombo: combo, wins: this.state.f[0]!.wins, losses: this.state.f[1]!.wins, diff: this.diff };
  }
  get finished(): boolean { return this.over; }
}

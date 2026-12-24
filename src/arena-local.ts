/** Local ARENA 1V1: the player vs the AI fighter, on the same simulation as the LAN duel.
 *  M2: BATCH_1_V4 kits, arena arsenal, arena defs and lazy sprite loading with progress. */
import { Arena, ArenaState, Controls, noControls } from './game/arena.js';
import { AI, Diff, Style } from './game/ai.js';
import { renderArena, ArenaView } from './game/arena-render.js';
import { loadChar, CharId } from './game/sprites.js';
import { fx } from './game/render.js';
import { input } from './services/input.js';
import { audio, buzz } from './services/audio.js';
import { save, persist, addStat, maxStat } from './services/save.js';
import { fighterDef } from './data/fighters.js';
import { arenaDef } from './data/arenas.js';
import { checkTrials, TRIALS } from './data/trials.js';

export const DIFFS: Diff[] = ['easy', 'normal', 'hard', 'expert'];
export const STYLES: Style[] = ['rusher', 'tank', 'assassin', 'tech'];
export const DIFF_COINS = [60, 100, 160, 240];

export interface ArenaResult { won: boolean; coins: number; bestCombo: number; wins: number; losses: number; diff: Diff; trials: string[]; }
const TRIAL_NAME = (id: string): string => TRIALS.find((t) => t.id === id)?.name ?? id;

export class ArenaGame {
  arena: Arena; state: ArenaState;
  playing = false; diff: Diff = 'normal'; style: Style = 'rusher';
  char: CharId = 'volt'; weapon = 'sword'; arenaId = 'training';
  view = new ArenaView();
  loadProgress = -1;
  private ai: AI | null = null;
  private mine = noControls();
  private time = 0; private acc = 0; private over = false;
  perfects = 0; counters = 0;

  constructor() {
    this.arena = new Arena(); this.state = this.arena.s;
    this.char = (save.kit as CharId) || 'volt';
    this.weapon = save.arenaWeapon || 'sword';
    this.arenaId = save.arena || 'training';
  }

  start(diff: Diff, style: Style): void {
    this.diff = diff; this.style = style;
    const rivalChar = this.rivalChar(style), rivalWeapon = this.rivalWeapon(style);
    this.arena = new Arena({
      kits: [this.char, rivalChar],
      weapons: [this.weapon, rivalWeapon],
      platforms: arenaDef(this.arenaId).platforms,
    });
    this.state = this.arena.s;
    this.view.setKits([this.char, rivalChar]);
    this.ai = new AI(diff, style, 1);
    this.mine = noControls(); this.time = 0; this.acc = 0; this.over = false; this.playing = true;
    this.perfects = 0; this.counters = 0;
    this.loadProgress = 0;
    void this.loadSprites([this.char, rivalChar]);
    fx.clear(); input.clear(); audio.setTheme(5);
  }
  rivalChar(style: Style): CharId {
    return (style === 'rusher' ? 'ember' : style === 'tank' ? 'frost' : style === 'assassin' ? 'wraith' : 'volt');
  }
  rivalWeapon(style: Style): string {
    return (style === 'rusher' ? 'electricsword' : style === 'tank' ? 'axe' : style === 'assassin' ? 'energyblade' : 'laser');
  }
  private async loadSprites(chars: [CharId, CharId]): Promise<void> {
    const unique = [...new Set(chars)];
    let done = 0;
    this.loadProgress = 0;
    await Promise.all(unique.map(async (id) => {
      try {
        const imgs = await loadChar(id);
        this.view.actors.forEach((a, k) => { if (a.id === id && !a.ready) this.view.attach(k as 0 | 1, imgs); });
      } catch { /* procedural fallback keeps the fight playable */ }
      done++;
      this.loadProgress = Math.min(1, done / unique.length);
    }));
    this.loadProgress = 1;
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
    for (const e of events) {
      const ev = save.settings.dmg ? e : { ...e, n: undefined };
      const f = this.state.f[ev.p === 1 ? 1 : 0];
      const col = fighterDef(f!.char).color;
      fx.event(ev, col, f!.face);
      if (ev.type === 'swing') audio.play('attack');
      else if (ev.type === 'hit' || ev.type === 'big') { audio.play('hit'); if (ev.p === 0) buzz(ev.type === 'big' ? 70 : 30); }
      else if (ev.type === 'jump') audio.play('jump');
      else if (ev.type === 'land') audio.play('land');
      else if (ev.type === 'dash') audio.play('dash');
      else if (ev.type === 'special') audio.play('special');
      else if (ev.type === 'shot') audio.play('attack');
      else if (ev.type === 'block') audio.play('block');
      else if (ev.type === 'perfect') { audio.play('perfect'); if (ev.p === 0) { buzz(40); this.perfects++; } }
      else if (ev.type === 'counter') { audio.play('perfect'); if (ev.p === 0) { this.counters++; addStat('counters', 1); } }
      else if (ev.type === 'break') { audio.play('break'); if (ev.p === 0) buzz(60); }
      else if (ev.type === 'throw' || ev.type === 'grab') audio.play('grab');
      else if (ev.type === 'ult') { audio.play('ult'); addStat('ults', 1); }
      else if (ev.type === 'combo') audio.play('combo');
      else if (ev.type === 'ko') audio.play(ev.p === 0 ? 'lose' : 'win');
    }
  }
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
  draw(c: CanvasRenderingContext2D): void {
    renderArena(c, this.state, c.canvas.width, c.canvas.height, this.time, 0, this.style, this.view,
      { kits: [this.char, this.rivalChar(this.style)], weapons: [this.weapon, this.rivalWeapon(this.style)], arena: this.arenaId, platforms: arenaDef(this.arenaId).platforms });
  }

  finish(): ArenaResult {
    const won = this.state.winner === 0, f = this.state.f[0]!;
    const combo = Math.max(f.bestCombo, this.state.f[1]!.hp <= 0 ? f.bestCombo : 0);
    const coins = won ? DIFF_COINS[DIFFS.indexOf(this.diff)]! + combo * 2 : 15;
    addStat(won ? 'arenaWins' : 'arenaLosses', 1);
    maxStat('bestCombo', combo);
    addStat('perfects', this.perfects);
    if (won) save.spins = Math.min(5, save.spins + 1);
    const fresh = checkTrials({ won, bestCombo: combo, perfects: this.perfects, counters: this.counters, diff: this.diff, hpLeft: f.hp, ults: f.ult }, save.trialsWon, (c) => { save.coins += c; });
    save.coins += coins;
    persist();
    this.over = true;
    if (fresh.length) addStat('trials', fresh.length);
    return { won, coins, bestCombo: combo, wins: this.state.f[0]!.wins, losses: this.state.f[1]!.wins, diff: this.diff, trials: fresh.map((id) => TRIAL_NAME(id)) };
  }
  get finished(): boolean { return this.over; }
}

/** All sound is synthesised at runtime with WebAudio: original, and no files to go missing.
 *  Combat kit has its own voices: punch, kick, heavy, block, perfect, break, grab, ultimate, combo. */
import { save } from './save.js';
export type Sfx = 'jump' | 'land' | 'attack' | 'kick' | 'heavy' | 'hit' | 'hurt' | 'coin' | 'click' | 'dash' | 'special'
  | 'win' | 'lose' | 'boss' | 'block' | 'perfect' | 'break' | 'grab' | 'ult' | 'combo' | 'ready'
  | 'cyber' | 'inferno' | 'void' | 'quake' | 'bow' | 'frost' | 'toxic' | 'plasma';
const SOUNDS: Record<Sfx, [OscillatorType, number, number, number]> = { // wave, from Hz, to Hz, seconds
  jump: ['square', 260, 520, 0.12], land: ['sine', 140, 70, 0.08], attack: ['sawtooth', 520, 160, 0.1], hit: ['square', 200, 60, 0.12],
  hurt: ['sawtooth', 300, 80, 0.3], coin: ['square', 990, 1480, 0.09], click: ['triangle', 600, 900, 0.06], dash: ['sine', 700, 200, 0.18],
  special: ['sawtooth', 120, 900, 0.45], win: ['triangle', 440, 1320, 0.6], lose: ['triangle', 330, 90, 0.8], boss: ['sawtooth', 70, 45, 0.9],
  kick: ['sawtooth', 330, 110, 0.14], heavy: ['square', 150, 42, 0.28], block: ['sine', 820, 240, 0.08],
  perfect: ['triangle', 1180, 1760, 0.16], break: ['square', 180, 46, 0.24], grab: ['sawtooth', 220, 640, 0.12],
  ult: ['sawtooth', 90, 980, 0.5], combo: ['square', 660, 990, 0.09], ready: ['triangle', 880, 1320, 0.2],
  cyber: ['triangle', 940, 220, 0.12], inferno: ['sawtooth', 180, 58, 0.3], void: ['sine', 160, 680, 0.28],
  quake: ['square', 95, 38, 0.36], bow: ['triangle', 760, 1200, 0.16], frost: ['sine', 880, 240, 0.26],
  toxic: ['sawtooth', 260, 130, 0.18], plasma: ['square', 220, 1180, 0.32],
};
class Audio {
  ctx: AudioContext | null = null;
  private timer = 0;
  private step = 0;
  private root = 110;
  played = 0;
  /** Must be called from a user gesture (browser autoplay rules). */
  unlock(): void {
    if (!this.ctx) { try { this.ctx = new AudioContext(); } catch { return; } }
    void this.ctx.resume();
    if (!this.timer) this.timer = window.setInterval(() => this.tick(), 220);
  }
  private tone(type: OscillatorType, from: number, to: number, dur: number, vol: number): void {
    const c = this.ctx;
    if (!c || c.state !== 'running' || vol <= 0.001) return;
    const o = c.createOscillator(), g = c.createGain(), t = c.currentTime;
    o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur);
    o.onended = () => { o.disconnect(); g.disconnect(); };
    this.played++;
  }
  play(s: Sfx): void { const [w, a, b, d] = SOUNDS[s]; this.tone(w, a, b, d, 0.18 * save.settings.master * save.settings.sfx); }
  /** Each world gets its own key. */
  setTheme(world: number): void { this.root = [130.8, 98, 87.3, 116.5, 103.8, 146.8, 123.5, 82.4][world] ?? 110; }
  private tick(): void {
    const v = save.settings.master * save.settings.music;
    const s = this.step++ % 16;
    const bass = [0, 0, 7, 0, 3, 0, 7, 10, 0, 0, 7, 0, 5, 3, 2, -2][s]!;
    const note = (n: number) => this.root * Math.pow(2, n / 12);
    this.tone('triangle', note(bass), note(bass), 0.2, 0.09 * v);
    if (s % 4 === 2) this.tone('square', note(bass + 24), note(bass + 24), 0.12, 0.025 * v);
    if (s % 8 === 0) this.tone('sine', 120, 40, 0.15, 0.2 * v);
  }
  suspend(): void { void this.ctx?.suspend(); }
  resume(): void { void this.ctx?.resume(); }
}
export const audio = new Audio();
export const weaponSound = (id: string, fallback: Sfx = 'attack'): Sfx => ({
  cyberkatana: 'cyber', infernoblade: 'inferno', voidreaper: 'void', quakehammer: 'quake',
  pulsebow: 'bow', frostspear: 'frost', toxicclaws: 'toxic', plasmacannon: 'plasma',
}[id] as Sfx | undefined) ?? fallback;
export function buzz(ms: number): void { if (save.settings.vibrate && 'vibrate' in navigator) { try { navigator.vibrate(ms); } catch { /* unsupported */ } } }

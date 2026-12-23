/** Unified keyboard + multi-touch input. `pressed` is true for one simulation step.
 *  Combat kit: punch, kick, heavy, block, ult, grab join the platformer actions. */
export type Action = 'left' | 'right' | 'jump' | 'attack' | 'special' | 'interact' | 'down'
  | 'punch' | 'kick' | 'heavy' | 'block' | 'ult' | 'grab';
const KEYS: Record<string, Action> = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'jump', KeyW: 'jump', Space: 'jump',
  KeyJ: 'attack', KeyX: 'attack', KeyK: 'kick', KeyC: 'special', KeyL: 'heavy', KeyU: 'ult', KeyG: 'grab', KeyB: 'block',
  KeyE: 'interact', ArrowDown: 'down', KeyS: 'down',
};
class Input {
  private keys = new Set<Action>();
  private pointers = new Map<number, Action>();
  private queued = new Set<Action>();
  private now = new Set<Action>();
  held(a: Action): boolean { if (this.keys.has(a)) return true; for (const v of this.pointers.values()) if (v === a) return true; return false; }
  pressed(a: Action): boolean { return this.now.has(a); }
  /** Call once per simulation step. */
  step(): void { this.now = this.queued; this.queued = new Set(); }
  press(a: Action): void { this.queued.add(a); }
  clear(): void { this.keys.clear(); this.pointers.clear(); this.queued.clear(); this.now.clear(); }
  attach(touchRoot: HTMLElement): void {
    addEventListener('keydown', (e) => { const a = KEYS[e.code]; if (!a) return; e.preventDefault(); if (!e.repeat) this.queued.add(a); this.keys.add(a); });
    addEventListener('keyup', (e) => { const a = KEYS[e.code]; if (a) this.keys.delete(a); });
    addEventListener('blur', () => this.clear());
    const at = (e: PointerEvent): Action | undefined =>
      (document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-action]') as HTMLElement | null)?.dataset['action'] as Action | undefined;
    const set = (e: PointerEvent) => {
      const a = at(e), prev = this.pointers.get(e.pointerId);
      if (a === prev) return;
      if (a) { this.pointers.set(e.pointerId, a); this.queued.add(a); } else this.pointers.delete(e.pointerId);
    };
    touchRoot.addEventListener('pointerdown', (e) => {
      if (!at(e)) return;
      e.preventDefault();
      (e.target as Element).releasePointerCapture?.(e.pointerId); // lets a thumb slide between buttons
      set(e);
    });
    addEventListener('pointermove', (e) => { if (this.pointers.has(e.pointerId)) set(e); });
    for (const t of ['pointerup', 'pointercancel']) addEventListener(t, (e) => this.pointers.delete((e as PointerEvent).pointerId));
  }
}
export const input = new Input();

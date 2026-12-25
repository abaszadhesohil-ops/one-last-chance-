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
  private sticks = new Map<number, { root: HTMLElement; cx: number; cy: number; radius: number; dir: number; down: boolean }>();
  private queued = new Set<Action>();
  private now = new Set<Action>();
  sensitivity = 1;
  held(a: Action): boolean {
    if (this.keys.has(a)) return true;
    for (const v of this.pointers.values()) if (v === a) return true;
    for (const s of this.sticks.values()) if ((a === 'left' && s.dir < 0) || (a === 'right' && s.dir > 0) || (a === 'down' && s.down)) return true;
    return false;
  }
  pressed(a: Action): boolean { return this.now.has(a); }
  /** Call once per simulation step. */
  step(): void { this.now = this.queued; this.queued = new Set(); }
  press(a: Action): void { this.queued.add(a); }
  clear(): void {
    this.keys.clear(); this.pointers.clear(); this.queued.clear(); this.now.clear();
    for (const s of this.sticks.values()) {
      const knob = s.root.querySelector<HTMLElement>('.stick-knob');
      if (knob) knob.style.transform = '';
    }
    this.sticks.clear();
  }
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
    const updateStick = (e: PointerEvent, s: { root: HTMLElement; cx: number; cy: number; radius: number; dir: number; down: boolean }) => {
      const dx = Math.max(-1, Math.min(1, (e.clientX - s.cx) / s.radius));
      const dy = Math.max(-1, Math.min(1, (e.clientY - s.cy) / s.radius));
      const deadzone = 0.24 / Math.max(0.6, Math.min(1.6, this.sensitivity));
      s.dir = Math.abs(dx) >= deadzone ? Math.sign(dx) : 0;
      const down = dy > deadzone;
      if (down && !s.down) this.queued.add('down');
      s.down = down;
      const knob = s.root.querySelector<HTMLElement>('.stick-knob');
      if (knob) knob.style.transform = `translate(${dx * s.radius}px,${dy * s.radius}px)`;
    };
    touchRoot.addEventListener('pointerdown', (e) => {
      const stick = (e.target as HTMLElement).closest<HTMLElement>('[data-stick]');
      if (stick && touchRoot.contains(stick)) {
        e.preventDefault();
        const r = stick.getBoundingClientRect(), radius = Math.min(r.width, r.height) * 0.3;
        const state = { root: stick, cx: r.left + r.width / 2, cy: r.top + r.height / 2, radius, dir: 0, down: false };
        this.sticks.set(e.pointerId, state);
        updateStick(e, state);
        touchRoot.setPointerCapture?.(e.pointerId);
        return;
      }
      if (!at(e)) return;
      e.preventDefault();
      (e.target as Element).releasePointerCapture?.(e.pointerId); // lets a thumb slide between buttons
      set(e);
    });
    addEventListener('pointermove', (e) => {
      const s = this.sticks.get(e.pointerId);
      if (s) updateStick(e, s);
      else if (this.pointers.has(e.pointerId)) set(e);
    });
    const release = (e: Event) => {
      const id = (e as PointerEvent).pointerId, s = this.sticks.get(id);
      if (s) {
        s.dir = 0; s.down = false;
        const knob = s.root.querySelector<HTMLElement>('.stick-knob');
        if (knob) knob.style.transform = '';
        this.sticks.delete(id);
      }
      this.pointers.delete(id);
    };
    for (const t of ['pointerup', 'pointercancel']) addEventListener(t, release);
  }
}
export const input = new Input();

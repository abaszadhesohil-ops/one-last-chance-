## ONE LAST CHANCE — Milestone 3

Anime stickman fighting game (Canvas 2D + TypeScript, Capacitor 7 → Android).

**M3** overhauls the M2 build: it first repairs the broken merge on `main`, then adds:

- **UI/UX overhaul** — brushed-metal design system, screen transitions, reward animations; new Lucky Wheel, Duel Loadout (kits / arena weapons / arenas), LAN Lobby, Mystery Archive and Tournament screens.
- **Animation** — pose-target interpolation (`drawHeroBlend`), attack anticipation → strike → follow-through matched to real active windows, kit-colored procedural fighters.
- **Combat** — per-kind projectile visuals (beams, flames, crescents, spears), parry/counter, guard break, named combos, hit-stop and ultimate freeze.
- **Bosses** — ZERO PRIME Phase III with telegraphed arena-wide patterns; **BOSS RUSH** mode (all 8 bosses, kills heal).
- **Puzzles & story** — three-seal puzzle objective (mural → order → gate) on the later worlds, plus the Mystery Archive fragments.
- **LAN** — complete lobby (picks, READY, loading handshake) with room discovery; verified with a two-tab browser duel.
- **Economy** — crypto-fair Lucky Wheel (daily spin, tokens, duplicate→coins, history), Combat Trials, Tournament ladder.
- **Performance** — `fxq` setting now scales weather/particles/bursts for weak devices (Galaxy A13 target).

### Building the sprite asset modules
`src/assets/char-*.ts` are generated from the 24 MB source package:

```
python3 scripts/convert_sprites.py <extracted-BATCH_1_V4>/characters src/assets
```

Without the modules the game still runs (procedural fallback in the arena). See `docs/MILESTONE-3.md` for the verified change report and honest limitations.

### Test & build

```
npm test              # 64 node tests (all 32 story levels solvable incl. puzzle levels)
npm run test:browser  # Playwright: UI walkthrough + two-tab LAN duel
npm run test:visual   # screenshot sweep of the new screens
npm run build         # type-check (strict) + compile to www/
```

## ONE LAST CHANCE — Milestone 2

Anime stickman fighting game (Canvas 2D + TypeScript, Capacitor 7 → Android).

**M2** integrates the two supplied asset packages and overhauls combat:

- **BATCH_1_V4 sprite fighters** (volt / ember / frost / wraith): 124 body+VFX sheets as lazy dynamic-import WebP modules, with the package's AnimationPlayer ported to `src/game/sprites.ts`. All 16 ability sheets are used (ULT / special / dash per fighter).
- **Kinetic Anime Combat System UI** (from the Stitch package): obsidian surfaces, elemental accents (ember `#FF544C`, frost `#49D7F4`, volt `#FFBA38`, wraith `#B388FF`), Exo 2 / Commissioner / Spline Sans Mono — applied to every screen incl. the combat HUD.
- **Arsenal**: 6 weapons (sword / axe / fire sword / electric sword / laser gun / energy blade) with unique heavy attacks, abilities and projectiles.
- **LAN v3**: automatic room discovery with room names (no IP entry), lobby with fighter/weapon/arena selection, READY flow, sprite loading handshake, protocol v3 validation.
- **8 arenas** with distinct palettes, weather, props and platform layouts the simulation uses.
- **Lucky Wheel** (crypto-fair, daily spin + tokens, history) and **6 Combat Trials** validated against real match stats.

### Building the sprite asset modules
`src/assets/char-*.ts` are generated (not hand-written) from the 24 MB source package:

```
python3 scripts/convert_sprites.py <extracted-BATCH_1_V4>/characters src/assets
```

Without the modules the game still runs (procedural fallback in the arena). See `docs/M2-ASSET-PLAN.md` and `docs/MILESTONE-2.md` for the full integration plan, test report and honest limitations list.

### Test & build

```
npm test        # 77 node tests (M1 regression + M2)
npm run test:browser   # Playwright: full UI walkthrough + two-tab LAN duel
npm run build   # type-check + compile to www/
```

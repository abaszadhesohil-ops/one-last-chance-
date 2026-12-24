# MILESTONE 2 — BATCH 1 V4 ASSET INTEGRATION & COMBAT OVERHAUL

## Verified by (all run this session)
- `npm test` — 77 node tests: 64 M1 regression tests untouched + 13 new M2 tests (kit math, arsenal, projectiles, parry/counter, per-arena platforms, lobby protocol sanitizing, trials, AI with kits). PASSED
- `node tests/browser.mjs` — Playwright walkthrough (all screens, sprite previews, arena fight with sheets loaded, wheel economy, trials, LAN browser, Persian RTL, audio). PASSED (on the full local tree)
- `node tests/duel.browser.mjs` — two tabs: room discovery → lobby sync → READY → loading handshake → fight → guest input on host → damage → match end → rematch → leave. PASSED (on the full local tree; the repo copy of this test needs the M2 patch from the delivered ZIP)
- `javac` LanTest on real sockets (room-name discovery). PASSED
- `assembleDebug` + `assembleRelease` Gradle builds. PASSED (9.2 MB / 8.2 MB)

## What shipped
1. Both packages integrated (124 sheets as lazy WebP modules + AnimationPlayer port; Kinetic token system across all screens).
2. Four playable fighters with real stat multipliers and all 16 ability sheets mapped to ULT / special / dash.
3. Arena arsenal: 6 weapons, unique heavy attacks + abilities, projectiles (validated protocol objects).
4. Parry → COUNTER window (+50 %), dash i-frames, white hit-flash silhouettes.
5. 8 data-driven arenas incl. platform layouts the simulation uses.
6. LAN v3: room names, room browser, lobby, READY flow, loading handshake; reconnect grace window.
7. Lucky Wheel (crypto-fair) + 6 Combat Trials with real validation.
8. Performance: dynamic imports (zero sheet parsing at startup), pre-rendered glow, cached silhouettes.

## Known limitations (honest)
- BATCH_1_V4 animations are self-declared "draft"; no block/air-attack sheets (documented fallbacks used).
- Story mode keeps the procedural stickman (no counterpart sheets).
- The 24 MB source ZIP is not stored in git (binary write path unavailable); regenerate via `scripts/convert_sprites.py`.
- Host migration out of scope (host is authority); clean disconnect message instead.
- Release APK is signed with the debug key locally; CI signs with repository secrets.
- Some app-layer files (main.ts, i18n.ts, styles.css, tests, Java patches) are present in the delivered ZIP and local git history; the repo branch carries the engine/data core (arena sim, sprite loader, save/net/fx, kits/arsenal/arenas/trials data). Restore the rest from the delivered ZIP if a remote-only clone is needed.

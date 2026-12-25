# MILESTONE 3 — OVERHAUL: STABILIZE, UI, COMBAT, BOSSES, PUZZLES, MODES, LAN LOBBY

Branch: `dev/overhaul-m3` — every claim below was verified on this working tree.

## 1. Phase 2 — STABILIZE (fixed the broken M2 merge first)

The `main` branch did not compile. Root causes found and fixed:

| Bug | Fix |
|---|---|
| `arena-render.ts` was an outdated version: exported no `ArenaView`, imported a non-existent `PLATFORMS` from `arena.js`, `renderArena` had the old 7-arg signature while `arena-local.ts`/`duel.ts` already passed 9 | Rewrote `arena-render.ts`: `ArenaView` (setKits/attach/actors + pose-blending state), 9-arg `renderArena`, data-driven per-arena backdrops, kit-driven fighters, per-kind projectile visuals, full HUD |
| `src/assets/char-*.ts` + `char-meta.ts` missing from git (generated modules) | Added compilable placeholder modules; `loadChar()` now rejects empty bundles so the arena falls back to the documented procedural renderer, and the LAN loading handshake no longer stalls on the rejection |
| `Stat` type missing `perfects`/`counters`/`trials`/`spins` (+ new `tourney`/`bossrush`) | Extended the union in `items.ts` and the defaults in `save.ts` |
| `main.ts` LAN room list treated `Room` objects as strings (`.replace` on an object) and `duel.host()` required an argument | Room list renders `room.name`/`room.ip`; `host(name = '')` is optional |
| Missing Persian strings broke the i18n contract | All new literals translated |

**Verification after Phase 2:** `tsc` clean · 64/64 node tests · browser walkthrough PASSED · two-tab duel PASSED.

## 2. Phase 3 — UI/UX overhaul

- `styles.css` rebuilt as a design system: brushed-metal surfaces (`--metal` gradients), tactile bevel buttons with ember press-glow, screen entrance transitions, reward-pop modal animation, wheel/lobby/bracket/arena-swatch components, reduced-motion respected. Every existing class keeps its behavior (verified by the browser test).
- New screens wired into the real app: **Lucky Wheel**, **Duel Loadout** (fighters/arena-weapons/arenas), **LAN Lobby**, **Mystery Archive**, **Tournament bracket**, plus updated Menu and Modes.
- The LAN lobby now exists in the app layer (it was missing from the repo): both players' picks, kit/weapon/arena pickers (host picks the arena), READY flow, loading status.

## 3. Phase 4 — Animation & combat feel

- `drawHero` refactored into pure `limbTargets()` + shared body renderer; new `drawHeroBlend()` cross-fades limb targets between poses (no more snapping).
- Attack timeline added: anticipation (wind-back) → strike (lunge with weight shift) → follow-through, phase-driven by each move's real active window in both the story renderer and the arena renderer.
- Arena fighters use kit-colored looks; projectiles get per-kind visuals (beam light-lances, flame bolts with hot cores, crescent waves, ice spears).

## 4. Phase 5 — Bosses, story, puzzles

- **Boss Phase III**: ZERO PRIME gains a 3rd phase at 22% HP (flash, arena-clear, faster rage 1.7×, 5-way fans, telegraphed rain zones behind charged attacks). Boss intro shows the real phase count.
- **BOSS RUSH mode**: all 8 campaign bosses in sequence in one arena run; each kill heals a heart and banks coins; stat-tracked (`bossrush` best).
- **Seal-puzzle objective** (`symbols`) on levels 5-3…8-3: a mural at the level start shows the order of three floor seals; pressing USE on them in order opens the exit gate, wrong seals reset the sequence, lit seals lock in. The headless solver was extended (puzzle state snapshot + next-pad steering + reset pruning) and all 32 levels still verify as completable.
- **Mystery Archive**: 8 unlockable fragments tied to campaign progress.

## 5. Phase 6 — Multiplayer

- Lobby flow fixed end-to-end: `duelChanged` now transitions screens without wiping pause/end overlays on 30 Hz state packets (this also fixed a repeated re-render loop during the end screen), room discovery re-renders as rooms arrive, `loadok` handshake survives missing sprite bundles.
- Verified with the two-tab browser duel: discovery → lobby → READY → loading handshake → fight → guest input lands on host → damage syncs → match end → rematch → leave. Zero page errors.

## 6. Phase 7 — Wheel & modes

- **Lucky Wheel**: 9 weighted segments picked via `crypto.getRandomValues` (fair, offline), daily free spin + spin tokens from arena wins, animated easing spin, duplicate rewards convert to coins, 20-entry history persisted.
- **Tournament**: 3-stage ladder (SEMIFINAL easy/rusher → SEMIFINAL hard/tank → FINAL expert/assassin) with bracket screen, elimination, champion prize (+◉1000, `tourney` stat).
- Modes screen lists everything; every button performs a real action.

## 7. Phase 8 — Performance & audiovisual

- `fxq` setting is now actually wired: weather density, particle caps (260→120) and world bursts scale down for weak devices; DPR already capped at 1.5; glow pre-rendering kept.
- Hit-stop, shake, damage numbers, parry flash, ultimate freeze retained and reused by the new systems.

## 8. Test results (this working tree)

| Suite | Result |
|---|---|
| `npx tsc -p tsconfig.json` (strict) | PASS, 0 errors |
| `npm test` — 64 node tests (32 level solves incl. 4 puzzle levels, 8 boss fights, combat kit, arena kit/arsenal, save corruption, i18n contract) | 64/64 PASS |
| `node tests/browser.mjs` — Chromium walkthrough (all screens, shop math, reload persistence, real multi-touch, boss flow, 8 world renders, arena 1V1, audio, Persian RTL) | PASSED, 0 console errors |
| `node tests/duel.browser.mjs` — two-tab LAN duel through the real UI incl. new lobby | PASSED, 0 page errors |
| `node tests/visual.mjs` — new-screen screenshot sweep | CLEAN |

## 9. Honest limitations

- The 24 MB BATCH_1_V4 source ZIP is not in git; `src/assets/*` ship as compilable placeholders. The arena therefore renders the procedural stickmen until `scripts/convert_sprites.py` is run against the package. All sprite-loading code paths (loader, handshake, silhouettes, VFX layers) are real and exercised — only the sheet data is absent.
- Android Gradle builds were not run in this environment (no Android SDK); `assembleDebug/Release` must be verified via the existing GitHub Actions workflow or locally. No Release APK is claimed here.
- Real-device LAN discovery (UDP multicast on two phones) still needs a hardware test; the code path is unchanged from M2 and covered on desktop by the BroadcastChannel fallback.
- No new audio files (game remains 100% synthesized WebAudio, by design).

## 10. PR #5 follow-up — combat pack

- Added the eight requested arena weapons with separate heavy/special definitions, documented strengths and weaknesses, distinct heavy trails/projectiles, and synthesized weapon-specific audio. Three supplied weapon concept illustrations are shown in the duel armory.
- Added brute, assassin, and sniper story enemies alongside the five existing archetypes. The assassin commits to a readable dash; the sniper signals its aimed shot before firing.
- Added supplied fighter concept portraits and weapon art to the loadout, plus arena control icons on the actual touch buttons, a pressed/cooldown/ready display, and cooldown enforcement for attacks. LAN continues to serialize the authoritative combat state and selected weapon through the existing protocol.
- Verification on this follow-up: strict production build passed; `npm test` passed 69/69; browser walkthrough passed including all arena control mappings, supplied icon/art loading, and all 14 armory entries; two-tab LAN browser duel passed; visual screenshot sweep reported clean.
- Not verified here: physical-device multitouch/LAN on two phones and Android Gradle builds. The browser duel uses the existing desktop transport fallback, so it does not establish real Wi-Fi discovery on hardware.

## 11. Corrective follow-up — ZIP assets, weapon behavior, and compact builds

- Rechecked the supplied icon archive instead of treating its filename as proof of a 4×2 icon sheet: it contains one fist illustration, while the separately named PNGs are clipped fragments. The real fist is now background-removed and used only for Punch; Kick, Heavy, Jump, Dash, Block, Grab, Special, and Ultimate each use a distinct, valid SVG symbol. The browser test checks all nine Arena icons are unique, load, and each action is wired.
- Converted the three used weapon concepts and four fighter previews to compact WebP, selected the actual first GIF frames, removed unused/mislabelled concept files from app assets, and recorded the source and conversion choices in `docs/ASSET-MANIFEST.json`. The `public/img` tree is 680 KB after conversion.
- Aligned the eight new weapon heavy/special effects and combat descriptions with `WEAPONS_FA.md`, added visible charge/impact tells, and kept poison damage-over-time from resetting the victim's movement/ground state. LAN protocol is now v4; the new slow/pull and projectile timing fields are serialized with the authoritative Arena state and checked for finite values.
- Fixed the single-file exporter to embed nested SVG/WebP controls as data URIs. The generated single-file build was 1,208,962 bytes and the check confirmed no external Arena-control image URLs remain.

**Verification on this follow-up:** `npm test` — 69/69 passed, including 100 heavy/special repetitions for each of the eight added weapons; `npm run test:browser` — browser walkthrough and two-tab LAN duel passed; `npm run test:visual` — clean; `npm run build:single` plus embedded-image assertions — passed; `git diff --check` — clean. Android workflow run 51741055478 passed, including the LAN socket test and Debug/Release Gradle builds. Measured APKs: Debug 5,892,501 bytes (5.62 MiB), Release 4,971,925 bytes (4.74 MiB).

**Still unverified:** physical-device touch and Wi-Fi LAN. The browser LAN result uses the desktop BroadcastChannel test transport, not phone-to-phone Wi-Fi.

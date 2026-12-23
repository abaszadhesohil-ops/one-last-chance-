# ONE LAST CHANCE

A landscape 2D stickman action platformer in TypeScript, built from the Google Stitch designs (see `DESIGN.md`).

## Run it
Needs Node 20+.

    npm install
    npm run dev        # http://localhost:5173

`npm run build:single` packs everything into one HTML file.

## Controls
| Action | Touch (story) | Keyboard |
|---|---|---|
| Move (walk, then run) | ◀ ▶ | A/D or arrows |
| Jump / double jump / wall jump | ▲ | Space, W |
| Slide (while moving), dodge (still or mid-air) | ▼ | S |
| Attack | ⚔ | J |
| Special ability | ✦ | K* |
| Pull lever | USE | E |
| Pause | Ⅱ | Esc, P |

*Story keyboard unchanged; the arena uses the fighting kit below.

### Arena fighting kit (ARENA 1V1 + LAN)
| Action | Touch | Keyboard | Notes |
|---|---|---|---|
| Punch | ⚔ | J | fast, chains into combos |
| Kick | K | K | longer reach |
| Heavy | H | L | breaks the guard |
| Block (hold) | B | B | perfect timing stuns the attacker |
| Grab | G | G | beats any block |
| Dash | » | S | brief invulnerability |
| Special | ✦ | C | costs full energy |
| Ultimate | ★ | U | needs the gold bar; blockable or dodgeable |

## What is in the game
- Story: 8 worlds x 4 levels. Objectives: exit, data shards, lever or hunt, boss. One hidden gem per non-boss level.
- 8 bosses with different move sets and a second phase; ZERO PRIME is the last.
- **ARENA 1V1 vs the AI**: four difficulties (EASY/NORMAL/HARD/EXPERT) and four styles (RUSHER/TANK/ASSASSIN/TECH); no cheating — the AI reads only the public state. Coins and stats as rewards.
- Endless, Survival and 4 Challenges.
- LAN duels with the full fighting kit (protocol v2).
- 5 skins, 5 weapons, 3 special abilities, 5 upgrades, 14 achievements, 3 daily missions.
- Versioned local save with fallback for damaged data.

## LAN arena
Two phones on the same Wi-Fi or hotspot: one taps HOST, the other SEARCH (or types the host's address).
The host runs the fight (`src/game/arena.ts`); the guest sends button presses. **Protocol v2** (the full combat kit);
phones with different protocol versions cannot connect. TCP 47777, discovery on UDP 47778.
The Android side is in `native/android/`. In a browser, two tabs can play each other (testing only).
Publishing checklist (Persian): `docs/BAZAAR.md`.

## Layout
    src/data/       worlds, bosses, items
    src/game/       level.ts, world.ts, render.ts, arena.ts (duel sim), ai.ts (4 difficulties), arena-render.ts, fx.ts, textures.ts
    src/services/   save, audio (synthesised), input, net
    src/arena-local.ts  ARENA 1V1 runner (player vs AI)
    src/duel.ts     LAN lobby + protocol v2
    src/main.ts     screens, HUD, loop
    public/         HTML, CSS, artwork from the Stitch exports
    tests/          sim.test.mjs (gameplay), arena.test.mjs (combat), browser.mjs + duel.browser.mjs (UI, Playwright)

## Testing
    npm test
    npm run test:browser   # needs: npm i -g playwright && npx playwright install chromium

The level test finds a damage-free route through all 32 levels with enemies removed. The boss tests make the hero
invulnerable. So they show that levels and fights can be finished, not that difficulty is well balanced.

## Android APK
**GitHub (easiest):** push this folder to a repository (branch `main`). Open Actions → "Android APK" and download the
`one-last-chance-debug-apk` artifact.

**Locally** (Android Studio, JDK 21):

    npm install
    npm run android:add
    cd android && ./gradlew assembleDebug    # app/build/outputs/apk/debug/app-debug.apk

After code changes run `npm run android:sync`.

**Signed release:** create a keystore with `keytool -genkeypair -v -keystore release.keystore -alias olc -keyalg RSA -keysize 2048 -validity 10000`,
then add repository secrets `ANDROID_KEYSTORE_BASE64` (`base64 -w0 release.keystore`), `ANDROID_KEYSTORE_PASSWORD`,
`ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`. Never commit the keystore.

## Differences from the brief
- **Engine:** a small custom Canvas 2D engine, not Phaser 3; `tsc` instead of Vite. Packages could not be installed where this was built.
- **Art:** backgrounds come from the Stitch exports (some cropped). Characters, enemies, bosses and objects are drawn in code, so there are no sprite atlases.
- **UI:** screens were rebuilt in CSS following the Stitch design system; they are not pixel copies.
- **Names:** world names follow the brief where the Stitch screens used different ones.

## Known limitations
- ARENA 1V1 and the combat kit are tested in simulation and Chromium, but **no APK has been tried on a physical Android device yet** (touch feel, frame rate, audio, vibration, back button). Build the debug APK from Actions and try it.
- The LAN arena has not been tried between two physical phones.
- The Exo 2 / Recursive fonts are not bundled; system fonts are used unless they are installed. Add WOFF2 files and `@font-face` to fix.
- Persian and English; the language is chosen on first launch and can be changed in Settings (`src/i18n.ts`).
- Levels are assembled from a shared set of segments, so they vary in order and mechanics but are not individually hand-designed.

## Roadmap (upgraded project)
- M1 ✅ master combat kit + ARENA 1V1 (see `docs/MILESTONE-1.md`, `docs/TEST-REPORT-M1.md`)
- M2 ⬜ new modes: Boss Rush, Tournament 16, Zombie, Training
- M3 ⬜ prize wheels + 20 new skins (25 total) + XP/level + skill tree
- M4 ⬜ UI polish per the Stitch system, profile page, CC0 menu/fight music
- M5 ⬜ optimization pass, device testing checklist, release signing guide

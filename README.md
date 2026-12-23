# ONE LAST CHANCE

A landscape 2D stickman action platformer in TypeScript, built from the Google Stitch designs (see `DESIGN.md`).

## Run it
Needs Node 20+.

    npm install
    npm run dev        # http://localhost:5173

`npm run build:single` packs everything into one HTML file.

## Controls
| Action | Touch | Keyboard |
|---|---|---|
| Move (walk, then run) | ◀ ▶ | A/D or arrows |
| Jump / double jump / wall jump | ▲ | Space, W |
| Slide (while moving), dodge (still or mid-air) | ▼ | S |
| Attack | ⚔ | J |
| Special ability | ✦ | K |
| Pull lever | USE | E |
| Pause | Ⅱ | Esc, P |

## What is in the game
- Story: 8 worlds x 4 levels. Objectives: exit, data shards, lever or hunt, boss. One hidden gem per non-boss level.
- 8 bosses with different move sets and a second phase; ZERO PRIME is the last.
- Endless, Survival and 4 Challenges.
- 5 skins, 5 weapons, 3 special abilities, 5 upgrades, 14 achievements, 3 daily missions.
- Versioned local save with fallback for damaged data.

## LAN arena
Two phones on the same Wi-Fi or hotspot: one taps HOST, the other SEARCH (or types the host's address).
The host runs the fight (`src/game/arena.ts`); the guest sends button presses. TCP 47777, discovery on UDP 47778.
The Android side is in `native/android/`. In a browser, two tabs can play each other (testing only).
Publishing checklist (Persian): `docs/BAZAAR.md`.

## Layout
    src/data/       worlds, bosses, items
    src/game/       level.ts, world.ts, render.ts, arena.ts (duel), fx.ts, textures.ts
    src/services/   save, audio (synthesised), input
    src/main.ts     screens, HUD, loop
    public/         HTML, CSS, artwork from the Stitch exports
    tests/          sim.test.mjs (gameplay), browser.mjs (UI, needs Playwright)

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
- No APK has been built yet, and nothing has been tried on a physical Android device (so: touch feel, frame rate, audio, vibration, back button).
- The Android workflow has not been run.
- The Exo 2 / Recursive fonts are not bundled; system fonts are used unless they are installed. Add WOFF2 files and `@font-face` to fix.
- Persian and English; the language is chosen on first launch and can be changed in Settings (`src/i18n.ts`).
- The LAN arena has not been tried between two physical phones.
- Levels are assembled from a shared set of segments, so they vary in order and mechanics but are not individually hand-designed.

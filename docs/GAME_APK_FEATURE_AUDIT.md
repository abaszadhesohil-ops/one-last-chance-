# GAME.apk feature audit and source integration

Compared on 2026-12-24:
- Reference build: user-provided GAME.apk
- Previous build: one-last-chance-debug.apk

## Confirmed additions in GAME.apk
- Local ARENA 1V1 mode against an AI opponent.
- Four difficulty levels: easy, normal, hard, expert.
- Four opponent styles: rusher, tank, assassin, tech.
- Arena setup screen, fight instructions, pause/resume, rematch, rival selection, and match result screen.
- Arena match loop is integrated with the existing HUD, input, audio, save/progress and app lifecycle.
- Settings include damage-number and full-effects toggles.
- Existing LAN arena, story, endless, survival and challenge entries remain present.

## Source status
The current main branch already contains the corresponding implementation in:
- src/main.ts
- src/arena-local.ts
- src/game/ai.ts
- src/game/arena.ts
- src/game/arena-render.ts
- src/data/fighters.ts
- src/data/arenas.ts
- src/data/trials.ts

The previous APKs did not include the ARENA 1V1 integration in the app shell, while GAME.apk does. The source implementation is already present on main, so rebuild Android APKs from the source; do not copy compiled APK internals into source or overwrite source with decompiled JavaScript.

## Verification limits
Static APK archive comparison only. No claim of device installation or live gameplay testing.

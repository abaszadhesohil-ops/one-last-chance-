# Kinetic Anime UI package integration

Source: `stitch_anime_fighter_complete_ui_redesign.zip` supplied with this task.

Applied to the live game stylesheet:
- Obsidian/gunmetal dark surfaces and metallic borders.
- Elemental accents: Ember #FF544C, Frost #49D7F4, Volt #FFBA38, Wraith #B388FF.
- Commissioner / Exo 2 / Spline Sans Mono font stacks with local fallbacks.
- 80ms press feedback, distinct combat-button accents, readable numeric HUD.

The supplied HTML screens are design references, not drop-in runtime components: they contain standalone markup and must be adapted to the existing screen renderer to avoid replacing working navigation and game state. This patch styles the existing screens and controls without discarding their handlers.

## Asset package status

The supplied 24 MB `pakc.zip` contains both source ZIPs. The UI source package is 26 KB compressed and the fighter source package is 24.75 MB compressed. The fighter ZIP's manifest explicitly labels Batch 1 V4 as `draft` and `productionReady: false`. The repository already contains `scripts/convert_sprites.py` and the lazy sprite actor integration, but `src/assets/char-*.ts` and `char-meta.ts` are generated outputs and are not present in the Git tree at the time of this patch.

The 24 MB binary package has not been uploaded to GitHub by this patch. GitHub's connected file-writing interface accepts UTF-8 text only for file updates; binary asset transfer requires a repository upload or an Actions artifact/source URL. Therefore this change does not claim the new sprite sheets are in the APK yet.

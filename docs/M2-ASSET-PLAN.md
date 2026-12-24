# M2 ASSET INTEGRATION PLAN — ONE LAST CHANCE

## Resource packages received
| Package | Content | Verdict |
|---|---|---|
| `ONE_LAST_CHANCE_BATCH_1_V4.zip` | 4 fighters (volt/ember/frost/wraith) × 16 body sprite sheets + VFX effect sheets (256×256 cells, pivot 128,240) + `animations.json` metadata (fps, frames, hitFrames, fx layer) + reference art + shared TS `AnimationPlayer` | Sprite sheets usable now (self-declared draft quality); the TS player ports cleanly to our engine |
| `stitch_anime_fighter_complete_ui_redesign.zip` | "Kinetic Anime Combat System" design tokens (obsidian `#111319` surfaces + ember `#FF544C` / frost `#49D7F4` / volt `#FFBA38` / wraith `#B388FF`; Exo 2 / Commissioner / Spline Sans Mono) + 4 HTML reference screens | No raster assets inside — a design spec. Integration = re-implementing tokens + screen layouts in the real UI (all screens) |

## Compatibility decisions (nothing silently dropped)
1. Sprite sheets re-encoded 256→128-px WebP cells (fighter renders ≈110 physical px on Galaxy A13) shipped as text data-URL modules — the repo's GitHub write path (authenticated MCP API) corrupts binary uploads. Total ≈3.8 MB, lazy-loaded per match via dynamic imports.
2. `reference/` art is artist reference, not a runtime asset — kept out of the bundle, documented here.
3. No block-pose sheet exists: block = idle sheet + crystal-wall guard overlay + glow ring.
4. No air-attack sheet exists: air attacks reuse `light_attack`.
5. Story mode keeps its procedural stickman (rope swing / wall slide / 8 boss shapes have no counterpart sheets); the arena (1V1 + LAN) is fully sprite-driven.

## Regenerating the asset modules
```
python3 scripts/convert_sprites.py <extracted-BATCH_1_V4>/characters [src/assets]
```
The 24 MB source ZIP is not stored in git; the script regenerates `src/assets/char-*.ts` deterministically. Without the modules the game still runs — the arena falls back to the procedural hero renderer.

## Ability sheet mapping (all 16 supplied ability sheets used)
| Character | ULT | Special | Dash |
|---|---|---|---|
| volt | storm_breaker | chain_lightning | flash_step |
| ember | phoenix_burst | flame_wave | flame_dash |
| frost | blizzard_prison | ice_spear | frost_slide |
| wraith | eclipse_field | void_slash | shadow_blink |

## Combat mapping
LIGHT → light_attack sheet. HEAVY → weapon attack (combo smash / flame wave / chain stab / laser beam / crescent wave). BLOCK → guard + parry → 0.6 s COUNTER window (+50%). DASH → mobility sheet + i-frames. SPECIAL → weapon ability (violet bar). ULT → signature sheet. GRAB → heavy variant + throw.

## LAN v3 (no manual codes)
Native `LanCore` broadcasts `OLC-ARENA-1|<room name>`; guests list rooms by name and join with one tap; manual IP stays as fallback. Lobby: fighter + weapon picks (host picks arena), READY sync, `loadok` sprite handshake before FIGHT. Protocol v3 with strict validation.

## Arenas (8)
Training, Dark, Fire, Ice, Electric, Futuristic, Underground, Final Boss — data-driven defs (palette, backdrop, weather, platform layouts) used by sim + renderer + lobby.

## Economy
Lucky Wheel (crypto-fair RNG, 9 weighted segments, daily free spin + tokens from arena wins, 20-entry history). Combat Trials: 6 objectives validated against real match stats.

## Builds
Same gameplay in DEBUG and RELEASE; sprites lazy-load with progress; glow pre-rendered; `shadowBlur` avoided (A13 4 GB target).

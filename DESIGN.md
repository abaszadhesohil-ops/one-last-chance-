---
name: "One Last Chance — Tactical Stickman UI"
description: "Dark cinematic mobile game UI system for ONE LAST CHANCE, pairing deep midnight navy surfaces with electric blue, violet, crimson scarf-red, and golden yellow action accents."
---

## Overview

**ONE LAST CHANCE** is a 2D action-platformer for Android mobile (Godot 4.x) starring a black stickman hero with a flowing crimson scarf. The UI evokes a high-contrast, cinematic neo-noir arcade atmosphere: deep midnight navy/obsidian panels with crisp electric-blue rim highlights, tactile beveled golden-yellow primary CTAs, and high-legibility white typography designed for instant thumb recognition in landscape gameplay.

- **Style:** High-Contrast / Bold Arcade Cinema with tactile beveled action controls and layered atmospheric backdrops.
- **Audience:** Mobile action-platformer players on Android (landscape gameplay, responsive menus).
- **Theme Polarity:** Dark-first cinematic UI (`<html class="dark">`). Never use pure `#000000` for text-bearing surfaces; use deep midnight navy (`#0E1323`–`#1A1F30`) so light text stays crisp without halation.

## Colors

The palette anchors on deep midnight navy surfaces (`#0E1323`) illuminated by **Electric Blue** (`#0071F4` / `#4F8EFF`), **Violet Pulse** (`#8D4FFF`), **Scarf Red** (`#DE3730`), and **Gold Coin** (`#F8BE00`) for primary Play/Next/Buy actions and rewards.

- **Primary (Electric Blue):** Frame highlights, active tabs, navigation focus, and shield/energy indicators.
- **Secondary (Violet Pulse):** Special abilities, boss aura, upgrade tiers, and mystic biomes.
- **Tertiary (Gold Coin):** Primary Play/Buy/Next CTAs, 3-star ratings, and coin rewards.
- **Scarf Red & Danger:** Hero signature accent, health hearts, boss rage, and Retry/Game Over states.

```yaml
colors:
  electric-blue: "#0066DB"
  violet-pulse: "#8D4FFF"
  gold-coin: "#F8BE00"
  scarf-red: "#CC2924"
  success: "#16A34A"
  on-success: "#272727"
  warning: "#D97706"
  on-warning: "#2A2A2A"
  light:
    primary: "#0057C0"
    on-primary: "#FFFFFF"
    primary-container: "#006FEF"
    on-primary-container: "#FEFCFF"
    secondary: "#712AE2"
    on-secondary: "#FFFFFF"
    secondary-container: "#8A4CFC"
    on-secondary-container: "#FFFBFF"
    tertiary: "#755800"
    on-tertiary: "#FFFFFF"
    tertiary-container: "#936F00"
    on-tertiary-container: "#FFFBFF"
    error: "#BA1A1A"
    on-error: "#FFFFFF"
    error-container: "#FFDAD6"
    on-error-container: "#93000A"
    background: "#FAF8FF"
    on-background: "#161B2B"
    surface: "#FAF8FF"
    surface-dim: "#D5D9F0"
    surface-bright: "#FAF8FF"
    surface-container-lowest: "#FFFFFF"
    surface-container-low: "#F3F3FF"
    surface-container: "#EBEDFF"
    surface-container-high: "#E3E7FE"
    surface-container-highest: "#DEE1F9"
    on-surface: "#161B2B"
    surface-variant: "#DDE2F3"
    on-surface-variant: "#414754"
    outline: "#727786"
    outline-variant: "#C1C6D7"
    inverse-surface: "#2B3041"
    inverse-on-surface: "#EFF0FF"
    inverse-primary: "#AEC6FF"
    shadow: "#000000"
    scrim: "#000000"
  dark:
    primary: "#AEC6FF"
    on-primary: "#002E6B"
    primary-container: "#4F8EFF"
    on-primary-container: "#00163B"
    secondary: "#D2BBFF"
    on-secondary: "#3F008E"
    secondary-container: "#6001D1"
    on-secondary-container: "#C9AEFF"
    tertiary: "#F8BE00"
    on-tertiary: "#3F2E00"
    tertiary-container: "#B68A00"
    on-tertiary-container: "#1F1500"
    error: "#FFB4AB"
    on-error: "#690005"
    error-container: "#93000A"
    on-error-container: "#FFDAD6"
    background: "#0E1323"
    on-background: "#DEE1F9"
    surface: "#0E1323"
    surface-dim: "#0E1323"
    surface-bright: "#34394A"
    surface-container-lowest: "#080D1D"
    surface-container-low: "#161B2B"
    surface-container: "#1A1F30"
    surface-container-high: "#25293A"
    surface-container-highest: "#2F3446"
    on-surface: "#DEE1F9"
    surface-variant: "#414754"
    on-surface-variant: "#C1C6D7"
    outline: "#8B90A0"
    outline-variant: "#414754"
    inverse-surface: "#DEE1F9"
    inverse-on-surface: "#2B3041"
    inverse-primary: "#005AC4"
    shadow: "#000000"
    scrim: "#000000"
```

## Typography

**Exo 2** delivers sharp, kinetic geometric angles for game titles, level numbers, and action CTAs. **Recursive** provides clean legibility for shop descriptions, settings, and HUD labels. **Source Code Pro** renders timers, coin counters, damage stats, and build versions with crisp `tabular-nums`.

```yaml
typography:
  display-lg:
    fontFamily: "Exo 2"
    fontSize: 48px
    fontWeight: 900
    lineHeight: 52px
    letterSpacing: -0.5px
  display-lg-mobile:
    fontFamily: "Exo 2"
    fontSize: 32px
    fontWeight: 900
    lineHeight: 36px
    letterSpacing: -0.25px
  headline-lg:
    fontFamily: "Exo 2"
    fontSize: 34px
    fontWeight: 800
    lineHeight: 40px
    letterSpacing: 0.5px
  headline-lg-mobile:
    fontFamily: "Exo 2"
    fontSize: 24px
    fontWeight: 800
    lineHeight: 28px
    letterSpacing: 0.25px
  headline-md:
    fontFamily: "Exo 2"
    fontSize: 22px
    fontWeight: 700
    lineHeight: 28px
    letterSpacing: 0.25px
  title-md:
    fontFamily: "Exo 2"
    fontSize: 16px
    fontWeight: 700
    lineHeight: 22px
    letterSpacing: 0.25px
  body-md:
    fontFamily: "Recursive"
    fontSize: 14px
    fontWeight: 500
    lineHeight: 20px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Exo 2"
    fontSize: 15px
    fontWeight: 800
    lineHeight: 20px
    letterSpacing: 0.75px
  label-sm:
    fontFamily: "Recursive"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0.5px
  mono-stat:
    fontFamily: "Source Code Pro"
    fontSize: 15px
    fontWeight: 700
    lineHeight: 20px
    letterSpacing: 0px
```

## Layout & Spacing

Landscape-first Android game viewport (`16:9` safe-area container inside `min-h-screen`), built on a 4px/8px grid. Gameplay HUD keeps the central 70% of the screen completely unobstructed; touch controls sit in the bottom-left (D-pad movement) and bottom-right (Jump, Attack, Special, Interact) thumb zones with generous hit targets (`>= 52px`).

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 40px
  page-margin: 24px
```

## Elevation & Depth

Depth is built through **tonal surface tiers** (`surface-container-lowest` -> `surface-container` -> `surface-container-high`), **crisp 1px–2px rim strokes** (`outline-variant` or `primary-container` at low opacity), and **tactile bottom-edge bevels** (`border-b-4`) on interactive game buttons so they feel pressable under thumbs.

## Shapes

Arcade-tactile chamfered and rounded geometry: crisp `8px`–`12px` corners on game panels and level tiles, `16px` on primary modal frames, and `9999px` pills for HUD badges, health bars, and circular thumb-action pads.

```yaml
rounded:
  sm: 4px
  DEFAULT: 8px
  md: 12px
  lg: 16px
  xl: 24px
  full: 9999px
```

## Motion & Micro-interaction

Snappy arcade responsiveness: button presses depress 2px along Y (`100ms`), screen overlays decelerate smoothly (`250ms`), and hero/scarf/aura accents use subtle GPU-composited `transform` and `opacity` keyframes. Always respect `prefers-reduced-motion`.

```yaml
motion:
  state-change:
    duration: 100ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 250ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 150ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

- **Tone:** Punchy, heroic, and concise. Action verbs on every CTA (`PLAY`, `CONTINUE`, `RETRY`, `EQUIP`, `UPGRADE`, `CLAIM`).
- **Capitalisation:** Uppercase `Exo 2` for major game headers, tab pills, and primary CTAs; sentence case `Recursive` for descriptions, tooltips, and settings labels.
- **Numbers:** Always `tabular-nums` (`00:45`, `9,999`, `LVL 12/32`, `HP 2,400 / 3,000`).

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Tabs** → `@components/tabs.html` — `tabs-horizontal`, `tabs-with-icon`
- **Typography** → `@components/typography.html` — `typography-display`, `typography-body`, `typography-label`

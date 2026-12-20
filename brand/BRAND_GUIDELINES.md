# Natero Brand Guidelines (v2.0)

**Bold · Dynamic · Modern** — *Less Building, More Shipping.*  
License: **Apache-2.0** (code) · **TRADEMARK.md** (name, logo, wordmark, mascot) · Domain: `natero.web.id`

---

## 1. Real-World Benchmarks & Positioning

Natero borrows structural discipline from top developer brands without imitating any single one:

| Benchmark | Lesson Adopted by Natero |
| --- | --- |
| **Linear** | Cobalt-tinted neutral surfaces (`#f4f6fa` / `#090d16`), hairline alpha borders, kinetic restraint. |
| **Raycast** | Tactile desktop vibrancy + unmistakable high-energy coral-vermilion signature spark (`#ff4d2a`). |
| **Vercel (Geist)** | Razor-sharp Swiss geometric rigor, tabular monospace metadata, strict WCAG contrast separation. |
| **Ghostty & Zed** | Terminal-first speed, zero decorative chrome, authentic engineering gravity. |
| **Supabase** | Functional token split between text, solid fill, and bright dark-mode variants so brand pop never breaks AA contrast. |

**How Natero stands apart:** Instead of joining the dark-purple AI-wrapper crowd, Natero owns **Electric Cobalt × Signal Coral × Daylight Ceramic Glass**—distinctive in screenshots, effortless to read in bright rooms, and grounded in local-first engineering.

---

## 2. Logo Suite — "The Kinetic Vector N"

Concept: Two chamfered monolith pillars bridged by a **2:1 diagonal velocity slash** with uniform perpendicular kerf spacing and a **Signal Coral apex diamond spark** representing shipping ignition.

| Asset | File | Use Case |
| --- | --- | --- |
| Primary Color Mark | `brand/logo/natero-mark.svg` (`512`/`1024` PNG) | App icons, favicons, avatars, hero badges |
| Monochrome Silhouette | `brand/logo/natero-mark-mono.svg` (`512`/`1024` PNG) | CLI banners, tray icons, stamps, watermarks (`currentColor`) |
| Pure Vector Wordmark | `brand/logo/natero-wordmark.svg` (`1024` PNG) | Editorial headers, docs masthead (zero font deps) |
| Lockup (Light) | `brand/logo/natero-lockup-light.svg` (`1080` PNG) | Light Glass surfaces, slides, press kits |
| Lockup (Dark) | `brand/logo/natero-lockup-dark.svg` (`1080` PNG) | Carbon Obsidian surfaces, GitHub dark README |
| 3D Flagship Icon & Bot | `desktop/build/icon.png`, `desktop/public/natero-{logo,mascot}.png` | Desktop AppImage/installer & Launcher Hero (Blender 5.2.2) |

### Clearspace & Minimum Sizes

- **Clearspace:** Minimum padding = **`0.5 ×` mark height** on all 4 sides.
- **Minimum size:** Color mark **`16×16 px`**, Mono mark **`16×16 px`**, Horizontal lockup **`120 px` wide**.

### Logo Do / Don't

- **DO** use `natero-lockup-dark.svg` on `#090d16`–`#162033` surfaces and `natero-lockup-light.svg` on `#f4f6fa`–`#ffffff`.
- **DO** preserve the uniform `2:1` kerf cuts and apex diamond proportion.
- **DO NOT** rotate, skew, stretch, drop-shadow heavily, or replace Signal Coral `#ff4d2a` with arbitrary rainbows.
- **DO NOT** place the color wordmark directly on low-contrast photos without a frosted glass backing.
- **DO NOT** use the 3D raster `icon.png` below `32×32 px`—always swap to the flat `natero-mark.svg`.

---

## 3. Color System (Single Source: `brand/design-tokens.json`)

Every text/background pair is mathematically verified at **WCAG 2.1 AA (`>= 4.5:1`)** or **AAA (`>= 7:1`)**.

### Core Brand & Surfaces

| Role | Light Glass (Default) | CR (`#fff` / `#f4f6fa`) | Obsidian Dark | CR (`#090d16` / `#162033`) |
| --- | --- | --- | --- | --- |
| Primary Ink | `#0a0f1e` | `19.09 / 17.65` (AAA) | `#f4f7fc` | `18.10 / 15.18` (AAA) |
| Secondary Ink | `#2e3a52` | `11.39 / 10.53` (AAA) | `#cbd5e1` | `13.09 / 10.98` (AAA) |
| Muted Ink | `#475569` | `7.58 / 7.00` (AAA) | `#98a8c0` | `8.05 / 6.75` (AAA) |
| Dim Ink | `#556277` | `6.18 / 5.71` (AA) | `#7c8ea8` | `5.82 / 4.88` (AA) |
| **Electric Cobalt** | `#1d4ed8` (hover `#1e40af`) | `6.70 / 6.19` (on `#fff`) | `#60a5fa` (btn `#2563eb` + `#fff`) | `7.64 / 6.41` (btn `5.17`) |
| **Signal Coral (Text/Btn)** | `#c23514` (hi `#9a2910`) | `5.51 / 5.09` | `#ff7a59` | `7.57 / 6.35` |
| **Signal Coral (Spark Fill)** | `#ff4d2a` + `#0a0f1e` ink | **`5.77`** *(never `#fff`!)* | `#ff4d2a` + `#090d16` ink | `5.87` *(text `#ff7a59`: `7.57`)* |
| **Kinetic Cyan** | `#0369a1` | `5.93 / 5.48` | `#22d3ee` | `10.75 / 9.02` |
| Success | `#047857` | `5.48 / 5.07` | `#34d399` | `10.11 / 8.48` |
| Warning | `#b45309` (hi `#92400e`) | `5.02 / 4.64` | `#fbbf24` | `11.64 / 9.76` |
| Danger | `#b91c1c` (fill `#dc2626`) | `6.47 / 5.98` | `#f87171` | `7.02 / 5.89` |

**Colorblind & Scarcity Rule:** Never encode status by color alone—pair hue with an icon and short text label. Reserve **Signal Coral** for ignition/shipping highlights and **Crimson** strictly for blockers/destructive actions.

---

## 4. Typography & Grid (Zero External Font CDN Bloat)

- **Sans stack:** `system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Adwaita Sans', 'DejaVu Sans', sans-serif` (zero external network fetches, strict CSP compliant).
- **Mono stack:** `'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, 'DejaVu Sans Mono', monospace` with `font-variant-numeric: tabular-nums` on counters, SHAs, and prices.
- **Wordmark:** Always render `brand/logo/natero-wordmark.svg` (pure geometric vector paths) so lockups never reflow across OSes.
- **Scale & Grid:** `4px` base unit (`8/12/16/24/32/48/64/96`), 12-col marketing layout (`max-width: 1200px`, `24px` gutter), Hero H1 `clamp(2.5rem, 5vw, 4.25rem)` at `-0.04em` tracking.

---

## 5. Motion & Kinetic Physics

- **Primary curve:** `--ease-out-expo: cubic-bezier(0.16, 1, 0.3, 1)` (decelerates sharply like a precision slide).
- **Micro snap:** `--ease-kinetic-snap: cubic-bezier(0.2, 0.9, 0.25, 1)` (`140ms` button/tab press; `220ms` drawer/panel settle).
- **Reduced motion:** Always honor `@media (prefers-reduced-motion: reduce)` by dropping transitions/animations to instant snaps (`0.01ms`).

---

## 6. Natero Bot v2.0 (3D & 2D Mascot Rules)

- **Identity:** Ceramic-white rounded squircle helmet, glossy obsidian visor, confident electric cyan pill eyes, swept beveled Electric Cobalt owl-fin blades, Signal Coral diamond spark antenna & chest core (1:1 twin of the logo spark).
- **6 Standardized Moods:** `greeting`, `thinking`, `working`, `happy`, `excited`, `sleepy` (English baseline UI strings).
- **Where to show:** Launcher Hero, Onboarding Step 1, Empty States, Marketing Hero, and collapsible `30px` workspace mini-pill (with **Quiet Focus Mode** toggle).
- **Where NEVER to show:** Active PTY terminals, danger/rollback/Turbo warnings, `trust.`, `status.`, `releases.`, `privacy.html`, or API reference tables.

---

## 7. Voice & Copy Summary

- **Ethos:** *Less Building, More Shipping.*
- **Pillars:** Direct verbs first · Calmly opinionated · Show real commands/checksums · Zero corporate fluff.
- **Banned words:** *revolutionary, seamless, magical, supercharge, game-changing, unleash, next-gen, effortless.*
- **Licensing note:** Source code is **Apache-2.0**. Brand marks (`Natero`, `natero.web.id`, Kinetic Vector `N`, Natero Bot) remain protected under `TRADEMARK.md`.

# Glimmerglide: design

This document describes what the game is and why it works the way it does. Keep it in sync with the code. The engine (`src/js/core/engine.js`) is the authority on the rules.

- [Pillars](#pillars)
- [Core loop](#core-loop)
- [Rules](#rules)
- [Scoring and progression](#scoring-and-progression)
- [Daily puzzle](#daily-puzzle)
- [Editor and sharing](#editor-and-sharing)
- [Level design](#level-design)
- [Visual design](#visual-design)
- [Audio design](#audio-design)
- [UX, accessibility, languages](#ux-accessibility-languages)
- [Architecture](#architecture)

## Pillars

1. **Cosy, never punishing.** Undo is unlimited, there are no lives, timers or energy, and falling in the water is a gentle "splash", not a game over.
2. **Easy to learn, deep to master.** A single verb, *slide*. Mastery comes from par and three-star solutions.
3. **Every level is provably fair.** A solver checks every level and computes its par.
4. **Built for contribution.** A level is a text file and a mechanic is mostly a data entry. The editor turns players into authors.
5. **Light and free.** No downloads beyond a few hundred KB, no servers, no tracking, works offline.

## Core loop

Pick a direction → Glim slides → read the board → plan the next move → collect all sparks → stop on the lantern → see stars → next level, or retry for par.

Meta loops: worlds unlock one after another, the daily puzzle builds a streak, and the editor feeds shared levels and community packs.

## Rules

Glim stands on a grid. A **move** is one of up / right / down / left. Glim then travels tile by tile:

1. If the next tile is outside the board, **void** or **rock**, Glim stops (a *bump*).
2. If the next tile holds a **stone**, the stone slides in the same direction until something stops it, and Glim stays where they are. If the stone cannot move, it is a bump.
3. Otherwise Glim leaves the current tile. **Cracked ice** breaks into water as Glim leaves it.
4. Glim enters the next tile:
   - **Water**: Glim falls in. The attempt is over; undo or restart.
   - **Spark**: collected (becomes ice). Glim keeps sliding.
   - **Snow** or **lantern**: Glim stops on it.
   - **Wind arrow**: the direction changes to the arrow's direction. Glim keeps sliding.
   - **Star gate**: Glim is moved to the gate with the same number and keeps sliding in the same direction.
5. If a slide would revisit the same tile in the same direction (a loop of arrows or gates), Glim stops: *dizzy*.
6. After the move, Glim has **won** if every spark is collected and Glim is on a lantern.

A move that changes nothing (bumping straight away) is not counted.

**Stones** slide over ice, cracked ice (without breaking it) and snow (where they stop). They stop in front of rock, other stones, sparks, lanterns, arrows and gates. A stone entering **water** sinks and freezes that water into ice, which builds a bridge.

Design constraint: the full game state is *Glim's position + collected sparks + broken ice + filled water + stone positions*. It is finite and small, so breadth-first search can always find the optimal solution. New mechanics must keep it that way: no timers, no randomness, no hidden state.

## Scoring and progression

- **Par** is the optimal move count from the solver.
- **Stars:** ★★★ at par or better, ★★ within `par + max(2, ⌈par/2⌉)`, ★ for any solution. Three stars always need a perfect solution, while two stars stay within reach for casual players.
- **Unlocking:** within a world, level *n* (counting from 0) is playable once at least *n − 2* levels of that world are solved. Players can always skip up to two levels they are stuck on. A world unlocks when 60% of the previous world is solved.
- **Hints:** the solver searches from the current position and shows the next optimal direction as an arrow. If the position is lost (for example, ice broke behind Glim), the hint says so and suggests undo. Hints do not cost stars. We trust players.

## Daily puzzle

- Generated in the browser from the seed `glimmerglide-daily-YYYY-MM-DD` (local date), so it is the same for everyone and works offline. No server is needed.
- The generator builds random boards (8×10) and keeps the one with the longest optimal solution within par 6–14.
- The mechanics rotate by weekday: Sunday/Monday snow only; Tuesday cracked ice; Wednesday arrows; Thursday stones + water; Friday cracked ice + arrows; Saturday everything with gates.
- The result can be copied as text (`Glimmerglide daily 2026-11-28: ★★★ in 13 moves (par 13)`) for sharing. That share text is the social hook.
- Changing the generator changes every future daily puzzle. That is fine, but past results are not comparable across versions.

## Editor and sharing

- The palette offers every tile. Tapping a tile with the same tool erases it back to ice. Dragging paints.
- **Check** runs the solver (up to 300 000 states) and reports par or "not solvable".
- **Share link** puts the level text (base64url) in the URL hash: `#/custom/<code>`. No server is needed, and the hash never reaches the web server.
- **Copy as text** produces the exact file format of `levels/`, so turning a level into a contribution is copy and paste.
- The draft is saved locally, so nothing is lost when the app closes.

## Level design

What makes a good Glimmerglide level:

- **One idea per level.** Introduce a mechanic alone, on a small board, with a hint. Then combine it with known ones.
- **Par ≥ 4** outside the first world. Short levels are fine when the idea is surprising.
- **The feature must matter.** If replacing the new tiles with ice does not change the solution, the level does not teach the mechanic. (`tools/generate-levels.mjs` enforces this for its proposals.)
- **Phone-friendly size:** 9×11 or smaller. The renderer scales the board, but tiles below about 32 px get fiddly.
- **No pixel hunting.** Every tile should be readable at a glance.
- **Difficulty curve per world:** about par 3–5 in the first two levels, rising to 11–14 in the last.

The initial 42 levels were proposed by the generator (seeded, deterministic), filtered by the "feature matters" check, and named and translated by hand. They are ordinary files now; edit them like any other level.

## Visual design

**Mood:** a calm winter night on a frozen lake. Cool blue ice under a dark sky with a hint of aurora, lit by Glim's warm glow. Warm against cold is the main contrast: everything interactive and rewarding is warm (Glim, sparks, lit lanterns, primary buttons); the world is cool.

**Palette** (tokens at the top of `src/styles.css`, canvas colours in `src/js/ui/tile-art.js`):

| Role | Colour |
| --- | --- |
| Night background | `#070d1f` → `#0b1530` |
| Surfaces | `#13224a`, `#1c3163` |
| Ice | `#cfe9f7`, `#c4e3f4`, `#d8eefa`, `#bfdff2` (varied per tile) |
| Rock / rim | `#46557a` / `#22335f` |
| Glow (Glim, sparks, primary) | `#ffd36b`, `#ffb347` |
| Star gates | `#b48cff` (hue shifts per number) |
| Wind | `#2f8f9d` |
| Water | `#0f3f63` |
| Danger text | `#ff7a85` |

**Art rules:**

- Everything is drawn with Canvas 2D paths. No bitmaps, which keeps it sharp at any DPI and free of licensing questions.
- Soft, rounded shapes; no outlines thicker than needed; gentle idle animation (pulsing sparks, rippling water, drifting wind chevrons, rotating gate rings).
- Rocks on the board edge are drawn as a calm rim instead of individual boulders, so the outline of the lake stays readable.
- **Glim** is a round, warm orb with a small flame tuft, two eyes that look in the direction of travel, blush cheeks and an occasional blink. Glim squashes and stretches when sliding and bumping. Glim has no gender; refer to Glim by name or as "they".
- Typography: system UI fonts. Display text prefers `ui-rounded` where available.

**Start screen** (`src/js/ui/home-scene.js`, `src/js/ui/home-demo.js`):

- A living scene instead of a plain menu: night sky with stars and a moon, a slow aurora, snowy hills with pines, and the frozen lake mirroring them.
- On the lake, Glim plays a tiny level on their own: they slide, collect the sparks and light the lantern, and then the loop starts again. The route comes from the real solver and engine, so the demo always shows the actual rules and teaches the sliding mechanic before the first tap.
- Layout: on phones the title sits at the top, the demo in the middle and the menu at the bottom, within thumb reach. On wide screens and on phones held sideways, the title and the menu sit on the left and the demo on the right.
- Menu: one large primary *Play / Continue* button that names the next level, then *Daily puzzle* and *Worlds*, then the quieter *Create a level* and *Settings*. On narrow phones the secondary buttons show the icon above the label, so long labels never wrap.
- Motion: a short entrance on the first visit (the "glide" in the title slides in), button lift on hover with a fine pointer, and the scene itself. With `prefers-reduced-motion` the scene is a single still frame and there is no entrance.
- Performance: the scene is a stack of canvases. Sky and shore are drawn once per resize, the aurora is drawn at low resolution and scaled up by CSS, and only the top layer (Glim, sparks, snow) is cleared each frame. The loop stops when another screen opens or the tab is hidden.

## Audio design

- All sound is synthesized with the Web Audio API (see `src/js/ui/audio.js`). There are no audio files.
- Sounds are short, soft and pitched to a major pentatonic scale, so any combination sounds pleasant. Collecting sparks climbs the scale and the last spark plays a chord.
- Music is optional (off by default): a generative random walk of bell tones through a soft echo. It never repeats exactly and never loops audibly.
- Audio starts only after a user gesture (browser autoplay rules) and pauses when the app is hidden.

## UX, accessibility, languages

- **Input:** swipe (fires as soon as the finger has travelled 26 px), tap on the side of Glim, arrow keys / WASD; Z/U/Backspace undo, R restart, H hint, Esc back. A move pressed during an animation is queued, so fast players are never blocked.
- **Layout:** the board always fits the remaining space (`ResizeObserver`), up to 76 px per tile. Controls sit at the bottom in thumb reach. Safe-area insets keep UI away from notches.
- **Accessibility:** a polite live region announces sparks left and moves after each move; icon buttons have labels; focus is visible; touch targets are ≥ 44 px on touch screens; `prefers-reduced-motion` speeds up animations and reduces particles. Colour is never the only signal: tiles also differ in shape.
- **Languages:** English (default and fallback), German and Indonesian. The language is chosen from `navigator.languages` (`in` is treated as `id`) and can be overridden in Settings. Level titles and hints are stored per language in the level files.
- **Routing:** the URL hash keeps the Android back button and browser history working, without needing server rewrites on GitHub Pages.

## Architecture

```
levels/*.txt ──┐
src/ ──────────┼─ tools/build.mjs ──► dist/ ──► GitHub Pages (+ optional CDN)
               │   • validates + solves levels → levels.json (with par)
               │   • version.json, js/version.js (build id)
               │   • ?v=<build id> on all internal URLs
               └   • sw.js from sw.template.js (build id + precache list)

Browser
  main.js ── routes (#/…) ── screens (DOM)
     ├─ home-scene.js ── home-demo.js (solver.js + engine.js) ── tile-art.js
     ├─ game-view.js ── engine.js (rules) ── renderer.js ── tile-art.js
     │                └ solver.js (hint)    input.js, audio.js
     ├─ editor.js ── solver.js, renderer.js
     ├─ generator.js (daily) ── solver.js
     ├─ i18n.js, storage.js (localStorage)
     └─ updater.js ── version.json?t=… ── sw.js?v=<new id>
```

**Update flow** (full reasoning in [docs/RESEARCH.md](docs/RESEARCH.md#updates-behind-a-cdn)):

1. On start, every 30 min and whenever the app becomes visible again, the page fetches `version.json?t=<now>` with `cache: 'no-store'`.
2. If the build id differs, it registers `sw.js?v=<new id>` with `updateViaCache: 'none'`.
3. The new service worker downloads every file as `file?v=<new id>` into a new cache, calls `skipWaiting()` and `clients.claim()`, and deletes old caches.
4. On `controllerchange`, the page reloads at once if the player is in a menu or has not made a move yet. Otherwise it shows an "Update ready" toast and reloads when the player leaves the level or restarts it.
5. After the reload, a toast confirms "Updated to version X". Settings show version, commit and build time, with a "Check for updates" button.

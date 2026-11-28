# Glimmerglide: project

The living project file: goals, status, roadmap, decisions and the **insights log**. Everyone working on the project, people and AI agents alike, adds to it (see [AGENTS.md](AGENTS.md)).

## Vision

A small, beautiful, free puzzle game that anyone can play on any device, offline, without ads or tracking, and that a community keeps growing with levels, worlds, translations and mechanics.

## Goals

- Fun within 10 seconds: one verb (slide), instant feedback, no tutorial screens.
- Long-term engagement through par/stars, worlds, the daily puzzle with streaks, and shared player-made levels.
- Contribution is easy: a level is one text file, CI proves it is solvable, translations are JSON.
- Runs everywhere: phone, tablet and desktop; installable; works offline; updates itself even behind CDN caches.
- Legally clean: original name, code, art and sound; no third-party requests; MIT licence.

## Non-goals

- Accounts, online leaderboards, multiplayer, or anything else that needs a server.
- Monetisation (ads, in-app purchases, energy systems).
- Frameworks or build chains that make contributing harder.

## Status

| Area | State |
| --- | --- |
| Engine, solver, generator | Done, unit-tested |
| Tiles | ice, rock, snow, spark, lantern, cracked ice, water, wind arrows, star gates, stones |
| Content | 42 levels in 5 worlds, daily puzzle |
| Screens | home, worlds, levels, game, editor, settings, win/fall dialogs |
| Languages | en, de, id |
| PWA | manifest, icons, offline service worker, auto-update, version display |
| Tests | 69 unit tests, 10 browser tests (incl. auto-update behind a simulated CDN) |
| CI/CD | `ci.yml` (tests + browser tests), `deploy.yml` (GitHub Pages) |
| Version | 1.0.0 |

## Roadmap

Near term:

- [ ] Publish on GitHub Pages and test on real phones (iOS Safari, Android Chrome): swipe feel, safe areas, install flow.
- [ ] Owner tasks: see [Open questions for the owner](#open-questions-for-the-owner).
- [ ] Issue/PR flow for community levels ("level submission" issue template exists).
- [ ] A "Community" world that collects merged player levels.

Later (details and more in [docs/IDEAS.md](docs/IDEAS.md)):

- More mechanics: keys and gates, switches, ice that melts after N moves.
- Colour-blind-safe patterns for gate numbers, haptics on bump, solution replay.
- Move the hint search into a Web Worker for very large custom levels.

## Decisions

| Date | Decision | Why | Alternatives |
| --- | --- | --- | --- |
| 2026-11-28 | Game concept: ice-sliding puzzle with a lantern spirit | Easy on touch and keyboard, deep with few rules, solvable by BFS (so CI can verify community levels), content is text | See IDEAS.md → rejected concepts |
| 2026-11-28 | Name "Glimmerglide" | Invented compound; no game found under this name (see RESEARCH.md) | Driftlings (taken), others in IDEAS.md |
| 2026-11-28 | Vanilla JS ES modules, no runtime deps, Node-only tooling | Contributors need nothing but Node; nothing to audit or update; tiny download | Phaser, React, Vite |
| 2026-11-28 | All art in Canvas code, all sound in Web Audio code | No copyright or licence risk, crisp on all screens, tiny | Sprite sheets, CC0 asset packs |
| 2026-11-28 | Build stamps a build id and appends `?v=<id>` to all internal URLs; SW registered as `sw.js?v=<id>` | Beats any CDN cache without server configuration (see RESEARCH.md) | Plain SW byte-diff update (fails behind long CDN caching) |
| 2026-11-28 | Hash routing (`#/…`) | GitHub Pages cannot rewrite URLs; Android back button and links still work | History API + 404.html trick |
| 2026-11-28 | Daily puzzle generated client-side from a date seed | Same for everyone, offline, no server | Server-side daily, pre-generated list |
| 2026-11-28 | Unlimited undo, free hints, no lives | Cosy pillar; stars and par give the challenge | Hint cost, lives |
| 2026-11-28 | MIT licence for everything incl. levels; DCO sign-off | One simple licence; contributors certify origin | Separate CC BY for content; CLA |
| 2026-11-28 | Initial levels generated with a seeded generator + "feature matters" filter, then named/translated by hand | Fast, verified, consistent difficulty curve | Fully hand-made levels (slower; can be added any time) |
| 2026-11-28 | Start screen is a living Canvas scene with a self-playing demo level | First impression; teaches the slide mechanic without text; stays code-drawn and dependency-free | Static menu with a mascot; video or image hero (asset licences, size) |

## Open questions for the owner

These need a human decision or account access:

1. **Enable Pages:** Settings → Pages → Source: GitHub Actions (not *Deploy from a branch*; see the insights log).
2. **Trademark check:** before any commercial use, search "Glimmerglide" in the DPMA, EUIPO and USPTO registers. Only web searches were done (see RESEARCH.md).
3. **Impressum (Germany):** a purely private, non-commercial hobby project usually needs none. If the site is ever run on a business basis (*geschäftsmäßig*, §5 DDG), add an imprint page. This is not legal advice.
4. **Cloudflare (if used):** do not enable "Ignore query string" or rules that cache `version.json`. See RESEARCH.md.
5. **Repository link:** derived automatically on `*.github.io`. The site runs on the custom domain martin-thoma.com, so `src/index.html` sets `<meta name="repository">`.

## Insights log

Append new insights at the bottom, with the date. Write the insight, not the story.

- **2026-11-28. Solver memory:** copying the tile array on every move made BFS states heavy. Copy-on-write in `applyMove` lets states share the array when no tile changes (most moves), which cut memory sharply. The solver key only includes *dynamic* tiles (sparks, cracked ice, water) plus Glim and stone positions.
- **2026-11-28. Generated levels often ignore their mechanic:** random boards with arrows or cracked ice were frequently solvable the same way without them. Checking "replace the feature tiles with ice and re-solve; par must change" (`checkFeaturesMatter`) fixed this.
- **2026-11-28. Generator speed:** an 8×10 daily puzzle takes about 10–80 ms on a desktop CPU (60 attempts, 20 000-state cap each). That is fine on the main thread with a "freezing today's puzzle…" message.
- **2026-11-28. `hidden` vs. CSS:** `.button { display: inline-flex }` overrides the `hidden` attribute. A global `[hidden] { display: none !important; }` is required.
- **2026-11-28. Service worker `controllerchange` also fires on the first install** because of `clients.claim()`. Only reload when the page already had a controller (or an update was started), or first-time visitors get a pointless reload.
- **2026-11-28. Board edge readability:** drawing every border rock as a boulder made the board look noisy. Rendering edge rocks as a flat "rim" tile keeps the lake outline calm and the inner rocks meaningful.
- **2026-11-28. Canvas glow clipping:** Glim's halo extends to 2.4× the body radius. If the canvas is too small the halo is cut into a visible square. Size the sprite so the halo fits.
- **2026-11-28. Programmatic focus on the board** made Chrome draw a focus ring on page load (`:focus-visible` treats programmatic focus as keyboard-like). Keyboard input is handled at document level anyway, so the board is no longer auto-focused.
- **2026-11-28. Playwright browser revisions:** the npm `playwright` version must match the downloaded browser build. Locally, `PLAYWRIGHT_CHANNEL=chrome` uses the installed Google Chrome instead; CI runs `npx playwright install chromium`.
- **2026-11-28. The update path is testable without a real CDN:** `tools/serve.mjs --simulate-cdn` caches every URL forever. `tests/e2e/update.test.mjs` proves that an open page moves from build v1 to v2 and that an update waits while a level is in progress.
- **2026-11-28. Start the updater before anything that can fail:** if a CDN serves a stale `index.html` together with newer scripts, the app may fail while starting. `initUpdater()` therefore runs first in `main.js`, so a broken start can still fetch the next version. A failed worker install (`redundant`, or no progress for 90 s) resets the status so the next check retries.
- **2026-11-28. Record a win immediately:** the win dialog appears about 750 ms after the winning move. An update reload in that window would have lost the result, so the result is saved as soon as the state is `won`, and the reload guard blocks reloads while a win is pending or its dialog is open.
- **2026-11-28. Pages source "Deploy from a branch" silently replaces the game:** with that source, GitHub runs Jekyll on `main` after every push and publishes the rendered README, a few seconds after `deploy.yml` published `dist/`. Both workflow runs report success, and the later deployment wins. The source must be *GitHub Actions*.
- **2026-11-28. Software-rendered Chrome and full-screen layers:** in headless Chrome (software compositing), each full-screen canvas layer costs frame rate even when it does not change: the start scene runs at 60 fps on a 390×844 phone viewport but at about 21 fps at 1920×1080 with a device pixel ratio of 2. `mix-blend-mode: plus-lighter` on one layer cost another 30 %. On GPU-composited browsers this is not a concern, but keep the number of full-screen layers small and avoid blend modes.
- **2026-11-28. A `position: fixed` backdrop inside a screen** only covers the viewport while no ancestor has `transform`, `filter` or `will-change`. Entrance animations therefore animate the children of `.screen-home`, never the screen itself.
- **2026-11-28. Inline-block spans in a heading allow a line break between them:** the title `Glimmer` + `glide` wrapped into two lines on desktop once the spans became inline blocks for their animations. `white-space: nowrap` on the heading fixes it.
- **2026-11-28. CSS animations restart when a hidden screen is shown again**, because `display: none` removes their state. The start screen's entrance class is removed after it has played, so returning to the menu does not replay it.

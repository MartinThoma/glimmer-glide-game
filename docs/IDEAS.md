# Ideas

All ideas, the ones we use, the ones waiting and the **rejected** ones, with reasons. Never delete an entry; change its status instead. Add new ideas at the end of the right section with a date.

Status: ✅ done · 🟡 backlog · ❌ rejected

## Game concept (2026-11-28)

| Status | Idea | Notes |
| --- | --- | --- |
| ✅ | **Ice-sliding puzzle** (Glim slides until stopped) | Chosen: one verb, works with swipe and keys, deep with few rules, solvable by BFS so community levels can be verified automatically, levels are text. |
| ❌ | Word game | Needs dictionaries in en/de/id with compatible licences; fairness differs per language; hard for the community to extend consistently. |
| ❌ | Match-3 | Saturated genre; trade-dress and trademark disputes are common in it; weak on community-authored content. |
| ❌ | Roguelike deck-builder | Heavy balancing and art needs; contributions (cards) interact unpredictably. |
| ❌ | Real-time platformer / endless runner | Hard to make fair on both touch and keyboard; level validation needs simulation, not search. |
| ❌ | Idle / clicker | Tends towards compulsion loops; little for contributors to add. |
| ❌ | Multiplayer anything | Needs a server; the project is static hosting only. |
| ❌ | Sokoban-style pushing as the main mechanic | Well-trodden genre with strong existing identities. Pushing exists here only as one mechanic among several, with its own twist (stones sink and freeze into bridges). |

## Name (2026-11-28)

| Status | Name | Notes |
| --- | --- | --- |
| ✅ | **Glimmerglide** | Invented compound (glimmer + glide); describes glow + sliding; no game found under this name. Easy to pronounce in en/de/id. |
| ❌ | Driftling(s) | A Global Game Jam 2023 game called "Driftlings" exists. |
| ❌ | Glimmer | Many existing games and products use it. |
| ❌ | Skidlet | No conflicts found, but it sounds clumsy and does not evoke light. |
| ❌ | Penguin / seal theme | Ice + penguin is very common in existing games; avoided to keep a distinct identity. |
| ❌ | "Frost…" names (e.g. Frostbite) | Frostbite is a well-known engine trademark; "Frost…" names are crowded. |

## Mechanics

| Status | Idea | Notes |
| --- | --- | --- |
| ✅ | Snow (stops on it) | Core helper tile. |
| ✅ | Cracked ice → water after leaving | Creates one-way routes. |
| ✅ | Wind arrows | Redirect; loops are detected ("dizzy"). |
| ✅ | Star gates (paired portals) | Keep direction. |
| ✅ | Stones that slide; sink into water and freeze into ice | Our twist on pushing: stones build bridges. |
| 🟡 | Keys + gates (collect a key to open a gate) | Adds to state; still BFS-friendly. |
| 🟡 | Pressure plates / switches that toggle rocks | Needs a toggle bit in the state. |
| 🟡 | Melting ice: turns to water after N moves | Adds a move counter to the state, which grows the search space. Test the solver cost first. |
| 🟡 | Multiple Glims moving together | Interesting, but the state space grows fast. Prototype with a small board. |
| 🟡 | Moving obstacles (an owl that patrols) | Deterministic patrol only; adds time to the state. |
| ❌ | Random events (cracks appear randomly) | Breaks fairness and the solver; no par possible. |
| ❌ | Timers / time pressure | Against the cosy pillar; bad for accessibility. |
| ❌ | Lives / energy | Dark pattern; against the cosy pillar. |

## Features

| Status | Idea | Notes |
| --- | --- | --- |
| ✅ | Par and stars from the solver | |
| ✅ | Daily puzzle with streak and shareable result text | Generated from a date seed, no server. |
| ✅ | Level editor with share links (level in the URL hash) | |
| ✅ | Hints from the solver | Free; no star penalty. |
| ✅ | Generative ambient music, off by default | |
| 🟡 | "Community" world assembled from merged player levels, with author credit | |
| 🟡 | Solution replay ("show me par") after earning 3 stars | The solver path is in the build output. |
| 🟡 | Achievements (all stars in a world, 7-day streak, …) | Local only. |
| 🟡 | Haptic feedback on bump / win (`navigator.vibrate`) | Android only; must be toggleable. |
| 🟡 | Colour-blind-safe gate patterns (shapes in addition to hue + number) | Numbers already differ; add shapes. |
| 🟡 | Export a solved level as an animated GIF / video for sharing | Larger feature; canvas capture. |
| 🟡 | Hint search in a Web Worker | Only matters for very large custom levels. |
| 🟡 | Landscape-optimised layout for phones (controls at the side) | |
| 🟡 | Level "playlists" through share links that contain several levels | |
| 🟡 | Seasonal themes (aurora colours, spring thaw) | Purely cosmetic, code-drawn. |
| ❌ | Online leaderboards | Needs a server and personal data (GDPR). The shareable daily text gives the social part without it. |
| ❌ | Accounts / cloud save | Server and personal data. A future option: export/import progress as a file. |
| ❌ | Ads / in-app purchases | Non-goal. |
| ❌ | Analytics | Privacy; GDPR consent banners; non-goal. |

## Start screen (2026-11-28)

| Status | Idea | Notes |
| --- | --- | --- |
| ✅ | **Living scene with a self-playing demo level** | Aurora, moon, hills and a frozen lake drawn in Canvas 2D; Glim replays a solved mini level. Shows the mechanic before the first tap and fits the "winter night" mood. |
| ✅ | Primary button names the next level | Uses the existing translated level titles, so no new strings. |
| ✅ | Stacked canvases (static / aurora / top layer) | Measured: phone-sized headless Chrome went from 50 to 60 fps compared with redrawing everything in one canvas. |
| 🟡 | Tilt parallax from device orientation | Needs a permission prompt on iOS; must respect reduced motion. |
| 🟡 | Demo level that changes with progress (e.g. shows the newest mechanic the player unlocked) | The demo already comes from text + solver, so swapping the level is easy. |
| 🟡 | Seasonal scene variants (aurora colours, thaw in spring) | Matches the existing "seasonal themes" idea. |
| ❌ | React, Tailwind, Motion or icon libraries (suggested by a generic design skill) | Against the no-dependency rule; plain CSS and hand-drawn SVG icons do the same here. |
| ❌ | Photographic or stock hero images | External requests or binary assets with licences; the art rule is "drawn in code". |
| ❌ | Frosted-glass buttons (`backdrop-filter`) over the scene | The blur would be recomputed every frame over the animated canvas; nearly opaque surfaces read just as well. |
| ❌ | `mix-blend-mode: plus-lighter` for the aurora | Cost about 30 % of the frame rate in software-rendered Chrome at 1920×1080; normal blending looks the same on the dark sky. |
| ❌ | Light theme for the start screen | The game is a night scene by design (`color-scheme: dark`). |

## Technology

| Status | Idea | Notes |
| --- | --- | --- |
| ✅ | Vanilla ES modules, no bundler | Easy to contribute to. |
| ✅ | Hash routing | Works on GitHub Pages without rewrites. |
| ✅ | `?v=<build id>` on every internal URL + versioned SW URL | Beats CDN caching. |
| ❌ | Phaser / PixiJS | Big dependency for a grid game; Canvas 2D is enough. |
| ❌ | React / Vue | UI is a few screens; a framework adds weight and build tooling. |
| ❌ | Web fonts (Google Fonts) | Privacy (German court ruling on remote Google Fonts); system fonts look fine. |
| ❌ | Workbox | Useful, but a dependency; our precache logic is about 50 lines. |
| ❌ | Audio / image asset files | Licensing and size; synthesized/drawn instead. |

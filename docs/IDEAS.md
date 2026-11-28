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

## Graphics and sound polish (2026-11-28)

| Status | Idea | Notes |
| --- | --- | --- |
| ❌ | Water with continuous swell lines and glints (1.2.0 draft) | Owner feedback: too dark, and the wave pattern looked odd. Replaced by a lighter lake with rain rings. |
| ✅ | Lighter water with rain rings and ice ledges | Owner's suggestion ("a lake in which it rains"). Ledges are worked out from the current tiles every frame, because ice breaks and stones freeze water during play. |
| ✅ | Ripple rings when Glim falls in, ice breaks or a stone sinks | Left out with reduced motion. |
| ❌ | Ice crack from filtered noise bursts plus the falling "pew" of lake ice (1.2.0 draft) | Owner feedback: "horrible, not realistic". The pew is physically real for big lake ice but sounds like a laser in a game. |
| ✅ | Ice crack synthesized sample by sample (impulse cluster through short resonances, thunk, shard tinkle) | See DESIGN.md → Audio design. |
| ✅ | Splash with rising bubbles | Synthesized; see DESIGN.md → Audio design. |
| ❌ | Generative bell random walk as music | Owner feedback: annoying. Replaced by quiet pad chords with sparse soft notes. |
| ❌ | Vertical bars on the lantern glass | Owner feedback: the candle is nice, the bars are not. |
| ✅ | Lighter grey rocks | Owner feedback. Kept warm-grey and irregular so they still differ from the cool, rounded pushable stones. |
| ✅ | Separate *About & updates* screen | Owner feedback: version, updates, GitHub and about text should not be mixed with settings. |
| ✅ | `make sounds`: render every effect to WAV with peak/RMS levels | Sounds are code, so contributors otherwise have to play the game to hear a change. |
| ✅ | "About · v…" link on the start screen | Opens the *About & updates* screen, which checks for updates when it opens and links to GitHub. |
| 🟡 | Creaking sound when Glim slides onto cracked ice (before it breaks) | Would warn the player; needs an engine step for "entered cracked ice". |
| 🟡 | Glim sitting *on top of* the lantern in the start-screen demo instead of hiding it | Glim currently covers most of the lantern at the end of the demo. |
| ❌ | Recorded or library sound samples (e.g. CC0 ice recordings) | Binary assets need a licence decision; synthesized sounds keep everything original and tiny. |
| ❌ | Linking "What's new" to the build's own commit | Local and test builds use ids like `dev` that do not exist on GitHub; the commit history always works. |
| ❌ | Per-tile radial depth gradient on water | Left a visible blotch on every tile of a larger lake. |

## Enemies (2026-11-28)

| Status | Idea | Notes |
| --- | --- | --- |
| ✅ | Gloom wisp: moves one tile per tile Glim glides | Timing by slide length; solver-friendly. |
| ✅ | Frost moth: flutters one tile per move | Timing by number of moves; solver-friendly. |
| ✅ | Drift shade: real time | Owner wanted real-time timing as one of the kinds. Solver ignores it; a test checks shipped levels can be timed. |
| ✅ | Dotted patrol lines | Players can plan instead of guessing. |
| ✅ | Twilight Fen world (6 levels, two per kind) | Wisp and moth levels found by trying every enemy placement on hand-made layouts and keeping those where the enemy changes par. |
| 🟡 | Enemies that chase Glim | Would need a deterministic chase rule; could get frustrating. |
| 🟡 | Enemies that are scared of lit lanterns | Nice tie-in with the goal; needs care so levels stay solvable. |
| 🟡 | A "wait" move for wisp and moth levels | Would make timing easier; changes the feel of all levels with enemies. |
| ❌ | Making every enemy real time | Would remove par, stars by par, hints and level verification for those levels. |

## Music (2026-11-28)

| Status | Idea | Notes |
| --- | --- | --- |
| ✅ | A theme per world with one signature layer | Owner request. |
| ✅ | Music button in the level footer | Owner request: switch music off quickly. |
| 🟡 | Music that reacts to play (brighter when the lantern lights) | Small, would add to the cosy feel. |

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

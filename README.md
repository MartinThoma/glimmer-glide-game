# Glimmerglide

**A cosy sliding puzzle on a frozen lake.** Help Glim, a tiny lantern spirit, glide across the ice, gather every spark and light the lanterns again.

Glimmerglide is free and open source. It runs in any modern browser on phones, tablets and computers, can be installed like an app, and works offline. There are no ads, accounts or tracking.

- **Play:** <https://martin-thoma.com/glimmer-glide-game/>
- **Languages:** English, Deutsch, Bahasa Indonesia (chosen automatically from your system; changeable in Settings)

---

## Contents

- [How to play](#how-to-play)
- [Features](#features)
- [Install it like an app](#install-it-like-an-app)
- [Privacy](#privacy)
- [Make your own levels](#make-your-own-levels)
- [Contributing](#contributing)
- [Development](#development)
- [Publishing on GitHub Pages](#publishing-on-github-pages)
- [Project documents](#project-documents)
- [License](#license)

## How to play

Glim is on ice and **slides until something stops them**. Pick a direction, and Glim slides that way until they hit something.

1. Collect **every spark** ✦.
2. Then **stop on a lantern** to light it.
3. Use as few moves as possible. Match the level's *par* (the best possible solution) for three stars.

| Control | Phone / tablet | Keyboard |
| --- | --- | --- |
| Slide | Swipe, or tap on the side Glim should move to | Arrow keys or W A S D |
| Undo | Undo button | Z, U or Backspace |
| Restart | Restart button | R |
| Hint | Hint button | H |
| Back | Back button | Esc |

### What you will find on the ice

| Tile | What it does |
| --- | --- |
| Ice | Glim slides over it. |
| Rock | Glim bumps into it and stops in front of it. |
| Snow | Sticky: Glim stops *on* it. |
| Spark | Collect them all. |
| Lantern | Stops Glim. Lights up once every spark is collected, and you win. |
| Cracked ice | Holds once. It breaks into water when Glim leaves it. |
| Water | Glim falls in (undo is always allowed). |
| Wind arrow | Sends Glim off in the arrow's direction. |
| Star gate | Comes in numbered pairs. Glim enters one, comes out of the other and keeps sliding. |
| Stone | Bump into it to push it. In water it sinks and freezes into a bridge. |
| Gloom wisp | Moves one tile for every tile Glim glides. Touching it puts Glim's light out. |
| Frost moth | Flutters one tile after each of Glim's moves. Touching it puts Glim's light out. |
| Drift shade | Glides on its own in real time; wait for the gap. Touching it puts Glim's light out. |

## Features

- **48 verified levels** in six worlds (most proposed by our own level generator, then curated, named and translated by hand): *Frozen Shore*, *Crackling Pond*, *Whirlwind Hollow*, *Starlight Gates*, *Boulder Bay* and *Twilight Fen*, the world with enemies.
- **Daily puzzle.** A new puzzle every day, the same for everyone, so you can compare results. It also keeps a streak.
- **Level editor.** Build a level on your phone, check that it can be solved, and share it as a link.
- **Hints** that compute the best next move from your current position.
- **Stars and par.** Par is the minimum number of moves, worked out by a solver.
- **Installable and offline** (Progressive Web App).
- **Updates itself automatically**, even behind aggressive CDN caches. The current version is shown under *About* (bottom of the start screen).
- **Accessible.** Keyboard play, screen-reader status messages, reduced-motion support and large touch targets.
- **Original art and sound.** Every graphic is drawn in code and every sound is synthesized live. No third-party assets.

## Install it like an app

- **Android / Chrome / Edge:** open the game and choose *Install app* under *About*, or *Install* from the browser menu.
- **iPhone / iPad (Safari):** tap *Share* and then *Add to Home Screen*.
- **Desktop Chrome / Edge:** click the install icon in the address bar.

Installed or not, the game keeps working offline after the first visit and quietly updates itself when a new version is published. You can see and check the version under **About** (the link at the bottom of the start screen).

## Privacy

Glimmerglide stores progress and settings only in your browser's local storage. It loads nothing from third parties (no fonts, no analytics, no CDNs) and sends no data anywhere.

## Make your own levels

Open **Create a level** in the game:

1. Pick a tile from the palette, then tap or drag on the board.
2. Press **Check** to have the solver confirm the level can be solved (it also tells you the par).
3. Press **Play it** to try it yourself.
4. Press **Share link** to send it to friends. The whole level is stored in the link.
5. Want it in the game for everyone? Press **Copy as text** and follow [CONTRIBUTING.md](CONTRIBUTING.md#add-a-level).

## Contributing

Glimmerglide is made to be extended. Levels are plain text files, translations are JSON files, and new tile types are mostly data. A solver in CI checks every level automatically.

- **Add a level:** one text file in `levels/`. See [CONTRIBUTING.md](CONTRIBUTING.md#add-a-level).
- **Translate:** one JSON file in `src/i18n/`. See [CONTRIBUTING.md](CONTRIBUTING.md#add-or-improve-a-translation).
- **New tile or mechanic:** see [CONTRIBUTING.md](CONTRIBUTING.md#add-a-new-tile) and [DESIGN.md](DESIGN.md).
- **Ideas:** read [docs/IDEAS.md](docs/IDEAS.md) first. It also lists ideas that were rejected, and why.

Please contribute only your own work. Do not submit levels, art, sounds or names copied from other games. Details are in [CONTRIBUTING.md](CONTRIBUTING.md#legal-ground-rules).

## Development

You need [Node.js](https://nodejs.org/) 20.11 or newer and `make`. The game has **no runtime dependencies** and needs no bundler or framework.

```sh
make run      # build and serve on http://localhost:8000
make test     # unit tests: rules, solver, levels, translations
make levels   # validate and solve every level, print par values
make check    # test + levels + build (what CI runs first)
make e2e      # browser tests incl. the auto-update test (installs Playwright)
make idea FEATURES=arrows,cracked COUNT=5   # let the generator propose levels
make sounds   # render every sound effect to sounds-preview/*.wav
make help     # all targets
```

`make run` accepts `PORT=9000` and `HOST=0.0.0.0`. To try the game on your phone, use `make run HOST=0.0.0.0` and open `http://<your-computer-ip>:8000`. Offline mode and auto-update need HTTPS or `localhost`, so they are off when you test that way. The game itself works.

### Project structure

```
levels/            level packs: one folder per world, one .txt file per level
src/               the web app (copied to dist/ by the build)
  index.html       all screens
  styles.css       all styles (design tokens at the top)
  sw.template.js   service worker template (offline + updates)
  i18n/            translations: en.json (reference), de.json, id.json
  icons/           app icons (SVG sources + rendered PNGs)
  js/core/         pure game logic: tiles, level format, engine, solver, generator
  js/ui/           browser code: rendering, input, audio, editor, updater, storage
tools/             build, dev server, level checker, level generator
tests/             unit tests (node:test) and browser tests (tests/e2e, Playwright)
docs/              research notes and the idea backlog
```

## Publishing on GitHub Pages

1. Push the repository to GitHub.
2. Go to **Settings → Pages → Build and deployment → Source** and choose **GitHub Actions**. Do not use *Deploy from a branch*: GitHub would then render this README with Jekyll and publish that instead of the game, because the game only exists after the build creates `dist/`. Everything stays on `main`; no `gh-pages` branch is needed.
3. Every push to `main` runs [`deploy.yml`](.github/workflows/deploy.yml), which tests and builds the game and then publishes `dist/`.
4. For a custom domain, keep `<meta name="repository">` in `src/index.html` up to date. The source-code link can only be derived automatically on `*.github.io`.

Each build gets a unique id (`version-commit-timestamp`). All internal URLs carry `?v=<id>`, and the app checks `version.json` with a cache-busting query. Because of that, updates arrive even when a CDN such as Cloudflare caches files aggressively. **Do not** enable Cloudflare's *Ignore query string* caching option, because it would defeat this mechanism. See [docs/RESEARCH.md](docs/RESEARCH.md#updates-behind-a-cdn).

## Project documents

| Document | What is in it |
| --- | --- |
| [DESIGN.md](DESIGN.md) | Game rules, level design, visual, audio and UX design, architecture |
| [PROJECT.md](PROJECT.md) | Goals, status, roadmap, decisions and the insights log |
| [AGENTS.md](AGENTS.md) | Working rules for contributors and AI coding agents |
| [CONTRIBUTING.md](CONTRIBUTING.md) | How to add levels, translations, tiles and code |
| [docs/IDEAS.md](docs/IDEAS.md) | Idea backlog, including rejected ideas and the reasons |
| [docs/RESEARCH.md](docs/RESEARCH.md) | Research: name check, legal notes, caching, PWA |

## License

[MIT](LICENSE): code, levels, graphics (drawn in code) and sounds (synthesized in code) alike. "Glimmerglide" is the project's name. Please do not use it for a different game.

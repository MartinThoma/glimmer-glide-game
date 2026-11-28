# AGENTS.md: working on Glimmerglide

Instructions for AI coding agents and for human contributors. Read this before changing anything. Project context is in [PROJECT.md](PROJECT.md); game and architecture design is in [DESIGN.md](DESIGN.md).

## Always store knowledge in the project

The project keeps its memory in files, not in anyone's head or chat history.

| What | Where |
| --- | --- |
| An **insight** (something learned that was not obvious: a pitfall, a measurement, a browser quirk, why something failed) | Append to the **Insights log** in [PROJECT.md](PROJECT.md#insights-log), with the date |
| A **decision** (an option chosen over alternatives) | **Decisions** in [PROJECT.md](PROJECT.md#decisions) |
| An **idea**, including **rejected** ones with the reason | [docs/IDEAS.md](docs/IDEAS.md) |
| **Research** (facts looked up, with source and date) | [docs/RESEARCH.md](docs/RESEARCH.md) |
| A rule change or new mechanic | [DESIGN.md](DESIGN.md) |

Do this in the same change that produced the knowledge. Never delete rejected ideas; mark them rejected and keep the reason.

## Commands

```sh
make run      # build + local server on http://localhost:8000
make test     # unit tests (node:test, no dependencies)
make levels   # validate + solve all levels
make check    # test + levels + build: must pass before every commit
make e2e      # Playwright browser tests (PLAYWRIGHT_CHANNEL=chrome to use local Chrome)
make sounds   # render all sound effects to sounds-preview/*.wav (to listen and compare levels)
```

## Architecture in one minute

- `src/js/core/` is **pure logic**: no DOM, no time, no randomness except the seeded `random.js`. The engine (`applyMove`) is the only place where rules live. The solver, hints, generator and UI all call it.
- `src/js/ui/` is browser code. `main.js` routes between screens through the URL hash (`#/level/<id>`, `#/daily`, `#/custom/<code>`, …).
- `tools/build.mjs` copies `src/` to `dist/`, bundles and solves the levels, stamps the version and adds `?v=<build id>` to every internal URL. **Do not edit `dist/`.**
- Updates: `src/js/ui/updater.js` + `src/sw.template.js`. Read docs/RESEARCH.md → *Updates behind a CDN* before touching them. The browser test `tests/e2e/update.test.mjs` must keep passing.

## Conventions

- **No runtime dependencies, no frameworks, no bundler.** Plain ES modules. Dev-only dependency: Playwright.
- **Function names start with a verb** (`createBoard`, `getTile`, `drawRock`), including private helpers and test helpers. Classes and data objects are nouns.
- **Tests:** `node:test`. A test's name is a one-line statement of the capability it checks, so that a failure says what is broken: *"Cracked ice turns into water once Glim leaves it"*. It never starts with "Test that…", is never generic ("works"), and never cites a spec. Put details in a comment inside the test.
- **Parametrized tests:** every case gets a meaningful id in the test name, e.g. `(error-no-start)`. Never use index numbers.
- **Every user-visible string** goes through `translate()` and exists in `en`, `de` and `id`. `make test` enforces matching keys and placeholders.
- **Accessibility:** touch targets ≥ 44 px on touch screens, `:hover` only inside `@media (hover: hover) and (pointer: fine)`, respect `prefers-reduced-motion`, label icon-only buttons.
- **Mobile:** no `user-scalable=no`; inputs at 16 px; `100dvh`; safe-area insets.
- Content Security Policy forbids inline scripts and inline `style=""` attributes. Set styles through CSSOM (`element.style.x = …`) or classes.
- Comments explain *why*, not *what*.

## Legal rules (non-negotiable)

- Only original content. Never copy levels, art, sounds, music, names or text from other games or media, even when "inspired by".
- No external requests at runtime: no CDNs, web fonts, analytics or embeds. GDPR-friendly by design.
- Graphics are drawn in code; sounds are synthesized in code. Adding binary assets needs a recorded decision in PROJECT.md that states their licence.
- Do not use trademarks in names of levels, worlds or features.

## Done means

1. `make check` passes, and `make e2e` passes for changes in `src/`.
2. Docs are updated (README tile tables, DESIGN.md, CONTRIBUTING.md as relevant).
3. Insights, decisions, ideas and research are recorded as described above.
4. Version: bump `version` in `package.json` for user-visible releases (semver). The build id changes automatically on every build.

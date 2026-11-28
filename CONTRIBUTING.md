# Contributing to Glimmerglide

Thank you for helping. Levels, translations, ideas, bug reports and code are all welcome. Most contributions touch a single file.

- [Legal ground rules](#legal-ground-rules)
- [Add a level](#add-a-level)
- [Add or improve a translation](#add-or-improve-a-translation)
- [Add a new tile](#add-a-new-tile)
- [Change code](#change-code)
- [Ideas and research](#ideas-and-research)
- [Pull request checklist](#pull-request-checklist)

## Legal ground rules

Glimmerglide must stay free of legal problems, so every contribution has to follow these rules:

1. **Only your own work.** Do not copy levels, maps, art, sounds, music, fonts, character names or text from other games, apps, books or websites. That includes "recreations" and "tributes". Puzzle mechanics in general (such as sliding on ice) are fine; another game's specific levels, look or names are not.
2. **No third-party assets or services.** Graphics are drawn in code (`src/js/ui/tile-art.js`), sounds are synthesized in code (`src/js/ui/audio.js`), and fonts are system fonts. Do not add image, audio or font files from elsewhere, CDNs, analytics or trackers.
3. **No trademarks.** Do not name levels or worlds after brands, games, bands, films or other trademarks.
4. **Licence.** By contributing, you agree that your contribution is published under the project's [MIT licence](LICENSE).
5. **Sign-off (DCO).** Sign off your commits with `git commit -s`. This certifies that you have the right to submit the work under that licence ([Developer Certificate of Origin](https://developercertificate.org/)).

## Add a level

Levels are plain text files in `levels/<NN-world>/`. Files are played in filename order. The level id is `<world>/<filename without number>`, and progress is stored under it, so **never rename a shipped level**.

```
title.en: Moonlit Detour
title.de: Mondscheinumweg
title.id: Jalan Memutar Bulan
hint.en: Optional one-line tip, shown when the level starts.
hint.de: Optionaler Tipp.
hint.id: Petunjuk opsional.
author: Your Name
---
#########
#@....:.#
#.##*...#
#...#..O#
#.*.....#
#########
```

| Symbol | Tile | Symbol | Tile |
| --- | --- | --- | --- |
| `.` | ice | `=` | cracked ice |
| `#` | rock | `~` | water |
| `:` | snow | `B` | stone (pushable, on ice) |
| `*` | spark | `^ > v <` | wind arrows |
| `O` | lantern | `1`–`9` | star gates (exactly two of each number) |
| `@` | Glim's start (exactly one) | space | empty / outside the board |
| `w` / `W` | gloom wisp, patrols ↔ / ↕ (on ice) | `m` / `M` | frost moth, patrols ↔ / ↕ (on ice) |
| `s` / `S` | drift shade, patrols ↔ / ↕ (on ice) | | |

Rules:

- **Enemies** start moving right (↔) or down (↕) and turn around at rock, stones and the edge. Keep their patrols short: every enemy multiplies the states the solver must search (watch the `states` column of `make levels`). Levels with **drift shades** are checked by `tests/shade-timing.test.mjs`, which replays the par route at game speed and needs a safe moment for every slide; keep stones out of shade levels (shades float over them).
- The board is at most 20×20 tiles. Keep phone screens in mind: **9 wide × 11 high or smaller** works best.
- Surround the playing area with rock (`#`). Rocks on the border are drawn as the lake's rim.
- Titles and hints need `en`, `de` and `id`. If you cannot translate, write English and say so in the pull request; someone will help.
- The level must be solvable. `make levels` solves every level and prints its par.
- A good level has one clear idea, needs at least 4 moves, and cannot be solved by mashing buttons. See [DESIGN.md → Level design](DESIGN.md#level-design).

Easiest workflow: build the level in the in-game editor, press **Copy as text**, paste it into a new file, add the translations, then run `make levels`. If you are stuck for ideas, `make idea FEATURES=arrows,snow` proposes boards to start from.

New world? Create `levels/NN-name/pack.json` with `title` and `description` in all three languages, then add levels to it.

## Add or improve a translation

- Strings live in `src/i18n/<language>.json`. `en.json` is the reference.
- Keep every `{placeholder}` unchanged. The tests check that each locale has the same keys and placeholders as English.
- To add a language: copy `en.json` to `<code>.json` (an ISO 639-1 code such as `fr`), translate it, add the code to `LANGUAGES` in `src/js/ui/i18n.js`, and add `title.<code>` to every `pack.json`. Level titles and hints fall back to English, so they can be translated later.
- Run `make test`.

## Add a new tile

1. **Rules:** add an entry to `src/js/core/tiles.js` and set its behaviour flags. If the behaviour cannot be expressed with flags, extend `applyMove` in `src/js/core/engine.js`. Keep the state small and finite so the solver still works.
2. **Tests:** add an engine test to `tests/engine.test.mjs` that names the capability, e.g. *"A conveyor moves Glim one tile after stopping"*.
3. **Art:** add a draw function to `src/js/ui/tile-art.js`. Draw it in code, in the style described in [DESIGN.md](DESIGN.md#visual-design).
4. **Text:** add `tiles.<id>` to every locale file. Add the symbol to `PALETTE` so the editor offers it.
5. **Docs:** add a row to the tile tables in README.md, CONTRIBUTING.md and DESIGN.md.
6. **Levels:** introduce the tile with at least one gentle level, ideally with a hint.

## Change or add a sound

- Sounds are recipes in `src/js/ui/audio.js` (oscillators and filtered noise); there are no audio files. Add new names to `SOUND_NAMES`.
- `make sounds` renders every effect (plus a crack run and 36 s of music) to `sounds-preview/*.wav`, so you can listen in any audio player, and prints peak and RMS levels. Keep a new sound within about 6 dB of `collect` and `bump`.
- `make e2e` checks that every effect is audible and does not clip.

## Change code

- Read [AGENTS.md](AGENTS.md). It holds the conventions (naming, tests, no dependencies) and applies to humans too.
- `make check` must pass. Run `make e2e` too when you change anything in `src/`.
- Keep pull requests focused. Explain *why* in the description.

## Ideas and research

- New ideas go into [docs/IDEAS.md](docs/IDEAS.md). If you reject an idea, keep it there with the reason. That saves the next person from repeating the discussion.
- Facts you look up (browser behaviour, legal questions, competitor analysis) go into [docs/RESEARCH.md](docs/RESEARCH.md) with the source and date.
- Insights you gain while working go into the insights log in [PROJECT.md](PROJECT.md#insights-log).

## Pull request checklist

- [ ] My contribution is my own work and contains no third-party assets, names or levels.
- [ ] Commits are signed off (`git commit -s`).
- [ ] `make check` passes (and `make e2e` for changes in `src/`).
- [ ] New text exists in English, German and Indonesian (or I asked for help).
- [ ] Documentation and `PROJECT.md` are updated where needed.

## Code of conduct

Be kind, assume good intent, and keep discussions about the work. Harassment, discrimination and personal attacks are not tolerated. Maintainers may remove content or block participants who do not follow this.

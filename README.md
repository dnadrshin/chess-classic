# chess-classic

A static website with all of a chess player's games, plus command-line scripts to add games from PGN,
analyse them with Stockfish and get statistics. Use it for your own games, or to follow someone else's —
a student, a family member, a club teammate.

**The site:** a sortable, filterable table of games (type, result, colour) with score and accuracy for both sides.
Each game opens a board with move navigation, an evaluation bar and graph, a short factual summary
(opening, key moments with the better move, endgame type), and buttons to copy PGN/FEN or open the position on Lichess.
No build step, no framework — plain HTML + JS, hostable anywhere (GitHub Pages workflow included).

**The scripts:** add games (PGN file, stdin, manual entry, Lichess / chess.com import, tournament broadcasts from Lichess and LiveChessCloud with clocks), engine analysis,
editing, statistics (score vs rating expectation, colours, time controls, openings, quality by game phase,
clock usage), and a data checker.

The repository ships with demo data (3 games + 1 without moves) so you can see it working right away — live demo: https://dnadrshin.github.io/chess-classic/

## Requirements

- **Node.js 18+**
- **Stockfish** — macOS: `brew install stockfish`, Debian/Ubuntu: `sudo apt install stockfish`,
  Windows: download from stockfishchess.org and set `stockfish.path` in `config.json`
  (or the `STOCKFISH_PATH` environment variable).

```sh
npm install
npm run serve            # http://localhost:8080 — the demo
npm test                 # unit tests (no Stockfish needed)
```

## Getting started

```sh
npm run init -- "Jane Doe" --clear-demo     # creates config.json and an empty data/games.json (no more demo)
```

Then edit `config.json`:

| field | purpose |
|---|---|
| `player.pgnNames` | how the player's name appears in PGN files (`"Doe, Jane"`, `"Doe"`, online nicknames) — used to detect the colour |
| `player.fideId`, `player.nationalId` | profile links in the site header |
| `player.chesscom`, `player.lichess` | usernames for `npm run import` |
| `nationalRating.label`, `.profileUrl` | national rating federation, e.g. `"ECF"` and `"https://…/players/{id}"` (`{id}` is replaced) |
| `nationalRating.searchUrl` | where to look up national ratings by name (`{name}` is replaced) — used when checking new games |
| `summaryLang` | language of game summaries: `"en"` or `"ru"` |
| `stockfish.depth` | analysis depth (18 ≈ 5–10 s per game; 22 is more precise and several times slower) |

## Commands

```sh
# add
npm run add -- tournament.pgn                          # every game in the file
npm run add -- r5.pgn --event "Spring Open 2026" --round 5
pbpaste | npm run add -- -                             # PGN from the clipboard (macOS)
npm run add -- --manual --date 2026-12-01 --color white --result win \
     --opp-name "Smith, John" --opp 1850 --fmt 90+30 --event "League" --round 3   # no moves recorded
npm run import -- --lichess USER --max 30 --type rapid
npm run import -- --chesscom USER --month 2026-11 --type rapid
npm run import -- --broadcast https://lichess.org/broadcast/<tour>/<round>/<id> --fmt 90+30   # one round, or a tournament link for all rounds
npm run import -- --lcc https://view.livechesscloud.com/#<uuid> --round 5 --fmt 90+30         # LiveChessCloud: every electronic board
# a game already added from a scoresheet gets the clocks from the broadcast in place (same moves) — docs/adding-games.md
npm run add -- friendly.pgn --unrated                  # unrated game: kept out of "score vs rating"

# analyse
npm run analyze                      # games not analysed yet
npm run analyze -- --id 12           # one game again
npm run analyze -- --summary-only --all   # rebuild summaries from stored evals (e.g. after changing summaryLang)
npm run stats                        # results vs rating, colour, time control, openings, phases, clock
npm run stats -- --type classic --since 2026-01-01 --md analysis/stats.md
npm run clock -- 12                  # time usage in one game (if the PGN had [%clk])

# edit
npm run list                         # list games
npm run game -- 12                   # show one game
npm run game -- 12 myRating=1800 opp=1850 event="Spring Open 2026" round=4
npm run game -- 12 --delete
npm run check                        # validate data/games.json
npm run build                        # regenerate site/games.js and site/config.js
```

Every command that changes data regenerates the site files, so after `add` / `analyze` / `game` you only need to
commit and push.

### Adding games properly

PGN headers are often incomplete or wrong. [docs/adding-games.md](docs/adding-games.md) is a checklist: ratings
on the month of the game, one rating scale, event names with the season, confirming opponent identity.
Country guides for national ratings: [Netherlands (KNSB)](docs/ratings-netherlands.md).

### What the numbers mean

- **Accuracy** — the [Lichess per-move formula](https://lichess.org/page/accuracy), averaged over moves.
  It will not match Lichess/chess.com exactly: different depth and averaging.
- **W−We** (in `stats`) — points scored minus points expected from ratings (Elo formula), per game.
  Positive means playing above rating. Only games with both `myRating` and `opp` count, and both must be on
  **the same scale** (both FIDE or both national).
- **Key moment** — a move that lost ≥10 points of winning chance while the game was still open, or ≥2 pawns
  while the evaluation was within ±4; at most five per game.
- **Phases** — the opening/middlegame boundary is a port of Lichess's Divider; the endgame starts with ≤6 pieces
  (≤4 if queens are on), so "queen + two rooks each" is not called an endgame.

## Publishing (GitHub Pages)

1. Push the repository to GitHub (branch `main`).
2. Settings → Pages → Source: **GitHub Actions**.
3. Each push to `main` builds `site/games.js` and `site/config.js` from `data/games.json` and `config.json`, and
   deploys the `site/` folder (`.github/workflows/pages.yml`).

Any static host works (Netlify, Cloudflare Pages, your own server): run `npm run build`, then upload `site/`.

## Your data and updates from this repository

Your games live in `data/games.json` and your settings in `config.json`. **This repository ships neither** — only
`data/demo-games.json` and `config.example.json`, used while yours don't exist yet. So pulling updates from here never
touches your games. Commit both files to your own repository: the Pages workflow builds the site from them.
`site/games.js` and `site/config.js` are generated and not in git.

Upgrading a fork made before v1.3.0 (when `data/games.json` and `site/games.js` were in this repository): the merge
reports conflicts on those files. Keep your `data/games.json`, and stop tracking the generated files:

```sh
git checkout --ours data/games.json          # or: git add data/games.json, if git says "deleted by them"
git rm --cached site/games.js site/config.js
git add -A && git commit
```

## Privacy: what gets published

- **Everything in `data/games.json` is published** (it is built into `site/games.js`). Keep it to facts about the games.
- Reviews, training plans and notes about the player or opponents belong in `analysis/`. That folder is
  **git-ignored** (except its README and templates), so private notes don't end up in a public fork.
- Games together with names and rating IDs are personal data — yours and your opponents'. Consider whether the
  site should be public and whether opponents should be listed by full name (especially if the games are a
  minor's, or the opponents are).

## Using it with Claude Code

`CLAUDE.md` explains the project to [Claude Code](https://claude.com/claude-code), and `.claude/commands/` adds:

| command | what it does |
|---|---|
| `/add-game <file or PGN>` | add, check ratings/event/opponent against `docs/adding-games.md`, analyse |
| `/analyze-new` | analyse new games, write reviews to `analysis/`, update training priorities |
| `/review-game <id>` | in-depth review of one game |
| `/stats` | statistics report with careful conclusions |
| `/import-online lichess <user>` | import online games |

## Layout

```
config.example.json   settings template (config.json — your copy, created by npm run init)
data/games.json       all games — the single source of truth (yours; created by the first add/import or init)
data/demo-games.json  demo games, shown while data/games.json doesn't exist
data/openings/        Lichess opening names
data/demo.pgn         the demo games as PGN
site/                 the website; games.js and config.js are generated by npm run build (not in git)
scripts/              add, import, analyze, edit, stats, clock, tools (build/check/serve/init)
scripts/lib/          PGN parsing, Stockfish wrapper, phases, openings, accuracy and summaries
test/                 unit tests (node --test)
analysis/             private notes (git-ignored)
```

## Contributing

Issues and pull requests are welcome. Please run `npm test` and `npm run check` before submitting.

## License

MIT — see [LICENSE](LICENSE). Third-party parts:

- `site/chess-browser.js` — browser build of [chess.js](https://github.com/jhlywa/chess.js) (BSD-2-Clause).
- `site/pieces/` — cburnett piece set by Colin M.L. Burnett ([CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/)), as used by Lichess.
- `data/openings/` — [lichess-org/chess-openings](https://github.com/lichess-org/chess-openings) (CC0).
- `scripts/lib/phases.js` — port of Divider from [lichess-org/scalachess](https://github.com/lichess-org/scalachess) (MIT).

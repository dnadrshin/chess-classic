# Chess games site — instructions for Claude

A static website with one chess player's games plus Node scripts to add and analyse them with Stockfish.
The player is configured in `config.json` (falls back to `config.example.json` — the demo).

## Layout

```
config.json            player name, names as they appear in PGN, FIDE id, national rating link, Stockfish settings
data/games.json        ALL games — the single source of truth (everything here is PUBLISHED)
data/openings/*.tsv    Lichess opening names (CC0)
site/                  the website (deployed as is): index.html, games.js + config.js (generated), pieces/
scripts/               commands (see package.json)
analysis/              PRIVATE notes: reviews, recommendations, stats — never deployed
```

## Commands

| command | what it does |
|---|---|
| `npm run init -- "First Last" --clear-demo` | create config.json, remove demo games |
| `npm run add -- file.pgn [--event … --type …]` | add games from PGN (one or many); `-` reads stdin |
| `npm run add -- --manual --date … --color … --result … --opp-name … --opp …` | game without moves |
| `npm run import -- --lichess USER` / `--chesscom USER --month YYYY-MM` | online games (with clocks) |
| `npm run import -- --broadcast LINK` / `--lcc LINK [--round N] [--fmt 90+30]` | the player's games from a Lichess broadcast (round or tournament link) or LiveChessCloud, with clocks |
| `npm run analyze` | Stockfish: evals, accuracy, opening, phases, key moments, summary |
| `npm run list` / `npm run game -- ID [key=value …] [--delete]` | list, show, edit, delete |
| `npm run stats [-- --type classic --since … --md analysis/stats.md]` | statistics |
| `npm run clock -- ID` | time usage of one game (needs [%clk]) |
| `npm run check` · `npm run build` · `npm run serve` | validate · regenerate site files · preview on :8080 |

Never edit `site/games.js` or `site/config.js` by hand — they are regenerated from `data/games.json` and `config.json`.
Edit games with `npm run game -- ID key=value` or directly in `data/games.json`, then `npm run build`.

## Game record (data/games.json)

```jsonc
{
  "id": 12,                    // unique, assigned by add
  "date": "2026-03-14",        // YYYY-MM-DD
  "type": "classic",           // classic | rapid | blitz | simul
  "fmt": "90+30",              // minutes+increment; "90+30+30" = +30 min after move 40
  "rated": false,              // only for unrated games (absent = rated): kept out of W−We in stats
  "event": "Club championship 2026", "round": 4,
  "color": "white", "result": "win",           // result from the PLAYER's side
  "oppName": "Smith, John", "opp": 1850,       // opponent's main rating (same scale as myRating!)
  "oppFide": 1820, "oppFideId": 123456, "oppNationalId": 789,   // optional
  "myRating": 1800, "myFide": 1790,            // the player's rating at the time of the game (optional)
  "acc": 91.2, "oppAcc": 88.0,                 // set by analyze
  "opening": "…", "eco": "C67", "openingPlies": 15, "endgamePly": 40, "summary": "…",   // set by analyze
  "moves": "1. e4 e5 …", "clocks": [5400, …], "evals": [20, 35, …]                     // evals set by analyze
}
```

## Workflow when the user brings new games

1. `npm run add -- <pgn>` (or `--manual` if there are no moves). If the event was broadcast, prefer
   `npm run import -- --broadcast <lichess link>` or `--lcc <livechesscloud link>`: those PGNs carry clocks. If the player's side is not detected, add the
   spelling to `player.pgnNames` in config.json or pass `--color`.
2. Check and complete the record following **`docs/adding-games.md`**: colour/result against official pairings,
   event name with season, time control from the organiser, ratings from the list in force on the game's month
   (same scale for `myRating` and `opp`), opponent IDs only when the identity is confirmed.
   Set values with `npm run game -- ID key=value`. What can't be confirmed stays empty — ask the user.
3. `npm run analyze`.
4. Review each new game in `analysis/analysis.md` (create it from `analysis/templates/analysis.md` if missing), using the evals and key moments from the record.
5. Update `analysis/recommendations.md` (from `analysis/templates/` if missing; max 5 items, one page).
6. `npm run check`, then remind the user to commit and push — the site deploys from `site/` via GitHub Actions.

## Rules

- `data/games.json` is public. No private comments, plans, personal info, or opinions about the player or opponents
  there — those go to `analysis/`.
- `summary` is a dry, factual text (opening, key moments with evals, endgame type). Do not add judgements.
- Do not invent missing data (ratings, rounds, opponents): leave the field out and ask.
- Outgoing requests (chess.com, lichess, FIDE) must not carry personal data: neutral User-Agent `chess-games-site/1.0`.
- National rating lookups: `nationalRating.searchUrl` / `profileUrl` in config.json point to the federation's database.
  Country guides in `docs/ratings-<country>.md` (Netherlands: `docs/ratings-netherlands.md`) — read the one matching
  `nationalRating.label` before filling ratings.
- ratings.fide.com rate-limits: at least 2.5 s between requests, one at a time.

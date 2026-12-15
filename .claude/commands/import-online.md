---
description: Import online games (lichess, chess.com) or the player's games from a tournament broadcast
argument-hint: lichess <user> | chesscom <user> <YYYY-MM> | <broadcast link> [round] [rapid|blitz|classic]
---
Import online games: $ARGUMENTS

- lichess → `npm run import -- --lichess <user> [--type …] [--since …]`
- chess.com → `npm run import -- --chesscom <user> --month YYYY-MM [--type …]`
- lichess.org/broadcast/… link → `npm run import -- --broadcast <link> [--round N] [--fmt …]` (a round link imports that round, a tournament link all rounds)
- view.livechesscloud.com/#… link → `npm run import -- --lcc <link> [--round N] [--fmt …]`

Broadcasts: only the player's games are imported (names from `player.pgnNames`; if nothing is found, ask for the spelling
used by the broadcast). They rarely carry the time control — ask the user or check the organiser, pass `--fmt`. Ratings in
broadcasts are FIDE: if the player keeps national ratings in `myRating`/`opp`, fix them per `docs/adding-games.md`.
Casual online games (and chess.com games marked unrated) are saved with `rated: false`.

Online games can be numerous; suggest importing one time control. Then `npm run analyze` (warn it takes ~5–20 s per game).

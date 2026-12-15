---
description: Import online games from lichess or chess.com
argument-hint: lichess <user> | chesscom <user> <YYYY-MM> [rapid|blitz|classic]
---
Import online games: $ARGUMENTS

- lichess → `npm run import -- --lichess <user> [--type …] [--since …]`
- chess.com → `npm run import -- --chesscom <user> --month YYYY-MM [--type …]`

Online games can be numerous; suggest importing one time control. Then `npm run analyze` (warn it takes ~5–20 s per game).

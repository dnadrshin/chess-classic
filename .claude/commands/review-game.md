---
description: Deep review of one game (by id)
argument-hint: <game id>
---
Review game #$ARGUMENTS.

1. `npm run game -- $ARGUMENTS` to see the record. If it has no `evals`, run `npm run analyze -- --id $ARGUMENTS`.
2. Walk through the game: opening (where it left known theory), the transition to the middlegame, every key moment
   (evaluation before → after, the better move and WHY it is better), the endgame.
3. If clock data exists: `npm run clock -- $ARGUMENTS` — where the time went and whether it hurt.
4. Compare with `analysis/recommendations.md`: does this game confirm or contradict a current priority?
5. Append the review to `analysis/analysis.md` (format: `analysis/templates/analysis.md`).

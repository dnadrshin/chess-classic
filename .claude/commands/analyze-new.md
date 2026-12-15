---
description: Engine-analyse new games and write reviews + update recommendations
---
1. Read `analysis/recommendations.md` (create it from `analysis/templates/recommendations.md` if missing).
2. `npm run analyze` (games without evaluations).
3. Find games that are in `data/games.json` but not yet reviewed in `analysis/analysis.md` (match by `#id`).
4. For each, write a review using `analysis/templates/analysis.md`: use `evals`, `summary`,
   `openingPlies`/`endgamePly`, and the moves. Explain key moments in plain words, at the level of the player (rating in config/games).
   If clocks exist, include `npm run clock -- ID` findings.
5. Update `analysis/recommendations.md`: confirm, strengthen or drop items; max 5 active.
6. Summarise in chat what changed.

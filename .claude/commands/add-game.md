---
description: Add game(s) from a PGN file, pasted PGN or a description, then analyse
argument-hint: <file.pgn | pasted PGN | "result vs opponent ...">
---
Add the game(s) given here: $ARGUMENTS

1. If it is a file path → `npm run add -- <path>`. If it is pasted PGN → save it to a temporary file and add that.
   If there are no moves (only a result) → `npm run add -- --manual ...` with the fields the user gave.
2. If the player's side was not detected, ask which colour the player had (or check config.json `player.pgnNames`).
3. Ask for (or take from the message) what PGN often lacks: event, round, the player's rating, the opponent's rating.
   Set them with `npm run game -- ID key=value`. Never invent values.
4. `npm run analyze` for the new ids, then show: accuracy, opening, key moments.
5. `npm run check`. Remind the user to commit and push to update the website.

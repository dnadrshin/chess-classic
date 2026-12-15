---
description: Add game(s) from a PGN file, pasted PGN or a description, then analyse
argument-hint: <file.pgn | pasted PGN | "result vs opponent ...">
---
Add the game(s) given here: $ARGUMENTS

1. If it is a file path → `npm run add -- <path>`. If it is pasted PGN → save it to a temporary file and add that.
   If there are no moves (only a result) → `npm run add -- --manual ...` with the fields the user gave.
2. If the player's side was not detected, ask which colour the player had (or check config.json `player.pgnNames`).
3. Go through `docs/adding-games.md` for each new game:
   - colour and result against the official pairings/results;
   - event name with season/year, round, time control from the organiser;
   - the player's and the opponent's ratings from the list in force on the game's month, same scale for
     `myRating` and `opp`, FIDE separately in `myFide` / `oppFide`
     (FIDE: ratings.fide.com profile; national: `nationalRating.searchUrl` from config.json and the country guide
     `docs/ratings-<country>.md`, e.g. `docs/ratings-netherlands.md` for KNSB);
   - opponent name `Last, First`; `oppFideId` / `oppNationalId` only when the rating on that month confirms the person.
   Set values with `npm run game -- ID key=value`. Never invent values: what can't be confirmed stays empty —
   list it for the user. Space requests to ratings.fide.com at least 2.5 s apart.
4. `npm run analyze` for the new ids, then show: accuracy, opening, key moments.
5. `npm run check`. Remind the user to commit and push to update the website.

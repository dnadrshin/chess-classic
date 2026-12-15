# Netherlands: KNSB national rating

How to fill ratings and opponent IDs for games played in the Netherlands. Supplements
[adding-games.md](adding-games.md). Everything below was checked against the KNSB data at ratingviewer.nl in
December 2026. The site has no official API documentation, so the JSON endpoints may change.

## config.json

```json
"nationalRating": {
  "label": "KNSB",
  "profileUrl": "https://ratingviewer.nl/players/{id}",
  "searchUrl": "https://ratingviewer.nl/players/find/{name}.json"
},
"player": { "nationalId": 1234567 }
```

`{id}` is the KNSB **relatienummer** (membership number), the ID everything below uses.

## Where the data is

[ratingviewer.nl](https://ratingviewer.nl) shows the official KNSB rating data. No login or User-Agent is needed.
Please keep it polite: one request at a time, a short pause in loops.

| what | request |
|---|---|
| find a player by surname | `GET https://ratingviewer.nl/players/find/<surname>.json` → `relatienummer`, first name, initials, `publish` |
| player card | `GET https://ratingviewer.nl/players/view/<relatienummer>.json` → name, `fide_id`, federation, clubs |
| rating on every list | `GET https://ratingviewer.nl/metrics/forRelatienr/<relatienummer>.json` → per list: `rating`, `rating_list` (start), `rating_delta`, `num_played`, `lpr`, `avg_opponent` |
| all lists | `GET https://ratingviewer.nl/rating-lists/index.json` → `list_id`, `year`, `month`, `category` |
| games processed in a list | `GET https://ratingviewer.nl/matches/index/<relatienummer>.json?rating_list_id=<list_id>` → date, colour, result, opponent, opponent's relatienummer and FIDE ID |
| the same with ratings | `GET https://ratingviewer.nl/metrics/matches/<relatienummer>/<list_id>.json` → the opponent rating used and the change per game |
| events in a list | `GET https://ratingviewer.nl/tournaments/for-player-on-list/<relatienummer>/<list_id>.json` |

Categories: **`C` = classical**, `R` = rapid. Separate lists, separate ratings.

`matches/index` is the most useful one: it gives the date, colour, result, opponent and the opponent's rating at the
time of the game. Missing games, wrong dates and swapped colours in your database can all be corrected from it.

## Filling a game

1. **`myRating`** — the player's KNSB rating from the list in force on the date of the game: the latest list with
   a month ≤ the game's month (`metrics/forRelatienr`, field `rating`). A list dated 1 November covers games
   played in November.
2. **`opp`** — the opponent's KNSB rating **as KNSB used it** (`opponent_rating` in `metrics/matches`), once the game
   has been processed. Until then, take the opponent's rating on the list in force on the game's date. A crosstable
   may print the FIDE rating or an older one. The two scales differ by up to 100–150 points in either direction.
3. **`oppFide`** — the FIDE standard rating separately (ratings.fide.com), not in `opp`.
4. **`oppNationalId`** — the opponent's relatienummer, only when confirmed: the rating on the list for the game's
   month matches `opp`, or there is only one player with that name. Namesakes are common (fathers and sons,
   siblings in the same club).
5. **Foreign opponents without a KNSB rating**: KNSB then uses their FIDE rating, so `opp` = their FIDE rating.

## Things that are easy to get wrong

- **A game is not always on the next month's list.** KNSB processes an event when the organiser submits it. Team
  leagues usually submit monthly or in two-month blocks, some clubs a month or more late, and one event can be split
  across lists. Check which list actually contains the game (`matches/index` per list) instead of assuming
  "month of the game + 1". The first digits of a `tournament_id` (`YYYYMM…`) are the submission month; the game
  goes on the list after that.
- **The expected score is computed from the rating on the date of the game**, even when the game is processed on
  a later list (field `player_rating_date` in `matches/index`).
- **Expected score is a normal curve, not the FIDE table**: `We = Φ(0.0035 · (own − opponent))`, with no 400-point
  cap. This matches KNSB's numbers to within 0.005 per game. The FIDE table is off by up to 3 points per list on
  large rating gaps.
- **K-factor** (KNSB *Rekenregels*, §7):

  | | juniors (up to and including category A) | adults |
  |---|---|---|
  | fewer than 30 rated games (juniors) / 75 (adults) | 216 / √games | 216 / √games |
  | rating ≤ 2100 | 40 | 25 |
  | 2100 – 2400 | 40 − (rating − 2100) / 10 | 25 − (rating − 2100) / 20 |
  | rating ≥ 2400 | 10 | 10 |

- **LPR cap** (§9.2.1): a rising rating can't go above the performance of the games processed on that list
  (field `lpr`), and a falling one can't go below it. "Rating + sum of changes" forecasts can overshoot.
- **Rounding**: each list publishes `round(start + Σ changes)`, and the next list starts from that integer.
- **`last_update` in `rating-lists/index`** is the last time a list was *recalculated* (KNSB recalculates the previous
  list together with a new one), not when it was first published.

## Players who chose not to be listed

Some players have their card set to not public. `players/find` and `players/view` don't return them, while games
and ratings still reference their relatienummer, and league result pages may show them as "Anoniem". The `publish`
flag decides this, not `anoniem`. Decide yourself whether to show such an opponent's name on your public site.
They chose not to be listed in the KNSB viewer.

## FIDE for Dutch players

FIDE and KNSB are separate ratings with separate lists. The KNSB card gives `fide_id`. FIDE ratings and per-period
calculations are on `https://ratings.fide.com/profile/<fide_id>`. Wait at least 2.5 s between requests there.

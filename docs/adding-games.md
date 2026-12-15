# Adding a game: checklist

`npm run add` takes what the PGN says. PGN headers are often incomplete or wrong (a FIDE rating where the national
one is meant, last year's rating, a misspelt event, swapped names). This checklist is how to get a record that the
statistics can trust. Claude Code follows it in `/add-game`.

The golden rule: **never guess**. If a value can't be confirmed, leave the field out. An empty field is honest;
a wrong one silently skews `npm run stats` and sends readers to the wrong person's profile.

## 1. The game itself

- [ ] **Colour and result** — check against the official pairings or results page, not only the scoresheet:
      names on scoresheets get swapped. `result` is from the player's side (`win` / `loss` / `draw`).
- [ ] **Date** — the day the game was played (`YYYY-MM-DD`), not the date the PGN was exported.
- [ ] **Moves** — if the PGN stops early (scoresheet not kept in time trouble), keep what there is; `npm run add`
      reports where parsing stopped. Don't reconstruct moves from memory.
- [ ] **Clock times** — if the event was broadcast, import from the broadcast rather than a bare PGN: the site then
      shows time usage. `npm run import -- --broadcast <lichess.org/broadcast link>` (Lichess usually shows only the
      top boards) or `--lcc <view.livechesscloud.com link>` (LiveChessCloud shows every board). Both import only the
      player's games; pass `--round N` and `--fmt 90+30`.

## 2. Event

- [ ] **Event name with season or year** — `Club Championship 2026-27`, not `Club Championship`. Without it different
      seasons merge into one row in statistics. Team leagues: include the team and division if the player plays for
      more than one team.
- [ ] **Round** — a number (`--round 5`). For leagues, the match day.
- [ ] **Time control** — from the organiser's announcement or regulations. Calendars and PGN `TimeControl` tags are
      often wrong. Format: `90+30` (minutes + seconds increment), `90+30+30` (extra 30 min after move 40).
- [ ] **Type** — `classic`, `rapid`, `blitz` is derived from the time control; override with `--type` if the
      event's official category differs.
- [ ] **Rated or not** — a friendly, a training game or a round the regulations declare unrated: add with `--unrated`
      (or `npm run game -- <id> rated=false`). The game stays in results and openings but not in W−We, where it
      would count as if rating points had been at stake. Casual Lichess games and unrated chess.com games get this
      automatically.

## 3. Ratings — at the time of the game

Ratings are published as monthly lists. Use **the list in force on the date of the game**, not today's rating.

- [ ] **The player's own rating** → `myRating` (main scale) and `myFide` (FIDE standard, if different).
- [ ] **The opponent's rating** → `opp` (same scale as `myRating`) and `oppFide`.
- [ ] **Same scale.** `opp` and `myRating` must be on the same scale — both national or both FIDE — or the expected
      score (W−We) in `npm run stats` is meaningless. National and FIDE ratings of the same person can differ by
      100+ points.
- [ ] **The number the federation used.** When the national federation publishes its rating calculation, take the
      opponent's rating from there. A crosstable may print a different (older, or FIDE) number.
- [ ] **Unrated opponent** — leave `opp` out. Don't use a rating from another time control (rapid, online).

Where to look:

| what | where |
|---|---|
| FIDE rating, history, federation, birth year | `https://ratings.fide.com/profile/<FIDE ID>` (rating history and per-period calculations are on the profile) |
| FIDE ID by name | search on `https://ratings.fide.com` |
| National rating | your federation's rating database — set `nationalRating.searchUrl` and `profileUrl` in `config.json`. Country guides: [Netherlands (KNSB)](ratings-netherlands.md) |
| Event, pairings, time control | organiser's website, chess-results.com, the federation's league site |

ratings.fide.com blocks clients that send many requests in a row: if you script anything against it, wait at least
2.5 s between requests. An empty (few-byte) response means you are blocked, not that there is no data.

## 4. Opponent identity

- [ ] **Name** as `Last, First` (the PGN convention), spelled as in the federation database.
- [ ] **IDs only when confirmed** — `oppFideId`, `oppNationalId`. Namesakes are common (fathers and sons, cousins in
      the same club). Confirm by checking that the rating on the month of the game matches; if it doesn't, or there
      are several candidates, leave the ID out. A wrong ID links the site to a different person.

## 5. After adding

```sh
npm run game -- <id> myRating=1850 opp=1910 oppFide=1874 event="Spring Open 2026" round=4
npm run analyze -- --id <id>
npm run check
```

Then commit and push: the site updates on the next deploy.

## Privacy

Everything in `data/games.json` is published. Facts about the game belong there; opinions, plans, notes about people
belong in `analysis/` (git-ignored). Opponents are real people, often minors — think about whether their full names
should be public on your site.

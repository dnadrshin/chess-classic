# analysis/ — private notes

Only `site/` is published to the website. This folder is for your own notes (as the player, a coach or a parent):

- `analysis.md` — game-by-game reviews (start from `templates/analysis.md`)
- `recommendations.md` — current training priorities, max 5 (start from `templates/recommendations.md`)
- `stats.md` — output of `npm run stats -- --md analysis/stats.md`

Everything here except this README and `templates/` is **git-ignored**, so it does not end up in a public repository.
Remove the `analysis/*` lines from `.gitignore` if your repository is private and you want the notes versioned.

⚠️ Whatever is in `data/games.json` IS published (it becomes `site/games.js`). Keep comments about the player,
opponents, rating plans etc. here, not in games.json.

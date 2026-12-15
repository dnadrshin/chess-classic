#!/usr/bin/env node
// Add games.
//
//   npm run add -- games.pgn                 add every game from a PGN file (one or many games)
//   npm run add -- games.pgn --event "Club championship 2026" --type classic
//   pbpaste | npm run add -- -               read PGN from stdin
//   npm run add -- --manual --date 2026-12-01 --color white --result win \
//        --opp-name "Smith, John" --opp 1850 --fmt 90+30 --event "Open 2026" --round 3
//                                           a game without moves (only the result is known)
//
// Options for PGN: --color white|black (if the player's name is not in the PGN), --type classic|rapid|blitz,
// --event, --round, --fmt, --opp-fide N, --source "where it came from",
// --unrated (not rated by any federation: friendly, unrated round — kept out of W−We in stats).
// After adding: npm run analyze
const fs = require("fs");
const { parse, num } = require("./lib/args");
const store = require("./lib/store");
const { addPgnText, typeFromFmt } = require("./lib/importer");

const a = parse(process.argv.slice(2), ["manual", "unrated"]);
const games = store.loadGames({ forWrite: true });

if (a.manual) {
  for (const k of ["date", "color", "result"]) if (!a[k]) { console.error(`--${k} is required for --manual`); process.exit(1); }
  if (!["white", "black"].includes(a.color)) { console.error("--color must be white or black"); process.exit(1); }
  if (!["win", "loss", "draw"].includes(a.result)) { console.error("--result must be win, loss or draw"); process.exit(1); }
  const g = {
    id: store.nextId(games), date: a.date, type: a.type || typeFromFmt(a.fmt), fmt: a.fmt || null,
    event: a.event || null, round: num(a.round) ?? null, color: a.color, result: a.result,
    oppName: a.oppName || null, opp: num(a.opp) ?? null, acc: null, moves: null,
  };
  if (a.oppFide) g.oppFide = num(a.oppFide);
  if (a.myRating) g.myRating = num(a.myRating);
  if (a.unrated) g.rated = false;
  for (const k of Object.keys(g)) if (g[k] === null && !["acc", "opp", "moves"].includes(k)) delete g[k];
  games.push(g);
  store.saveGames(games);
  console.log(`added #${g.id}: ${g.date} ${g.color} ${g.result} vs ${g.oppName || "?"}`);
  process.exit(0);
}

const file = a._[0];
if (!file) { console.error("usage: npm run add -- <file.pgn | -> [--event ...]  or  npm run add -- --manual ..."); process.exit(1); }
const text = file === "-" ? fs.readFileSync(0, "utf8") : fs.readFileSync(file, "utf8");
const opts = { color: a.color, type: a.type, event: a.event, round: num(a.round), fmt: a.fmt, result: a.result,
  oppFide: num(a.oppFide), source: a.source, rated: a.unrated ? false : undefined };
const { added, skipped, clocked } = addPgnText(games, text, opts, store.nextId(games));
for (const s of skipped) console.log("  skip: " + s);
if (!added.length && !clocked.length) { console.log("nothing added"); process.exit(0); }
store.saveGames(games.concat(added));
if (!added.length) { console.log(`\nclocks added to ${clocked.length} game(s); nothing new.`); process.exit(0); }
for (const g of added) console.log(`added #${g.id}: ${g.date} ${g.type} ${g.fmt || ""} ${g.color} ${g.result} vs ${g.oppName || "?"}${g.opp ? ` (${g.opp})` : ""}`);
console.log(`\n${added.length} game(s) added. Next: npm run analyze`);

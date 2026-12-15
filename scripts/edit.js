#!/usr/bin/env node
// Show, change or remove a game.
//
//   npm run game -- 12                               show game #12 (without the long arrays)
//   npm run game -- 12 opp=1850 oppName="Smith, John" event="Open 2026" round=3
//   npm run game -- 12 oppFide=null                  remove a field
//   npm run game -- 12 rated=false                   unrated game: left out of W−We (rated=true puts it back)
//   npm run game -- 12 --delete                      delete the game
//   npm run game -- list [--last 20]                 short list of games
//
// Numbers are stored as numbers; "null" removes the field. After changing moves run: npm run analyze -- --id 12
const store = require("./lib/store");

const argv = process.argv.slice(2);
const games = store.loadGames();

if (!argv.length || argv[0] === "list") {
  const li = argv.indexOf("--last");
  const n = li >= 0 ? +argv[li + 1] : 30;
  for (const g of games.slice(0, n)) {
    console.log(`#${String(g.id).padEnd(4)} ${g.date || "?"}  ${(g.type || "").padEnd(7)} ${(g.color || "").padEnd(5)} ${(g.result || "").padEnd(4)}  ` +
      `${(g.oppName || "?").slice(0, 24).padEnd(24)} ${String(g.opp ?? "").padEnd(5)} ${g.acc != null ? g.acc + "%" : "  — "}  ${g.event || ""}${g.round != null ? " R" + g.round : ""}${g.rated === false ? "  (unrated)" : ""}`);
  }
  console.log(`(${games.length} games total)`);
  process.exit(0);
}

const g = store.findGame(games, argv[0]);
const sets = argv.slice(1);
if (sets.length && store.usingDemo()) {
  console.error("These are the demo games (data/demo-games.json) — add your own first: npm run add -- <file.pgn>");
  process.exit(1);
}

if (sets.includes("--delete")) {
  games.splice(games.indexOf(g), 1);
  store.saveGames(games);
  console.log(`deleted #${g.id} (${g.date} vs ${g.oppName || "?"})`);
  process.exit(0);
}

if (!sets.length) {
  const short = { ...g };
  if (short.evals) short.evals = `[${short.evals.length} values]`;
  if (short.clocks) short.clocks = `[${short.clocks.length} values]`;
  console.log(JSON.stringify(short, null, 2));
  process.exit(0);
}

for (const s of sets) {
  const i = s.indexOf("=");
  if (i < 0) { console.error(`expected key=value, got "${s}"`); process.exit(1); }
  const k = s.slice(0, i), v = s.slice(i + 1);
  if (k === "id") { console.error("id cannot be changed"); process.exit(1); }
  if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(k) || ["__proto__", "constructor", "prototype"].includes(k)) { console.error(`bad field name "${k}"`); process.exit(1); }
  if (v === "null" || v === "" || (k === "rated" && v === "true")) delete g[k];
  else if (/^-?\d+(\.\d+)?$/.test(v) && k !== "date") g[k] = +v;
  else if (v === "true" || v === "false") g[k] = v === "true";
  else g[k] = v;
}
if (sets.some(s => s.startsWith("moves="))) { delete g.evals; delete g.summary; g.acc = null; }
store.saveGames(games);
console.log(`updated #${g.id}`);

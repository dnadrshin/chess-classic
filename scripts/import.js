#!/usr/bin/env node
// Import online games (they come with clocks, so time usage can be analysed too).
//
//   npm run import -- --lichess <user> [--max 50] [--since 2026-11-01] [--type rapid]
//   npm run import -- --chesscom <user> --month 2026-11 [--type rapid]
//
// Usernames default to player.lichess / player.chesscom in config.json. --type filters by
// classic|rapid|blitz (bullet and daily games are skipped by default).
// Online games are often many — consider importing only one time control you care about.
const { parse, num } = require("./lib/args");
const store = require("./lib/store");
const { load: loadConfig } = require("./lib/config");
const { addPgnText, fmtFromTimeControl, typeFromFmt } = require("./lib/importer");
const pgn = require("./lib/pgn");

const a = parse(process.argv.slice(2));
const cfg = loadConfig();
// A neutral User-Agent: chess.com requires one; do not put names or e-mails here.
const UA = { "User-Agent": "chess-games-site/1.0" };

async function lichess(user) {
  const q = new URLSearchParams({ max: String(num(a.max) || 50), clocks: "true", evals: "false", opening: "false" });
  if (a.since) q.set("since", String(Date.parse(a.since)));
  if (a.type) q.set("perfType", a.type === "classic" ? "classical" : a.type);
  const r = await fetch(`https://lichess.org/api/games/user/${encodeURIComponent(user)}?${q}`, { headers: { ...UA, Accept: "application/x-chess-pgn" } });
  if (!r.ok) throw new Error(`lichess: HTTP ${r.status}`);
  const text = await r.text();
  if (text.trimStart().startsWith("<")) throw new Error(`lichess returned a web page instead of PGN — check the username "${user}"`);
  return text;
}

async function chesscom(user) {
  if (!/^\d{4}-\d{2}$/.test(a.month || "")) throw new Error("chess.com needs --month YYYY-MM");
  const [y, m] = a.month.split("-");
  const r = await fetch(`https://api.chess.com/pub/player/${encodeURIComponent(user.toLowerCase())}/games/${y}/${m}`, { headers: UA });
  if (!r.ok) throw new Error(`chess.com: HTTP ${r.status}`);
  const data = await r.json();
  return (data.games || []).filter(g => g.rules === "chess" && g.pgn).map(g => g.pgn).join("\n\n");
}

(async () => {
  let text, source;
  if (a.lichess) { const u = a.lichess === true ? cfg.player.lichess : a.lichess; text = await lichess(u); source = "lichess"; }
  else if (a.chesscom) { const u = a.chesscom === true ? cfg.player.chesscom : a.chesscom; text = await chesscom(u); source = "chess.com"; }
  else { console.error("usage: npm run import -- --lichess <user> | --chesscom <user> --month YYYY-MM"); process.exit(1); }

  // keep only the wanted time class; skip bullet/daily unless asked
  const wanted = pgn.splitGames(text).filter(one => {
    const t = typeFromFmt(fmtFromTimeControl(pgn.headers(one).TimeControl));
    const tc = pgn.headers(one).TimeControl || "";
    if (tc.includes("/") && !tc.startsWith("40/")) return false;           // daily ("1/86400")
    const base = parseInt(tc, 10);
    if (!a.type && base && base < 180) return false;                       // bullet
    return !a.type || a.type === t;
  });
  const games = store.loadGames();
  const { added, skipped } = addPgnText(games, wanted.join("\n\n"), { source }, store.nextId(games));
  for (const s of skipped.filter(s => !s.endsWith("already in the database"))) console.log("  skip: " + s);
  const dup = skipped.filter(s => s.endsWith("already in the database")).length;
  if (added.length) store.saveGames(games.concat(added));
  console.log(`${source}: ${wanted.length} game(s) fetched, ${added.length} added, ${dup} already there.`);
  if (added.length) console.log("Next: npm run analyze");
})().catch(e => { console.error(e.message || e); process.exit(1); });

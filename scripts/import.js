#!/usr/bin/env node
// Import online games (they come with clocks, so time usage can be analysed too).
//
//   npm run import -- --lichess <user> [--max 50] [--since 2026-11-01] [--type rapid]
//   npm run import -- --chesscom <user> --month 2026-11 [--type rapid]
//   npm run import -- --broadcast <lichess broadcast link> [--round 3] [--fmt 90+30]
//   npm run import -- --lcc <view.livechesscloud.com link> [--round 3] [--fmt 90+30]
//
// Broadcasts are the main source of classical games with clocks. Only the player's games are
// imported (matched by player.pgnNames). A Lichess link to one round imports that round, a link to
// the tournament imports all rounds. LiveChessCloud shows every board, not just the top ones.
// Broadcasts rarely carry the time control: pass --fmt, or set it later with npm run game.
//
// Usernames default to player.lichess / player.chesscom in config.json. --type filters by
// classic|rapid|blitz (bullet and daily games are skipped by default).
// Online games are often many — consider importing only one time control you care about.
const { parse, num } = require("./lib/args");
const store = require("./lib/store");
const { load: loadConfig } = require("./lib/config");
const { addPgnText, fmtFromTimeControl, typeFromFmt, isPlayer } = require("./lib/importer");
const bc = require("./lib/broadcast");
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
  return (data.games || []).filter(g => g.rules === "chess" && g.pgn)
    .map(g => (g.rated === false ? '[Rated "false"]\n' : "") + g.pgn).join("\n\n");
}

async function get(url, kind = "text") {
  const r = await fetch(url, { headers: UA });
  if (!r.ok) { const e = new Error(`${url}: HTTP ${r.status}`); e.status = r.status; throw e; }
  return kind === "json" ? r.json() : r.text();
}

const playerGames = text => pgn.splitGames(text).filter(one => {
  const h = pgn.headers(one);
  return isPlayer(h.White, cfg) || isPlayer(h.Black, cfg);
});

async function broadcast(input) {
  const ref = bc.parseLichessBroadcast(input);
  if (!ref) throw new Error("--broadcast needs a lichess.org/broadcast/... link (a round or the tournament) or an 8-character id");
  let text;
  if (ref.roundId) text = await get(`https://lichess.org/api/broadcast/round/${ref.roundId}.pgn`);
  else if (ref.tourId) text = await get(`https://lichess.org/api/broadcast/${ref.tourId}.pgn`);
  else {
    try { text = await get(`https://lichess.org/api/broadcast/round/${ref.id}.pgn`); }
    catch (e) { if (e.status !== 404) throw e; text = await get(`https://lichess.org/api/broadcast/${ref.id}.pgn`); }
  }
  if (text.trimStart().startsWith("<")) throw new Error("lichess returned a web page instead of PGN — check the link");
  let games = playerGames(text);
  if (a.round) games = games.filter(one => parseInt(pgn.headers(one).Round, 10) === +a.round);
  return games;
}

async function lcc(input) {
  const uuid = bc.parseLcc(input);
  if (!uuid) throw new Error("--lcc needs a view.livechesscloud.com link or the tournament id (a uuid)");
  const meta = await get(`https://lookup.livechesscloud.com/meta/${uuid}`, "json");
  if (!meta.host || !/^[a-z0-9.-]+$/i.test(meta.host)) throw new Error("LiveChessCloud: tournament not found");
  const base = `https://${meta.host}/get/${uuid}`;
  const t = await get(`${base}/tournament.json`, "json");
  if (t.timecontrol) console.log(`time control announced by the broadcast: ${t.timecontrol}`);
  if (Array.isArray(t.eboards)) console.log(`electronic boards: ${t.eboards.length} (games on other boards are not broadcast)`);
  const rounds = a.round ? [+a.round] : t.rounds.map((_, i) => i + 1);
  const out = [];
  for (const r of rounds) {
    let day;
    try { day = await get(`${base}/round-${r}/index.json`, "json"); } catch (e) { if (e.status === 404) continue; throw e; }
    for (let i = 0; i < (day.pairings || []).length; i++) {
      const p = day.pairings[i];
      if (!isPlayer(bc.lccName(p.white), cfg) && !isPlayer(bc.lccName(p.black), cfg)) continue;
      const game = await get(`${base}/round-${r}/game-${i + 1}.json`, "json");
      // boards without an e-board come back empty ("NOTPLAYED", no moves): nothing to import
      if (!game.moves || !game.moves.length) { console.log(`  R${r} board ${i + 1}: no moves in the broadcast (${game.result || "?"}; not an electronic board?)`); continue; }
      out.push(bc.lccToPgn({ t, round: r, day, board: i + 1, game }));
    }
  }
  return out;
}

(async () => {
  let text, source;
  if (a.broadcast || a.lcc) {
    const list = a.broadcast ? await broadcast(a.broadcast) : await lcc(a.lcc);
    source = a.broadcast ? "lichess broadcast" : "livechesscloud";
    if (!list.length) { console.log(`${source}: no games of ${cfg.player.name} found (names tried: ${cfg.player.pgnNames.join("; ")})`); return; }
    const games = store.loadGames({ forWrite: true });
    const opts = { source, fmt: a.fmt, type: a.type, event: a.event };
    const { added, skipped, clocked } = addPgnText(games, list.join("\n\n"), opts, store.nextId(games));
    for (const s of skipped.filter(s => !s.endsWith("already in the database"))) console.log("  skip: " + s);
    if (added.length || clocked.length) store.saveGames(games.concat(added));
    for (const g of added) console.log(`added #${g.id}: ${g.date} R${g.round ?? "?"} ${g.color} ${g.result} vs ${g.oppName || "?"}${g.opp ? ` (${g.opp})` : ""}${g.clocks ? ", with clocks" : ""}`);
    console.log(`${source}: ${list.length} game(s) found, ${added.length} added, ${clocked.length} got clocks, ${list.length - added.length - clocked.length} skipped.`);
    if (added.length) {
      if (added.some(g => !g.fmt)) console.log("No time control in the broadcast — set it: npm run game -- <id> fmt=90+30 type=classic");
      console.log("Ratings in a broadcast are usually FIDE: check myRating/opp (docs/adding-games.md). Next: npm run analyze");
    }
    return;
  }
  if (a.lichess) { const u = a.lichess === true ? cfg.player.lichess : a.lichess; text = await lichess(u); source = "lichess"; }
  else if (a.chesscom) { const u = a.chesscom === true ? cfg.player.chesscom : a.chesscom; text = await chesscom(u); source = "chess.com"; }
  else { console.error("usage: npm run import -- --lichess <user> | --chesscom <user> --month YYYY-MM | --broadcast <link> | --lcc <link>"); process.exit(1); }

  // keep only the wanted time class; skip bullet/daily unless asked
  const wanted = pgn.splitGames(text).filter(one => {
    const t = typeFromFmt(fmtFromTimeControl(pgn.headers(one).TimeControl));
    const tc = pgn.headers(one).TimeControl || "";
    if (tc.includes("/") && !tc.startsWith("40/")) return false;           // daily ("1/86400")
    const base = parseInt(tc, 10);
    if (!a.type && base && base < 180) return false;                       // bullet
    return !a.type || a.type === t;
  });
  const games = store.loadGames({ forWrite: true });
  const { added, skipped, clocked } = addPgnText(games, wanted.join("\n\n"), { source }, store.nextId(games));
  for (const s of skipped.filter(s => !s.endsWith("already in the database"))) console.log("  skip: " + s);
  const dup = skipped.filter(s => s.endsWith("already in the database")).length;
  if (added.length || clocked.length) store.saveGames(games.concat(added));
  console.log(`${source}: ${wanted.length} game(s) fetched, ${added.length} added, ${dup} already there${clocked.length ? ` (${clocked.length} of them got clocks)` : ""}.`);
  if (added.length) console.log("Next: npm run analyze");
})().catch(e => { console.error(e.message || e); process.exit(1); });

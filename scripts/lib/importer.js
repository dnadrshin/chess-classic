// Turns PGN games into records in data/games.json.
const pgn = require("./pgn");
const { load: loadConfig } = require("./config");

const norm = s => (s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9а-яё]+/g, " ").trim();

function isPlayer(name, cfg) {
  const n = norm(name);
  if (!n) return false;
  return cfg.player.pgnNames.concat(cfg.player.chesscom || [], cfg.player.lichess || [])
    .filter(Boolean).some(p => { const q = norm(p); return q && (n === q || n.includes(q)); });
}

// "5400+30" → "90+30"; "40/5400+30:1800+30" → "90+30+30"; "600" → "10+0"; "-" / "?" → null
function fmtFromTimeControl(tc) {
  if (!tc || /^[-?]$/.test(tc)) return null;
  const parts = tc.split(":");
  const m = parts[0].match(/^(?:\d+\/)?(\d+)(?:\+(\d+))?$/);
  if (!m) return tc;
  const base = +m[1], inc = m[2] ? +m[2] : 0;
  const mins = base % 60 === 0 ? base / 60 : +(base / 60).toFixed(1);
  let fmt = `${mins}+${inc}`;
  const m2 = parts[1] && parts[1].match(/^(\d+)/);
  if (m2) fmt += `+${Math.round(+m2[1] / 60)}`;
  return fmt;
}

// FIDE-style split by expected duration of a 60-move game: ≥60 min classic, ≥10 rapid, else blitz.
function typeFromFmt(fmt) {
  const m = fmt && fmt.match(/^(\d+(?:\.\d+)?)\+(\d+)(?:\+(\d+))?/);
  if (!m) return "classic";
  const total = +m[1] + (+m[2] * 60) / 60 + (m[3] ? +m[3] : 0);
  return total >= 60 ? "classic" : total >= 10 ? "rapid" : "blitz";
}

const intOrNull = s => (s && /^\d+$/.test(s) && +s > 0 ? +s : null);

// opts: { color, type, event, round, source } overrides. Returns { game } or { error }.
function fromPgn(text, opts = {}, cfg = loadConfig()) {
  const h = pgn.headers(text);
  const { sans, clocks, error } = pgn.parseMoves(pgn.movetext(text), h.FEN);
  if (h.FEN || (h.SetUp === "1")) return { error: "games from a custom start position (FEN) are not supported" };
  let color = opts.color;
  if (!color) {
    const w = isPlayer(h.White, cfg), b = isPlayer(h.Black, cfg);
    if (w && !b) color = "white"; else if (b && !w) color = "black";
    else return { error: `cannot tell which side is ${cfg.player.name} (White: "${h.White}", Black: "${h.Black}") — add the name to player.pgnNames in config.json or pass --color` };
  }
  const white = color === "white";
  const res = h.Result;
  const result = res === "1/2-1/2" ? "draw" : res === "1-0" ? (white ? "win" : "loss") : res === "0-1" ? (white ? "loss" : "win") : opts.result;
  if (!result) return { error: `unknown result "${res}" — pass --result win|loss|draw` };
  const fmt = opts.fmt || fmtFromTimeControl(h.TimeControl);
  const date = (h.Date || h.UTCDate || "").replace(/\./g, "-");
  const oppName = (white ? h.Black : h.White) || null;
  const site = h.Site || "";
  const game = {
    date: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : (opts.date || date.replace(/-\?\?/g, "") || null),
    type: opts.type || typeFromFmt(fmt),
    fmt,
    event: opts.event || h.BroadcastName || (h.Event && !/^(\?|Casual|Rated|Live Chess)/i.test(h.Event) ? h.Event : null) || null,
    round: opts.round ?? (h.Round && /^\d+/.test(h.Round) ? parseInt(h.Round, 10) : null),
    color,
    result,
    oppName: oppName && oppName !== "?" ? oppName : null,
    opp: intOrNull(white ? h.BlackElo : h.WhiteElo),
    myRating: intOrNull(white ? h.WhiteElo : h.BlackElo),
    acc: null,
    source: opts.source || null,
    url: /^https?:\/\//.test(site) ? site : /^https?:\/\//.test(h.Link || "") ? h.Link : null,
    moves: sans.length ? pgn.sansToText(sans) : null,
  };
  if (h.WhiteFideId || h.BlackFideId) game.oppFideId = intOrNull(white ? h.BlackFideId : h.WhiteFideId);
  if (opts.oppFide) game.oppFide = opts.oppFide;
  // Unrated games (casual online games, friendlies, unrated rounds) stay out of the W−We statistics.
  if (opts.rated === false || /^casual\b/i.test(h.Event || "") || /^(false|0|no)$/i.test(h.Rated || "")) game.rated = false;
  if (clocks) game.clocks = clocks;
  for (const k of Object.keys(game)) if (game[k] === null && !["acc", "opp", "moves"].includes(k)) delete game[k];
  return { game, warning: error };
}

function sameGame(a, b) {
  if (a.url && b.url) return a.url === b.url;
  return a.date === b.date && a.color === b.color && (a.moves || "") === (b.moves || "") && (a.moves || a.oppName === b.oppName);
}

// Adds PGN text (one or many games). Returns { added: [games], skipped: [msgs], clocked: [games] }.
// A game already in the database without clocks gets them from a PGN with the same moves
// (typical: added from a scoresheet first, a broadcast with [%clk] found later). Such games are
// changed in place in `games` and listed in `clocked`; the caller saves when added or clocked is non-empty.
function addPgnText(games, text, opts, nextId, cfg) {
  const added = [], skipped = [], clocked = [];
  let id = nextId;
  for (const one of pgn.splitGames(text)) {
    const h = pgn.headers(one);
    const label = `${h.Date || "?"} ${h.White || "?"} – ${h.Black || "?"}`;
    const { game, error, warning } = fromPgn(one, opts, cfg);
    if (error) { skipped.push(`${label}: ${error}`); continue; }
    if (warning) skipped.push(`${label}: warning — ${warning} (kept the moves before it)`);
    const dup = games.concat(added).find(g => sameGame(g, game));
    if (dup) {
      if (game.clocks && !dup.clocks && dup.moves && dup.moves === game.moves) {
        dup.clocks = game.clocks;
        clocked.push(dup);
        skipped.push(`${label}: already in the database — clocks added to #${dup.id}`);
      } else skipped.push(`${label}: already in the database`);
      continue;
    }
    game.id = id++;
    added.push(game);
  }
  return { added, skipped, clocked };
}

module.exports = { fromPgn, addPgnText, fmtFromTimeControl, typeFromFmt, isPlayer };

// Tournament broadcasts: Lichess Broadcast and LiveChessCloud.
// Pure helpers here (URL parsing, LiveChessCloud → PGN); network calls live in scripts/import.js.

// Lichess broadcast link or id → { roundId } | { tourId } | { id } (bare id: round or tour, unknown).
//   https://lichess.org/broadcast/<tour-slug>/<round-slug>/<roundId>[/<gameId>]  → round
//   https://lichess.org/broadcast/<tour-slug>/<tourId>                           → whole tournament
function parseLichessBroadcast(input) {
  const s = String(input || "").trim();
  if (/^[A-Za-z0-9]{8}$/.test(s)) return { id: s };
  const m = s.match(/lichess\.org\/broadcast\/([^?#]+)/);
  if (!m) return null;
  const parts = m[1].split("/").filter(Boolean);
  const isId = p => /^[A-Za-z0-9]{8}$/.test(p || "");
  if (parts.length >= 3 && isId(parts[2])) return { roundId: parts[2] };
  if (parts.length === 2 && isId(parts[1])) return { tourId: parts[1] };
  return null;
}

// LiveChessCloud link or tournament uuid → uuid.
//   https://view.livechesscloud.com/#3f7ab8f7-b59f-46ab-85ee-07941a27f65b
function parseLcc(input) {
  const m = String(input || "").match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
  return m ? m[0].toLowerCase() : null;
}

// LiveChessCloud player object → "Last, First" (middle part such as "van der" goes after the first name).
function lccName(p) {
  if (!p) return "?";
  const first = [p.fname, p.mname].filter(Boolean).join(" ");
  return p.lname ? (first ? `${p.lname}, ${first}` : p.lname) : first || "?";
}

const clk = sec => {
  const s = Math.max(0, Math.round(sec));
  return `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
};
const q = v => String(v ?? "?").replace(/["\\]/g, "");

// One LiveChessCloud game → PGN with [%clk]. Moves come as "SAN remaining+spent" (seconds).
//   t: tournament.json, round: round number, day: round-N/index.json, board: 1-based, game: round-N/game-B.json
function lccToPgn({ t, round, day, board, game }) {
  const pair = day.pairings[board - 1];
  const result = ["1-0", "0-1", "1/2-1/2"].includes(pair.result) ? pair.result : "*";
  const h = [
    ["Event", t.name], ["Site", t.location], ["Date", (day.date || "????-??-??").replace(/-/g, ".")],
    ["Round", `${round}.${board}`], ["White", lccName(pair.white)], ["Black", lccName(pair.black)], ["Result", result],
  ];
  if (pair.white && pair.white.fideid) h.push(["WhiteFideId", pair.white.fideid]);
  if (pair.black && pair.black.fideid) h.push(["BlackFideId", pair.black.fideid]);
  if (t.timecontrol && typeof t.timecontrol === "string") h.push(["TimeControl", t.timecontrol]);
  // "SAN remaining+spent"; "+286" = remaining missing (only the time spent) → no [%clk] for that move, not 0.
  // The last move sometimes carries a clock reset after the game (3310 after 21) → dropped.
  const parts = [], last = [null, null], moves = game.moves || [];
  moves.forEach((m, i) => {
    const [san, time] = String(m).split(" ");
    let rem = time && /^\d+/.test(time) ? parseInt(time, 10) : null;
    if (rem != null && i === moves.length - 1 && last[i % 2] != null && rem > last[i % 2] + 60) rem = null;
    if (rem != null) last[i % 2] = rem;
    parts.push((i % 2 === 0 ? `${i / 2 + 1}. ` : "") + san + (rem != null ? ` {[%clk ${clk(rem)}]}` : ""));
  });
  return h.map(([k, v]) => `[${k} "${q(v)}"]`).join("\n") + "\n\n" + parts.join(" ") + (parts.length ? " " : "") + result;
}

module.exports = { parseLichessBroadcast, parseLcc, lccName, lccToPgn };

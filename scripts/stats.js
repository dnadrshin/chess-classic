#!/usr/bin/env node
// Statistics over the database: results, score vs expectation, openings, time controls,
// opponent strength, quality of play by phase, time usage.
//
//   npm run stats                              all games
//   npm run stats -- --type classic            only one type (classic|rapid|blitz)
//   npm run stats -- --since 2026-06-01 --until 2026-12-31
//   npm run stats -- --event "Open"            event name contains…
//   npm run stats -- --md analysis/stats.md    also write the report as Markdown
//
// Expected score uses the Elo formula on myRating vs opp, so both must be on the same scale
// (both FIDE or both national). Games without both ratings, and unrated games (rated: false),
// are left out of that column.
const fs = require("fs");
const { parse } = require("./lib/args");
const store = require("./lib/store");
const { load: loadConfig } = require("./lib/config");
const { sanList } = require("./lib/pgn");
const ev = require("./lib/evaluate");
const phases = require("./lib/phases");

const a = parse(process.argv.slice(2));
const cfg = loadConfig();
let games = store.loadGames().filter(g => g.result);
if (a.type) games = games.filter(g => g.type === a.type);
if (a.since) games = games.filter(g => (g.date || "") >= a.since);
if (a.until) games = games.filter(g => (g.date || "") <= a.until);
if (a.event) games = games.filter(g => (g.event || "").toLowerCase().includes(String(a.event).toLowerCase()));

const out = [];
const line = (s = "") => out.push(s);
const pts = g => (g.result === "win" ? 1 : g.result === "draw" ? 0.5 : 0);
// Unrated games (rated: false) count in results and openings, but not in W−We: nothing was at stake rating-wise.
const expected = g => (g.rated !== false && g.myRating && g.opp ? 1 / (1 + Math.pow(10, (g.opp - g.myRating) / 400)) : null);
const pct = x => (x == null ? "—" : Math.round(x * 100) + "%");
const sign = x => (x == null ? "—" : (x >= 0 ? "+" : "") + x.toFixed(2));

function table(title, groups, { minN = 1 } = {}) {
  line(`\n## ${title}\n`);
  if (!groups.some(([, list]) => list.length >= minN)) { line("_not enough games_"); return; }
  line("| group | games | +/=/− | score | W−We per game | avg opp | accuracy |");
  line("|---|---:|---:|---:|---:|---:|---:|");
  for (const [name, list] of groups) {
    if (list.length < minN) continue;
    const w = list.filter(g => g.result === "win").length, d = list.filter(g => g.result === "draw").length;
    const l = list.length - w - d;
    const withE = list.filter(g => expected(g) != null);
    const diff = withE.length ? withE.reduce((s, g) => s + pts(g) - expected(g), 0) / withE.length : null;
    const opps = list.filter(g => g.opp);
    const accs = list.filter(g => g.acc != null);
    line(`| ${name} | ${list.length} | ${w}/${d}/${l} | ${pct(list.reduce((s, g) => s + pts(g), 0) / list.length)} | ` +
      `${withE.length ? sign(diff) + ` (n=${withE.length})` : "—"} | ${opps.length ? Math.round(opps.reduce((s, g) => s + g.opp, 0) / opps.length) : "—"} | ` +
      `${accs.length ? (accs.reduce((s, g) => s + g.acc, 0) / accs.length).toFixed(1) + "%" : "—"} |`);
  }
}

const groupBy = (list, key) => {
  const m = new Map();
  for (const g of list) { const k = key(g); if (k == null) continue; if (!m.has(k)) m.set(k, []); m.get(k).push(g); }
  return [...m.entries()].sort((x, y) => y[1].length - x[1].length);
};

line(`# ${cfg.player.name} — statistics`);
line(`\n${games.length} games` + (a.type ? `, type ${a.type}` : "") + (a.since ? `, since ${a.since}` : "") + (a.until ? `, until ${a.until}` : "") + ".");
line("W−We: points scored minus points expected from ratings (Elo formula), per game. Positive = played above rating.");
const unrated = games.filter(g => g.rated === false).length;
if (unrated) line(`${unrated} unrated game(s) (rated: false) are counted in results but not in W−We.`);

table("Overall", [["all", games]]);
table("By type", groupBy(games, g => g.type));
table("By colour", groupBy(games, g => g.color));
table("By time control", groupBy(games, g => g.fmt));
table("By opponent rating (relative)", groupBy(games.filter(g => g.rated !== false && g.myRating && g.opp), g => {
  const d = g.opp - g.myRating;
  return d <= -200 ? "a: −200 and lower" : d <= -50 ? "b: −199…−50" : d < 50 ? "c: ±49" : d < 200 ? "d: +50…+199" : "e: +200 and higher";
}).sort((x, y) => x[0].localeCompare(y[0])));
table("Openings with White (2+ games)", groupBy(games.filter(g => g.color === "white"), g => g.opening && g.opening.split(":")[0]), { minN: 2 });
table("Openings with Black (2+ games)", groupBy(games.filter(g => g.color === "black"), g => g.opening && g.opening.split(":")[0]), { minN: 2 });

// ── quality by phase ─────────────────────────────────────────────────────────
const analysed = games.filter(g => Array.isArray(g.evals) && g.moves);
if (analysed.length) {
  const acc = { opening: [[], []], middlegame: [[], []], endgame: [[], []] };   // [player, opponent]
  const blunders = { opening: [0, 0], middlegame: [0, 0], endgame: [0, 0] };
  for (const g of analysed) {
    const sans = sanList(g.moves);
    const div = g.openingPlies != null ? { openingPlies: g.openingPlies, endgamePly: g.endgamePly } : phases.divideMoves(sans);
    const mine = g.color === "white" ? 0 : 1;
    for (let i = 0; i + 1 < g.evals.length; i++) {
      const sg = i % 2 === 0 ? 1 : -1, who = i % 2 === mine ? 0 : 1;
      const before = ev.winPct(sg * g.evals[i]), after = ev.winPct(sg * g.evals[i + 1]);
      const ph = phases.phaseOfPly(div, i);
      acc[ph][who].push(ev.moveAccuracy(before, after));
      if (before - after >= 20 && before >= 5 && before <= 95) blunders[ph][who]++;
    }
  }
  const avg = xs => (xs.length ? (xs.reduce((s, x) => s + x, 0) / xs.length).toFixed(1) + "%" : "—");
  line(`\n## Quality of play by phase (${analysed.length} analysed games)\n`);
  line("Move accuracy is the Lichess per-move formula; a serious error = a move that lost ≥20 points of win chance while the game was open.\n");
  line(`| phase | moves (${cfg.player.shortName}) | accuracy ${cfg.player.shortName} | accuracy opp. | serious errors ${cfg.player.shortName} | serious errors opp. |`);
  line("|---|---:|---:|---:|---:|---:|");
  for (const ph of ["opening", "middlegame", "endgame"]) {
    line(`| ${ph} | ${acc[ph][0].length} | ${avg(acc[ph][0])} | ${avg(acc[ph][1])} | ${blunders[ph][0]} | ${blunders[ph][1]} |`);
  }
}

// ── time usage ───────────────────────────────────────────────────────────────
const timed = games.filter(g => Array.isArray(g.clocks) && g.clocks.some(x => x != null));
if (timed.length) {
  line(`\n## Clock: time left after move N (${timed.length} games with clock data)\n`);
  const marks = [10, 15, 20, 25, 30, 40];
  line(`| type | games | ${marks.map(m => `move ${m}`).join(" | ")} |`);
  line(`|---|---:|${marks.map(() => "---:").join("|")}|`);
  for (const [type, list] of groupBy(timed, g => `${g.type} ${g.fmt || ""}`.trim())) {
    const cells = marks.map(m => {
      const xs = list.map(g => g.clocks[(m - 1) * 2 + (g.color === "white" ? 0 : 1)]).filter(x => x != null);
      if (!xs.length) return "—";
      const s = Math.round(xs.reduce((p, x) => p + x, 0) / xs.length);
      return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")} (n=${xs.length})`;
    });
    line(`| ${type} | ${list.length} | ${cells.join(" | ")} |`);
  }
}

const text = out.join("\n") + "\n";
console.log(text);
if (a.md && a.md !== true) { fs.writeFileSync(a.md, text); console.log(`written to ${a.md}`); }

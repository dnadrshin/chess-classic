#!/usr/bin/env node
// Time usage of one game (needs [%clk] in the PGN that was added): time left by move,
// the longest thinks and where the player got into time trouble.
//
//   npm run clock -- 12            game #12
//   npm run clock -- 12 --top 8    show the 8 longest thinks
const { parse, num } = require("./lib/args");
const store = require("./lib/store");
const { sanList } = require("./lib/pgn");

const a = parse(process.argv.slice(2));
const g = store.findGame(store.loadGames(), a._[0]);
if (!Array.isArray(g.clocks)) { console.error(`#${g.id} has no clock data (add a PGN with [%clk] comments).`); process.exit(1); }

const sans = sanList(g.moves);
const inc = (() => { const m = (g.fmt || "").match(/^[\d.]+\+(\d+)/); return m ? +m[1] : 0; })();
const base = (() => { const m = (g.fmt || "").match(/^([\d.]+)\+/); return m ? +m[1] * 60 : null; })();
const side = g.color === "white" ? 0 : 1;
const mmss = s => (s == null ? "—" : `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`);

const rows = [];
let prev = base;
for (let i = side; i < g.clocks.length; i += 2) {
  const left = g.clocks[i];
  const spent = prev != null && left != null ? Math.max(0, prev - left + inc) : null;
  rows.push({ move: Math.floor(i / 2) + 1, san: sans[i], left, spent });
  prev = left;
}

console.log(`#${g.id} ${g.date} ${g.fmt || ""} ${g.color} vs ${g.oppName || "?"} — ${g.result}\n`);
console.log("Time left after move:");
for (const m of [10, 15, 20, 25, 30, 35, 40]) {
  const r = rows.find(x => x.move === m);
  if (r) console.log(`  move ${String(m).padStart(2)}: ${mmss(r.left)}`);
}
const low = rows.find(r => r.left != null && r.left < 300);
console.log(low ? `\nBelow 5 minutes from move ${low.move}.` : "\nNever below 5 minutes.");
console.log(`\nLongest thinks:`);
for (const r of rows.filter(r => r.spent != null).sort((x, y) => y.spent - x.spent).slice(0, num(a.top) || 5)) {
  console.log(`  ${String(r.move).padStart(2)}. ${(r.san || "").padEnd(8)} ${mmss(r.spent)}  (left ${mmss(r.left)})`);
}

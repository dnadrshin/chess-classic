#!/usr/bin/env node
// Engine analysis with Stockfish: evaluation after every move, accuracy (Lichess formula) for both sides,
// opening name, phase boundaries, key moments with the better move, and a short summary for the site.
//
//   npm run analyze                 games that are not analysed yet
//   npm run analyze -- --id 12      one game (re-analyses it)
//   npm run analyze -- --last 5     the 5 most recent games
//   npm run analyze -- --all        everything again (slow)
//   npm run analyze -- --summary-only --all   rebuild texts from stored evaluations, no engine search for evals
//   npm run analyze -- --depth 22   override engine depth from config.json
const { Chess } = require("chess.js");
const { parse, num } = require("./lib/args");
const store = require("./lib/store");
const { load: loadConfig } = require("./lib/config");
const { Engine } = require("./lib/engine");
const { sanList } = require("./lib/pgn");
const { openingOf } = require("./lib/openings");
const phases = require("./lib/phases");
const ev = require("./lib/evaluate");

const a = parse(process.argv.slice(2), ["all", "summary-only"]);
const cfg = loadConfig();
const depth = num(a.depth) || cfg.stockfish.depth;
if (store.usingDemo()) {
  console.error("Only the demo games are here (data/demo-games.json), and they are already analysed. Add your own first: npm run add -- <file.pgn>");
  process.exit(1);
}
const games = store.loadGames();

let targets;
if (a.id) targets = String(a.id).split(",").map(id => store.findGame(games, id));
else if (a.last) targets = [...games].sort((x, y) => (y.date || "").localeCompare(x.date || "")).slice(0, +a.last);
else if (a.all) targets = games;
else targets = games.filter(g => g.moves && (!Array.isArray(g.evals) || !g.summary));
targets = targets.filter(g => g.moves);
if (!targets.length) { console.log("Nothing to analyse (all games with moves already have evaluations). Use --all or --id N."); process.exit(0); }

(async () => {
  const engine = await new Engine(cfg.stockfish).init();
  const toFen = sans => { const ch = new Chess(); const fens = [ch.fen()]; for (const s of sans) { ch.move(s); fens.push(ch.fen()); } return fens; };
  console.log(`Analysing ${targets.length} game(s), depth ${depth}…`);
  for (const g of targets) {
    const sans = sanList(g.moves);
    const fens = toFen(sans);
    console.log(`\n#${g.id} ${g.date} ${g.color} vs ${g.oppName || "?"} — ${sans.length} plies`);
    const needEvals = !(a.summaryOnly && Array.isArray(g.evals) && g.evals.length === fens.length);
    if (needEvals) {
      const evals = [];
      await engine.newGame();
      for (let i = 0; i < fens.length; i++) {
        const ch = new Chess(fens[i]);
        let cp;
        if (ch.isCheckmate()) cp = ch.turn() === "w" ? -10000 : 10000;
        else if (ch.isDraw() || ch.isStalemate()) cp = 0;
        else { const r = await engine.analyse(fens[i], depth); cp = ch.turn() === "w" ? r.cp : -r.cp; }
        evals.push(cp);
        process.stdout.write(`\r  evaluating ${i}/${fens.length - 1}`);
      }
      process.stdout.write("\n");
      g.evals = evals;
    }
    const acc = ev.accuracy(g.evals);
    const white = g.color === "white";
    g.acc = white ? acc.white : acc.black;
    g.oppAcc = white ? acc.black : acc.white;

    const op = openingOf(sans);
    if (op) { g.opening = op.name; g.eco = op.eco; } else { delete g.opening; delete g.eco; }
    const div = phases.divideMoves(sans);
    g.openingPlies = div.openingPlies;
    g.endgamePly = div.endgamePly;

    const moments = ev.keyMoments(g.evals, sans.length);
    const best = {};
    for (const m of moments) {
      await engine.newGame();
      const r = await engine.analyse(fens[m.ply], depth);
      if (r.best) {
        const ch = new Chess(fens[m.ply]);
        try { best[m.ply] = ch.move({ from: r.best.slice(0, 2), to: r.best.slice(2, 4), promotion: r.best[4] }).san; } catch (e) { /* ignore */ }
      }
    }
    g.summary = ev.summary(g, sans, div, moments, best, cfg.summaryLang);
    console.log(`  accuracy: ${cfg.player.shortName} ${g.acc}% | opponent ${g.oppAcc}%`);
    console.log(`  ${g.summary}`);
    store.saveGames(games);                     // save after each game, so an interrupted run keeps progress
  }
  engine.quit();
  console.log("\nDone. Site data updated (site/games.js).");
})().catch(e => { console.error(e.message || e); process.exit(1); });

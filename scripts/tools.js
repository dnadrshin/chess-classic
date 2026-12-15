#!/usr/bin/env node
// Small commands: build, check, serve, init.
//
//   node scripts/tools.js build                regenerate site/games.js and site/config.js
//   node scripts/tools.js check                validate data/games.json
//   node scripts/tools.js serve [port]         build, then local preview at http://localhost:8080
//   node scripts/tools.js init "Ivan Petrov" [--clear-demo]   create config.json for your player
const fs = require("fs");
const path = require("path");
const http = require("http");
const store = require("./lib/store");
const { ROOT } = require("./lib/config");

const [cmd, ...rest] = process.argv.slice(2);

if (cmd === "build") {
  store.buildSite();
  console.log("site/games.js and site/config.js rebuilt");
} else if (cmd === "check") {
  const { parseMoves } = require("./lib/pgn");   // needs chess.js; build does not (the Pages workflow runs build without npm install)
  const games = store.loadGames();
  if (store.usingDemo()) console.log("(no data/games.json yet — checking the demo games)");
  let problems = 0;
  const ids = new Set();
  const warn = (g, msg) => { problems++; console.log(`#${g.id ?? "?"} ${g.date || ""}: ${msg}`); };
  for (const g of games) {
    if (!Number.isInteger(g.id)) warn(g, "no numeric id");
    if (ids.has(g.id)) warn(g, "duplicate id"); ids.add(g.id);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(g.date || "")) warn(g, `date "${g.date}" is not YYYY-MM-DD`);
    if (!["white", "black"].includes(g.color)) warn(g, `color "${g.color}"`);
    if (!["win", "loss", "draw"].includes(g.result)) warn(g, `result "${g.result}"`);
    if (!["classic", "rapid", "blitz", "simul"].includes(g.type)) warn(g, `type "${g.type}"`);
    if ("rated" in g && g.rated !== false) warn(g, `rated should be false or absent (absent = rated), not ${JSON.stringify(g.rated)}`);
    if (g.moves) {
      const r = parseMoves(g.moves);
      if (r.error) warn(g, r.error);
      if (Array.isArray(g.evals) && g.evals.length !== r.sans.length + 1) warn(g, "evals do not match moves — run: npm run analyze -- --id " + g.id);
    }
  }
  console.log(problems ? `\n${problems} problem(s) in ${games.length} games` : `OK: ${games.length} games`);
  process.exitCode = problems ? 1 : 0;
} else if (cmd === "serve") {
  store.buildSite();   // site/games.js and site/config.js are not in git: build them from the current data first
  const port = +rest[0] || 8080;
  const dir = path.join(ROOT, "site");
  const MIME = { ".html": "text/html; charset=utf-8", ".js": "application/javascript; charset=utf-8", ".css": "text/css", ".svg": "image/svg+xml", ".json": "application/json" };
  http.createServer((req, res) => {
    let p;
    try { p = decodeURIComponent(req.url.split("?")[0]); } catch (e) { res.writeHead(400); return res.end(); }
    const file = path.join(dir, p === "/" ? "index.html" : p);
    if (!file.startsWith(dir + path.sep)) { res.writeHead(403); return res.end(); }
    fs.readFile(file, (err, data) => {
      if (err) { res.writeHead(404); return res.end("not found"); }
      res.writeHead(200, { "Content-Type": MIME[path.extname(file)] || "application/octet-stream" });
      res.end(data);
    });
  }).listen(port, "127.0.0.1", () => console.log(`http://localhost:${port}  (Ctrl+C to stop; only reachable from this computer)`));
} else if (cmd === "init") {
  const name = rest.filter(x => !x.startsWith("--")).join(" ").trim();
  if (!name) { console.error('usage: npm run init -- "First Last" [--clear-demo]'); process.exit(1); }
  const target = path.join(ROOT, "config.json");
  if (fs.existsSync(target)) { console.error("config.json already exists — edit it directly"); process.exit(1); }
  const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, "config.example.json"), "utf8"));
  const parts = name.split(/\s+/);
  const last = parts[parts.length - 1], first = parts.slice(0, -1).join(" ");
  cfg.player.name = name;
  cfg.player.shortName = parts[0];
  cfg.player.pgnNames = [name, first ? `${last}, ${first}` : name, last];
  cfg.site.title = `${name} — games`;
  fs.writeFileSync(target, JSON.stringify(cfg, null, 2) + "\n");
  console.log(`config.json created for ${name}. Edit it to add FIDE id, national rating link, chess.com/lichess usernames.`);
  if (rest.includes("--clear-demo")) {
    store.saveGames([]);
    console.log("data/games.json created (empty): the demo games are no longer shown");
  } else store.buildSite();
} else {
  console.log(fs.readFileSync(__filename, "utf8").split("\n").filter(l => l.startsWith("//")).join("\n"));
}

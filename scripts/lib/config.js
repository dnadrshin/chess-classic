// Loads config.json (falls back to config.example.json so the demo works out of the box).
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..", "..");

const DEFAULTS = {
  player: { name: "Player", shortName: "", pgnNames: [], fideId: null, nationalId: null, chesscom: "", lichess: "" },
  site: { title: "All Games", subtitle: "" },
  nationalRating: { label: "", profileUrl: "", searchUrl: "" },
  summaryLang: "en",
  stockfish: { path: "stockfish", depth: 18, threads: 4, hashMb: 256 },
};

function load() {
  const own = path.join(ROOT, "config.json");
  const example = path.join(ROOT, "config.example.json");
  const file = fs.existsSync(own) ? own : example;
  const raw = JSON.parse(fs.readFileSync(file, "utf8"));
  const cfg = {};
  for (const k of Object.keys(DEFAULTS)) {
    cfg[k] = typeof DEFAULTS[k] === "object" ? { ...DEFAULTS[k], ...(raw[k] || {}) } : raw[k] ?? DEFAULTS[k];
  }
  if (!cfg.player.shortName) cfg.player.shortName = cfg.player.name.split(/\s+/)[0];
  if (!cfg.player.pgnNames.length) cfg.player.pgnNames = [cfg.player.name];
  if (process.env.STOCKFISH_PATH) cfg.stockfish.path = process.env.STOCKFISH_PATH;
  cfg._file = file;
  cfg._isExample = file === example;
  return cfg;
}

module.exports = { load, ROOT };

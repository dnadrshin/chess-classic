// Opening names from the Lichess openings table (data/openings/*.tsv, CC0, github.com/lichess-org/chess-openings).
// Matched by position, so transpositions are recognised.
const fs = require("fs");
const path = require("path");
const { Chess } = require("chess.js");
const { ROOT } = require("./config");

const DIR = path.join(ROOT, "data", "openings");
const epd = ch => ch.fen().split(" ").slice(0, 4).join(" ");
const tryMove = (ch, m) => { try { return ch.move(m); } catch (e) { return null; } };

let book = null;
function loadBook() {
  if (book) return book;
  book = new Map();
  for (const f of fs.readdirSync(DIR).filter(f => f.endsWith(".tsv")).sort()) {
    for (const line of fs.readFileSync(path.join(DIR, f), "utf8").split("\n").slice(1)) {
      const [eco, name, pgn] = line.split("\t");
      if (!pgn) continue;
      const ch = new Chess(); let ok = true;
      for (const m of pgn.replace(/\d+\.(\.\.)?/g, " ").trim().split(/\s+/)) if (!tryMove(ch, m)) { ok = false; break; }
      if (ok && !book.has(epd(ch))) book.set(epd(ch), { eco, name, plies: ch.history().length });
    }
  }
  return book;
}

// Deepest named position reached in the game. → { eco, name, ply } | null
function openingOf(sans) {
  const b = loadBook();
  const ch = new Chess(); let found = null;
  for (let i = 0; i < sans.length; i++) {
    if (!tryMove(ch, sans[i])) break;
    const o = b.get(epd(ch));
    if (o) found = { eco: o.eco, name: o.name, ply: i + 1 };
  }
  return found;
}

module.exports = { openingOf };

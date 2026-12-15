// PGN parsing: split a file into games, read headers, extract SAN moves and [%clk] clocks.
const { Chess } = require("chess.js");

function splitGames(text) {
  const games = [];
  let cur = [];
  let inMoves = false;
  for (const line of text.replace(/\r/g, "").replace(/^﻿/, "").split("\n")) {
    const isHeader = /^\s*\[\w+\s+".*"\]\s*$/.test(line);
    if (isHeader && inMoves) { games.push(cur.join("\n")); cur = []; inMoves = false; }
    if (!isHeader && line.trim()) inMoves = true;
    cur.push(line);
  }
  if (cur.join("").trim()) games.push(cur.join("\n"));
  return games.filter(g => g.trim());
}

function headers(pgn) {
  const h = {};
  for (const m of pgn.matchAll(/^\s*\[(\w+)\s+"((?:[^"\\]|\\.)*)"\]/gm)) h[m[1]] = m[2].replace(/\\"/g, '"');
  return h;
}

function movetext(pgn) {
  return pgn.replace(/^\s*\[\w+\s+".*"\]\s*$/gm, "").trim();
}

function stripVariations(s) {
  let out = "", depth = 0, inComment = false;
  for (const ch of s) {
    if (inComment) { if (!depth) out += ch; if (ch === "}") inComment = false; continue; }
    if (ch === "{") { inComment = true; if (!depth) out += ch; continue; }
    if (ch === "(") { depth++; continue; }
    if (ch === ")") { depth = Math.max(0, depth - 1); continue; }
    if (!depth) out += ch;
  }
  return out;
}

function clkToSec(s) {
  const m = s.match(/(\d+):(\d+):(\d+(?:\.\d+)?)/) || s.match(/()(\d+):(\d+(?:\.\d+)?)/);
  if (!m) return null;
  return (m[1] ? +m[1] : 0) * 3600 + +m[2] * 60 + Math.round(+m[3]);
}

// → { sans: [...], clocks: [sec|null per ply] | null, ok, error }
function parseMoves(text, fen) {
  const body = stripVariations(text);
  const tokens = body.match(/\{[^}]*\}|;[^\n]*|\$\d+|[^\s{};]+/g) || [];
  const ch = fen ? new Chess(fen) : new Chess();
  const sans = [], clocks = [];
  let anyClock = false, error = null;
  for (const t of tokens) {
    if (t.startsWith("{")) {
      const m = t.match(/\[%clk\s+([\d:.]+)\]/);
      if (m && sans.length) { clocks[sans.length - 1] = clkToSec(m[1]); anyClock = true; }
      continue;
    }
    if (t.startsWith(";") || t.startsWith("$")) continue;
    if (/^(1-0|0-1|1\/2-1\/2|\*)$/.test(t)) break;
    const san = t.replace(/^\d+\.(\.\.)?/, "").replace(/[!?]+$/, "");
    if (!san || /^\d+\.+$/.test(san)) continue;
    let mv = null;
    try { mv = ch.move(san); } catch (e) { /* invalid */ }
    if (!mv) { error = `illegal or unreadable move "${t}" after ${sans.length} plies`; break; }
    sans.push(mv.san);
  }
  return { sans, clocks: anyClock ? sans.map((_, i) => clocks[i] ?? null) : null, error };
}

// Render SAN list as "1. e4 e5 2. Nf3 ..."
function sansToText(sans) {
  return sans.map((s, i) => (i % 2 === 0 ? `${i / 2 + 1}. ` : "") + s).join(" ");
}

function sanList(moves) {
  if (!moves) return [];
  return parseMoves(moves).sans;
}

module.exports = { splitGames, headers, movetext, parseMoves, sansToText, sanList, clkToSec };

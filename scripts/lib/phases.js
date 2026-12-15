// phases.js — game phases (opening / middlegame / endgame).
//
// End of opening is a port of Divider from lichess-org/scalachess (Divider.scala). The middlegame starts at
// the first position where
//   • there are ≤10 pieces on the board (not counting pawns and kings), OR
//   • white has <4 pieces on rank 1 (or black on rank 8) — pieces are developed, OR
//   • "mixedness" > 150 (pieces of both colours intermixed in 2×2 squares).
// Endgame starts as on Lichess (≤6 pieces without pawns and kings), with one correction for queens:
// if a queen is on the board, there must be ≤4 pieces (queen plus at most one piece per side). Otherwise
// "queen + two rooks each" would count as an endgame although it is still an attack on the king.
//
//   openingPlies — how many half-moves the opening lasted (23 → the last opening move is 12. for White).
//                  If the middlegame never started — the whole game.
//   endgamePly   — after how many half-moves the first endgame position appeared; null — no endgame.

const { Chess } = require("chess.js");

function snapshot(board) {
  const w = new Array(64).fill(0), b = new Array(64).fill(0);
  let pieces = 0, queens = 0;
  board.forEach((row, r) => row.forEach((sq, f) => {
    if (!sq) return;
    const i = (7 - r) * 8 + f;                 // a1 = 0 … h8 = 63, as Bitboard in scalachess
    (sq.color === "w" ? w : b)[i] = 1;
    if (sq.type !== "k" && sq.type !== "p") { pieces++; if (sq.type === "q") queens++; }
  }));
  return { w, b, pieces, queens };
}

function score(y, white, black) {
  switch (white) {
    case 0: switch (black) {
      case 1: return 1 + y;
      case 2: return y < 6 ? 2 + (6 - y) : 0;
      case 3: return y < 7 ? 3 + (7 - y) : 0;
      case 4: return y < 7 ? 3 + (7 - y) : 0;
      default: return 0;
    }
    case 1: switch (black) {
      case 0: return 1 + (8 - y);
      case 1: return 5 + Math.abs(4 - y);
      case 2: return 4 + (7 - y);
      case 3: return 5 + (7 - y);
      default: return 0;
    }
    case 2: switch (black) {
      case 0: return y > 2 ? 2 + (y - 2) : 0;
      case 1: return 4 + (y - 1);
      case 2: return 7;
      default: return 0;
    }
    case 3: switch (black) {
      case 0: return y > 1 ? 3 + (y - 1) : 0;
      case 1: return 5 + (y - 1);
      default: return 0;
    }
    case 4: return black === 0 && y > 1 ? 3 + (y - 1) : 0;   // group of 4 on own back rank = 0
    default: return 0;
  }
}

function mixedness(s) {
  let acc = 0;
  for (let y = 0; y <= 6; y++) for (let x = 0; x <= 6; x++) {
    const sq = [x + 8 * y, x + 1 + 8 * y, x + 8 * (y + 1), x + 1 + 8 * (y + 1)];
    acc += score(y + 1, sq.reduce((a, i) => a + s.w[i], 0), sq.reduce((a, i) => a + s.b[i], 0));
  }
  return acc;
}

const backrankSparse = s =>
  s.w.slice(0, 8).reduce((a, x) => a + x, 0) < 4 || s.b.slice(56, 64).reduce((a, x) => a + x, 0) < 4;
const isMiddle = s => s.pieces <= 10 || backrankSparse(s) || mixedness(s) > 150;
const isEndgame = s => s.pieces <= 6 && (s.queens === 0 || s.pieces <= 4);

// boards — chess.board() after 0, 1, 2, … half-moves (boards[0] is the start position).
function divideBoards(boards) {
  const snaps = boards.map(snapshot);
  const plies = snaps.length - 1;
  const mid = snaps.findIndex(isMiddle);
  let end = mid >= 0 ? snaps.findIndex(isEndgame) : -1;
  if (end >= plies) end = -1;                    // endgame only after the last move — no moves in it
  let openingPlies = mid >= 0 ? mid : plies;
  if (end >= 0 && openingPlies > end) openingPlies = end;   // straight from opening to endgame (Lichess: middle = None)
  return { openingPlies, endgamePly: end >= 0 ? end : null, plies };
}

function sanList(moves) {
  return moves.replace(/\{[^}]*\}/g, " ").replace(/\d+\.(\.\.)?/g, " ")
    .replace(/\*|1-0|0-1|1\/2-1\/2/g, " ").trim().split(/\s+/).filter(Boolean);
}

// sans — SAN array or a move string
function divideMoves(sans) {
  if (typeof sans === "string") sans = sanList(sans);
  const ch = new Chess(); const boards = [ch.board()];
  for (const m of sans) { try { ch.move(m); } catch (e) { break; } boards.push(ch.board()); }
  return divideBoards(boards);
}

// Phase of the move with 0-based index i (played from the position after i half-moves).
function phaseOfPly(div, i) {
  if (i < div.openingPlies) return "opening";
  if (div.endgamePly != null && i >= div.endgamePly) return "endgame";
  return "middlegame";
}

// Move labels: "12." / "14..."
const moveLabel = ply1 => `${Math.ceil(ply1 / 2)}${ply1 % 2 ? "." : "..."}`;   // ply1 — 1-based half-move number

module.exports = { divideBoards, divideMoves, phaseOfPly, moveLabel, sanList, isEndgame };

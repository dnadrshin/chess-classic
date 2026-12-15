// Accuracy (Lichess formula), key moments and the short text summary shown on the site.
const { Chess } = require("chess.js");
const phases = require("./phases");

// https://lichess.org/page/accuracy
const clampCp = cp => Math.max(-1000, Math.min(1000, cp));
const winPct = cp => 50 + 50 * Math.tanh(0.00368208 * clampCp(cp));
const moveAccuracy = (before, after) =>
  Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * Math.max(0, before - after)) - 3.1669));

// evals: centipawns from White's point of view after 0, 1, 2 … plies (length = plies + 1).
function accuracy(evals) {
  const sum = { w: 0, b: 0 }, n = { w: 0, b: 0 };
  for (let i = 0; i + 1 < evals.length; i++) {
    const side = i % 2 === 0 ? "w" : "b", sg = side === "w" ? 1 : -1;
    sum[side] += moveAccuracy(winPct(sg * evals[i]), winPct(sg * evals[i + 1]));
    n[side]++;
  }
  const r = s => n[s] ? Math.round(sum[s] / n[s] * 10) / 10 : null;
  return { white: r("w"), black: r("b") };
}

// A key moment = a move that lost ≥10 points of win chance while the game was still open (5–95%),
// or ≥2 pawns while the evaluation was within ±4. At most `max`, biggest first, returned in game order.
function keyMoments(evals, plies, max = 5) {
  const out = [];
  for (let i = 0; i < Math.min(plies, evals.length - 1); i++) {
    const sg = i % 2 === 0 ? 1 : -1;
    const pre = winPct(sg * evals[i]), post = winPct(sg * evals[i + 1]);
    const drop = pre - post;
    const cpPre = sg * clampCp(evals[i]), cpDrop = cpPre - sg * clampCp(evals[i + 1]);
    const byWin = drop >= 10 && pre >= 5 && pre <= 95;
    const byCp = cpDrop >= 200 && Math.abs(cpPre) <= 400;
    if (byWin || byCp) out.push({ ply: i, drop: Math.round(drop), rank: Math.max(drop, byCp ? 15 + cpDrop / 100 : 0) });
  }
  return out.sort((a, b) => b.rank - a.rank).slice(0, max).sort((a, b) => a.ply - b.ply);
}

// ── text ─────────────────────────────────────────────────────────────────────
const T = {
  en: {
    opening: "Opening", unknown: "not identified", until: m => `until move ${m}`, whole: "the whole game",
    moments: "Key moments", none: "no big mistakes", noEvals: "No engine evaluation yet.",
    better: "better", endgame: "Endgame", noEndgame: "not reached",
    from: m => `from move ${m}`, longest: "mostly", mate: ["+mate", "−mate"],
    me: "the player", opp: "the opponent", extraPawns: (who, n) => `, ${who} is ${n} pawn${n > 1 ? "s" : ""} up`,
    pieces: { q: ["queen", "two queens"], r: ["rook", "two rooks"], b: ["bishop", "two bishops"], n: ["knight", "two knights"] },
    noPieces: "no pieces", has: (a, b) => `${a} (player) vs ${b} (opponent)`, both: p => `${p} each`,
    kinds: { pawn: "pawn ending", queen: "queen ending", rook: "rook ending", rooks2: "double-rook ending", knight: "knight ending",
      sameB: "same-coloured bishops", oppB: "opposite-coloured bishops", bVsN: "bishop vs knight", nVsB: "knight vs bishop" },
    noMoves: "No moves recorded.",
  },
  ru: {
    opening: "Дебют", unknown: "не определён", until: m => `до ${m}-го хода`, whole: "до конца партии",
    moments: "Ключевые моменты", none: "крупных ошибок нет", noEvals: "Оценок движка пока нет.",
    better: "лучше", endgame: "Эндшпиль", noEndgame: "до эндшпиля не дошло",
    from: m => `с ${m}-го хода`, longest: "дольше всего —", mate: ["+мат", "−мат"],
    me: "у игрока", opp: "у соперника", extraPawns: (who, n) => `, ${who} лишние пешки: ${n}`,
    pieces: { q: ["ферзь", "два ферзя"], r: ["ладья", "две ладьи"], b: ["слон", "два слона"], n: ["конь", "два коня"] },
    noPieces: "без фигур", has: (a, b) => `у игрока ${a}, у соперника ${b}`, both: p => `${p} с обеих сторон`,
    kinds: { pawn: "пешечный", queen: "ферзевый", rook: "ладейный", rooks2: "ладейный, по две ладьи", knight: "коневой",
      sameB: "одноцветные слоны", oppB: "разноцветные слоны", bVsN: "слон против коня", nVsB: "конь против слона" },
    noMoves: "Нотации нет.",
  },
};

const VAL = { q: 9, r: 5, b: 3, n: 3 };
function material(board) {
  const s = { w: { q: 0, r: 0, b: 0, n: 0, p: 0, np: 0, bsq: [] }, b: { q: 0, r: 0, b: 0, n: 0, p: 0, np: 0, bsq: [] } };
  board.forEach((row, r) => row.forEach((sq, c) => {
    if (!sq || sq.type === "k") return;
    const x = s[sq.color]; x[sq.type]++;
    if (VAL[sq.type]) x.np += VAL[sq.type];
    if (sq.type === "b") x.bsq.push((r + c) % 2);
  }));
  return s;
}

function endgameText(sans, meWhite, div, t) {
  if (div.endgamePly == null) return t.noEndgame;
  const pieces = x => {
    const out = [];
    for (const k of ["q", "r", "b", "n"]) if (x[k]) out.push(x[k] <= 2 ? t.pieces[k][x[k] - 1] : `${x[k]}× ${t.pieces[k][0]}`);
    return out.length ? out.join(" + ") : t.noPieces;
  };
  const same = (a, b) => ["q", "r", "b", "n"].every(k => a[k] === b[k]);
  const describe = (O, S) => {
    if (same(O, S)) {
      const ks = ["q", "r", "b", "n"].filter(k => O[k]);
      if (!ks.length) return t.kinds.pawn;
      if (ks.length === 1 && ks[0] === "q" && O.q === 1) return t.kinds.queen;
      if (ks.length === 1 && ks[0] === "r") return O.r === 1 ? t.kinds.rook : t.kinds.rooks2;
      if (ks.length === 1 && ks[0] === "n" && O.n === 1) return t.kinds.knight;
      if (ks.length === 1 && ks[0] === "b" && O.b === 1) return O.bsq[0] === S.bsq[0] ? t.kinds.sameB : t.kinds.oppB;
      return t.both(pieces(O));
    }
    if (O.np === 3 && S.np === 3 && O.b + O.n === 1 && S.b + S.n === 1) return O.b ? t.kinds.bVsN : t.kinds.nVsB;
    return t.has(pieces(O), pieces(S));
  };
  // Describe the material balance that lasted longest, not the moment of entry (often mid-exchange).
  const ch = new Chess(); const seq = [];
  const snap = () => {
    const m = material(ch.board());
    const O = meWhite ? m.w : m.b, S = meWhite ? m.b : m.w;
    seq.push({ O, S, sig: ["q", "r", "b", "n"].map(k => `${O[k]}${S[k]}`).join("") });
  };
  for (const m of sans) { snap(); try { ch.move(m); } catch (e) { break; } }
  snap();
  const eg = seq.slice(div.endgamePly, seq.length - 1);
  const count = {}; for (const x of eg) count[x.sig] = (count[x.sig] || 0) + 1;
  const sig = Object.keys(count).sort((a, b) => count[b] - count[a])[0];
  const first = eg.find(x => x.sig === sig) || seq[div.endgamePly];
  const dps = new Map();
  for (const x of eg) if (x.sig === sig) { const d = x.O.p - x.S.p; dps.set(d, (dps.get(d) || 0) + 1); }
  let dp = 0, best = -1; for (const [d, n] of dps) if (n >= best) { dp = d; best = n; }
  const from = phases.moveLabel(div.endgamePly + 1).replace(/\.+$/, "");
  const pawns = dp === 0 ? "" : t.extraPawns(dp > 0 ? t.me : t.opp, Math.abs(dp));
  return `${t.from(from)}, ${eg.length > 3 ? t.longest + " " : ""}${describe(first.O, first.S)}${pawns}`;
}

const fmtEval = (cp, t) => Math.abs(cp) >= 9000 ? t.mate[cp > 0 ? 0 : 1] : (cp >= 0 ? "+" : "−") + (Math.abs(cp) / 100).toFixed(1);

// game: { color, evals, opening, eco }; sans: SAN list; bestMoves: { [ply]: SAN } for key moments.
function summary(game, sans, div, moments, bestMoves, lang = "en") {
  const t = T[lang] || T.en;
  if (!sans.length) return t.noMoves;
  const until = div.openingPlies >= div.plies ? t.whole : t.until(phases.moveLabel(div.openingPlies).replace(/\.+$/, ""));
  const parts = [`${t.opening}: ${game.opening ? `${game.opening} (${game.eco})` : t.unknown}, ${until}.`];
  if (game.evals && game.evals.length > 2) {
    if (!moments.length) parts.push(`${t.moments}: ${t.none}.`);
    else parts.push(`${t.moments}: ` + moments.map(m => {
      const no = Math.floor(m.ply / 2) + 1 + (m.ply % 2 === 0 ? "." : "...");
      const bm = bestMoves[m.ply];
      const better = bm && bm.replace(/[+#]$/, "") !== sans[m.ply].replace(/[+#]$/, "") ? `; ${t.better} ${no}${bm}` : "";
      return `${no}${sans[m.ply]} (${fmtEval(game.evals[m.ply], t)} → ${fmtEval(game.evals[m.ply + 1], t)}${better})`;
    }).join("; ") + ".");
  } else parts.push(t.noEvals);
  parts.push(`${t.endgame}: ${endgameText(sans, game.color === "white", div, t)}.`);
  return parts.join(" ");
}

module.exports = { winPct, moveAccuracy, accuracy, keyMoments, summary };

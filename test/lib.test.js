// Unit tests for the pure parts (no Stockfish needed): node --test
const test = require("node:test");
const assert = require("node:assert");
const pgn = require("../scripts/lib/pgn");
const imp = require("../scripts/lib/importer");
const ev = require("../scripts/lib/evaluate");
const phases = require("../scripts/lib/phases");
const { openingOf } = require("../scripts/lib/openings");

const cfg = { player: { name: "Jane Doe", pgnNames: ["Doe, Jane", "Jane Doe"], chesscom: "", lichess: "" } };
const PGN = `[Event "Spring Open"]
[Date "2026.03.14"]
[Round "4"]
[White "Smith, John"]
[Black "Doe, Jane"]
[Result "0-1"]
[WhiteElo "1850"]
[BlackElo "1790"]
[TimeControl "5400+30"]

1. e4 {[%clk 1:30:10]} e5 {[%clk 1:29:30]} 2. Nf3 (2. f4 exf4) 2... Nc6 {[%clk 1:28:00]} 3. Bb5 a6 0-1`;

test("splitGames splits multi-game PGN", () => {
  assert.strictEqual(pgn.splitGames(PGN + "\n\n" + PGN).length, 2);
});

test("parseMoves skips variations and reads clocks", () => {
  const r = pgn.parseMoves(pgn.movetext(PGN));
  assert.deepStrictEqual(r.sans, ["e4", "e5", "Nf3", "Nc6", "Bb5", "a6"]);
  assert.deepStrictEqual(r.clocks.slice(0, 4), [5410, 5370, null, 5280]);
  assert.strictEqual(r.error, null);
});

test("parseMoves reports an illegal move", () => {
  assert.match(pgn.parseMoves("1. e4 e5 2. Ke3").error, /Ke3/);
});

test("fromPgn detects colour, result and time control", () => {
  const { game } = imp.fromPgn(PGN, {}, cfg);
  assert.strictEqual(game.color, "black");
  assert.strictEqual(game.result, "win");
  assert.strictEqual(game.fmt, "90+30");
  assert.strictEqual(game.type, "classic");
  assert.strictEqual(game.opp, 1850);
  assert.strictEqual(game.myRating, 1790);
  assert.strictEqual(game.round, 4);
  assert.strictEqual(game.date, "2026-03-14");
});

test("fromPgn refuses when the player is not in the game", () => {
  assert.ok(imp.fromPgn(PGN.replace("Doe, Jane", "Brown, Al"), {}, cfg).error);
});

test("time control formats", () => {
  assert.strictEqual(imp.fmtFromTimeControl("600+0"), "10+0");
  assert.strictEqual(imp.fmtFromTimeControl("40/5400+30:1800+30"), "90+30+30");
  assert.strictEqual(imp.fmtFromTimeControl("-"), null);
  assert.strictEqual(imp.typeFromFmt("3+2"), "blitz");
  assert.strictEqual(imp.typeFromFmt("15+10"), "rapid");
  assert.strictEqual(imp.typeFromFmt("60+30"), "classic");
});

test("accuracy: perfect play is ~100, a blunder lowers it", () => {
  assert.ok(ev.accuracy([20, 20, 20, 20]).white > 99);
  const a = ev.accuracy([20, 20, 20, -500]);   // White's 2nd move drops from +0.2 to -5
  assert.ok(a.white < 70);
  assert.ok(a.black > 99);
  assert.ok(ev.moveAccuracy(50, 10) < 30);
});

test("keyMoments finds the blunder", () => {
  const m = ev.keyMoments([20, 30, 25, 30, 400], 4);   // Black's 2nd move: +0.3 → +4.0
  assert.deepStrictEqual(m.map(x => x.ply), [3]);
});

test("openings are recognised by position", () => {
  const o = openingOf(["e4", "e5", "Nf3", "Nc6", "Bb5"]);
  assert.strictEqual(o.eco, "C60");
  assert.match(o.name, /Ruy Lopez/);
});

test("phases: a short game stays in the opening", () => {
  const d = phases.divideMoves("1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7#");
  assert.strictEqual(d.openingPlies, d.plies);
  assert.strictEqual(d.endgamePly, null);
});

const bc = require("../scripts/lib/broadcast");

test("parseLichessBroadcast tells a round from a tournament", () => {
  assert.deepStrictEqual(bc.parseLichessBroadcast("https://lichess.org/broadcast/some-open-2026/round-3/gj0yta0r/u5rUesRK"), { roundId: "gj0yta0r" });
  assert.deepStrictEqual(bc.parseLichessBroadcast("https://lichess.org/broadcast/some-open-2026/round-3/gj0yta0r"), { roundId: "gj0yta0r" });
  assert.deepStrictEqual(bc.parseLichessBroadcast("https://lichess.org/broadcast/some-open-2026/cowaqJSc"), { tourId: "cowaqJSc" });
  assert.deepStrictEqual(bc.parseLichessBroadcast("cowaqJSc"), { id: "cowaqJSc" });
  assert.strictEqual(bc.parseLichessBroadcast("https://example.com/x"), null);
});

test("parseLcc extracts the tournament uuid", () => {
  assert.strictEqual(bc.parseLcc("https://view.livechesscloud.com/#3F7AB8F7-b59f-46ab-85ee-07941a27f65b"), "3f7ab8f7-b59f-46ab-85ee-07941a27f65b");
  assert.strictEqual(bc.parseLcc("nothing"), null);
});

test("lccToPgn builds a PGN with clocks that the importer reads", () => {
  const text = bc.lccToPgn({
    t: { name: "Summer Open 2026", location: "Utrecht", timecontrol: null },
    round: 2, board: 1,
    day: { date: "2026-06-16", pairings: [{ white: { fname: "Jane", lname: "Doe", fideid: 123 }, black: { fname: "Jaap", mname: "van der", lname: "Tuuk" }, result: "0-1" }] },
    game: { moves: ["e4 5410+20", "e5 5395+35", "Nf3 5380+60"] },
  });
  assert.match(text, /\[Black "Tuuk, Jaap van der"\]/);
  const r = imp.fromPgn(text, {}, cfg);
  assert.strictEqual(r.game.color, "white");
  assert.strictEqual(r.game.result, "loss");
  assert.strictEqual(r.game.event, "Summer Open 2026");
  assert.strictEqual(r.game.round, 2);
  assert.deepStrictEqual(r.game.clocks, [5410, 5395, 5380]);
});

test("lccToPgn: missing remaining time and a clock reset after the game give no [%clk]", () => {
  const text = bc.lccToPgn({
    t: { name: "Summer Open 2026" }, round: 1, board: 1,
    day: { date: "2026-06-16", pairings: [{ white: { fname: "Jane", lname: "Doe" }, black: { lname: "Roe" }, result: "1-0" }] },
    game: { moves: ["e4 3310+5", "e5 +286", "Nf3 3300+20", "Nc6 3290+30", "Bb5 3400+1"] },
  });
  assert.deepStrictEqual(imp.fromPgn(text, {}, cfg).game.clocks, [3310, null, 3300, 3290, null]);
});

test("a PGN with clocks adds them to the same game already in the database", () => {
  const bare = PGN.replace(/\{\[%clk [^\]]*\]\}/g, "");
  const first = imp.addPgnText([], bare, {}, 1, cfg);
  assert.strictEqual(first.added.length, 1);
  assert.ok(!first.added[0].clocks);
  const games = first.added;
  const again = imp.addPgnText(games, PGN, {}, 2, cfg);
  assert.strictEqual(again.added.length, 0);
  assert.strictEqual(again.clocked.length, 1);
  assert.deepStrictEqual(games[0].clocks.slice(0, 2), [5410, 5370]);
  assert.strictEqual(imp.addPgnText(games, PGN, {}, 2, cfg).clocked.length, 0); // already has clocks: untouched
});

test("casual and Rated \"false\" games become rated: false", () => {
  const casual = PGN.replace('[Event "Spring Open"]', '[Event "Casual Rapid game"]');
  assert.strictEqual(imp.fromPgn(casual, {}, cfg).game.rated, false);
  assert.strictEqual(imp.fromPgn('[Rated "false"]\n' + PGN, {}, cfg).game.rated, false);
  assert.strictEqual(imp.fromPgn(PGN, { rated: false }, cfg).game.rated, false);
  assert.ok(!("rated" in imp.fromPgn(PGN, {}, cfg).game));
});

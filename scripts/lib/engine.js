// Minimal Stockfish UCI wrapper.
const { spawn } = require("child_process");
const fs = require("fs");
const path = require("path");

// Finds the engine without a shell: an explicit path, then PATH, then common install locations.
function resolvePath(p) {
  const isFile = f => { try { return fs.statSync(f).isFile(); } catch (e) { return false; } };
  if (/[\\/]/.test(p)) { if (isFile(p)) return p; }
  else {
    const exts = process.platform === "win32" ? ["", ".exe"] : [""];
    for (const dir of (process.env.PATH || "").split(path.delimiter)) for (const ext of exts) {
      const f = path.join(dir, p + ext);
      if (dir && isFile(f)) return f;
    }
  }
  for (const c of ["/opt/homebrew/bin/stockfish", "/usr/local/bin/stockfish", "/usr/games/stockfish", "/usr/bin/stockfish"]) {
    if (isFile(c)) return c;
  }
  throw new Error("Stockfish not found. Install it (macOS: brew install stockfish; Ubuntu: apt install stockfish) " +
    "or set stockfish.path in config.json / STOCKFISH_PATH.");
}

class Engine {
  constructor({ path = "stockfish", threads = 4, hashMb = 256 } = {}) {
    this.proc = spawn(resolvePath(path));
    this.buf = "";
    this.waiter = null;
    this.proc.stdout.setEncoding("utf8");
    this.proc.stdout.on("data", d => {
      this.buf += d;
      const lines = this.buf.split("\n");
      this.buf = lines.pop();
      for (const l of lines) if (this.waiter) this.waiter(l);
    });
    this.opts = { threads, hashMb };
  }

  send(cmd) { this.proc.stdin.write(cmd + "\n"); }

  until(pred) {
    return new Promise(res => {
      const seen = [];
      this.waiter = l => { seen.push(l); if (pred(l)) { this.waiter = null; res(seen); } };
    });
  }

  async init() {
    const p = this.until(l => l === "uciok"); this.send("uci"); await p;
    this.send(`setoption name Threads value ${this.opts.threads}`);
    this.send(`setoption name Hash value ${this.opts.hashMb}`);
    const r = this.until(l => l === "readyok"); this.send("isready"); await r;
    return this;
  }

  // Returns { cp, best } — cp from the side to move, mate encoded as ±10000.
  async analyse(fen, depth) {
    const p = this.until(l => l.startsWith("bestmove"));
    this.send(`position fen ${fen}`);
    this.send(`go depth ${depth}`);
    const lines = await p;
    let cp = 0;
    for (const l of lines) {
      const mate = l.match(/score mate (-?\d+)/);
      const c = l.match(/score cp (-?\d+)/);
      if (mate) cp = +mate[1] > 0 ? 10000 : -10000;
      else if (c) cp = +c[1];
    }
    const best = lines[lines.length - 1].split(" ")[1];
    return { cp, best: best && best !== "(none)" ? best : null };
  }

  async newGame() {
    this.send("ucinewgame");
    const r = this.until(l => l === "readyok"); this.send("isready"); await r;
  }

  quit() { this.send("quit"); }
}

module.exports = { Engine };

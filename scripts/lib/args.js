// Tiny argv parser: --key value, --flag, positional args.
function parse(argv = process.argv.slice(2), booleans = []) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const [k, v] = a.slice(2).split("=", 2);
      const key = k.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
      if (v !== undefined) out[key] = v;
      else if (booleans.includes(k) || argv[i + 1] === undefined || argv[i + 1].startsWith("--")) out[key] = true;
      else out[key] = argv[++i];
    } else out._.push(a);
  }
  return out;
}

const num = v => (v === undefined || v === null || v === "" ? undefined : Number.isFinite(+v) ? +v : v);

module.exports = { parse, num };

// Mines training positions. Usage: node tools/generate.js [seconds] [perTechnique]
// Each worker makes random unique-solution sudokus, clears everything basic, and keeps positions
// where a target technique is available. Writes ../puzzles.js.
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const fs = require('fs'), path = require('path'), os = require('os');
const E = require('../engine.js');
const { bits, digits, peers, TECH } = E;

function solve(g, limit, rnd) {                       // counts solutions up to limit; keeps the first
  let count = 0, first = null;
  (function go(g) {
    let best = -1, bn = 10;
    for (let c = 0; c < 81; c++) { const n = bits[g[c]]; if (!n) return; if (n > 1 && n < bn) { bn = n; best = c; if (n === 2) break; } }
    if (best < 0) { count++; first = first || g; return; }
    const ds = digits(g[best]); if (rnd) ds.sort(() => rnd() - .5);
    for (const d of ds) { const h = g.slice(); if (place(h, best, 1 << (d - 1))) go(h); if (count >= limit) return; }
  })(g);
  return { count, first };
}
function place(g, c, m) {
  if (!(g[c] & m)) return false;
  g[c] = m;
  const q = [c];
  while (q.length) { const x = q.pop(), v = g[x]; for (const p of peers[x]) if (g[p] & v) { g[p] &= ~v; if (!g[p]) return false; if (bits[g[p]] === 1) q.push(p); } }
  return true;
}
function load(clues) { const g = Array(81).fill(511); for (let c = 0; c < 81; c++) if (clues[c] && !place(g, c, clues[c])) return null; return g; }

function makeSudoku(rnd) {
  const sol = solve(Array(81).fill(511), 1, rnd).first, clues = sol.slice();
  for (const c of [...Array(81).keys()].sort(() => rnd() - .5)) {
    const keep = clues[c]; clues[c] = 0;
    if (solve(load(clues), 2).count !== 1) clues[c] = keep;
  }
  return { sol, clues };
}

function mine(rnd, emit) {
  const { sol, clues } = makeSudoku(rnd), given = clues.map(Boolean);
  const g = E.basics(clues.map(m => m || 511)), done = new Set();
  for (;;) {
    const all = E.findAll(g).filter(i => i.elims.length);
    if (!all.length) return;
    for (const i of all) for (const e of [...i.elims, ...i.extra]) if (sol[e / 10 | 0] === 1 << (e % 10 - 1)) throw new Error('unsound ' + i.tech);
    const rank = t => TECH.findIndex(x => x.id === t);
    for (const t of TECH) {
      if (done.has(t.id)) continue;
      const mineT = all.filter(i => i.tech === t.id && i.elims.length <= 14);
      if (!mineT.length || mineT.length > 3) continue;
      // Pure: nothing easier is available, apart from the mirror image of the target itself.
      const easier = all.filter(i => rank(i.tech) < rank(t.id));
      let pure = easier.every(i => mineT.some(m => E.mirrors(i, m)));
      if (t.id === 'ht' && mineT.some(m => m.open < 7)) pure = false;
      // A fish is only worth its name if no smaller fish makes the same cut.
      if (['sf', 'jf'].includes(t.id) && mineT.some(m => easier.some(i => ['xw', 'sf'].includes(i.tech) && i.digits[0] === m.digits[0]))) continue;
      if (t.id === 'ht' && mineT.some(m => m.open < 7)) continue;
      if (t.id === 'hq' && mineT.some(m => m.open < 8)) continue;
      if (t.id === 'nq' && mineT.some(m => m.open < 7 || easier.some(i => i.tech === 'nt' && i.cells.every(c => m.cells.includes(c))))) continue;
      const pencil = g.reduce((s, m) => s + (bits[m] > 1 ? bits[m] : 0), 0);
      const rate = Math.round((t.rate + (pencil - 150) * 1.2 - (mineT.length - 1) * 60 + (mineT[0].cells.length > 6 ? 40 : 0)) / 5) * 5;
      emit({ t: t.id, rate, pure, s: E.encode(g, given) });
      done.add(t.id);
    }
    E.apply(g, all[0].elims); E.basics(g);
  }
}

if (!isMainThread) {
  let s = workerData.seed; const rnd = () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const end = Date.now() + workerData.seconds * 1000, found = {}; let n = 0;
  while (Date.now() < end) { n++; mine(rnd, p => { const k = p.t + p.pure; (found[k] = found[k] || []).length < workerData.per * 2 && found[k].push(p); }); }
  parentPort.postMessage({ n, found });
} else {
  const seconds = +process.argv[2] || 60, per = +process.argv[3] || 60, k = Math.max(1, os.cpus().length - 1);
  const all = {}; let n = 0, left = k;
  for (let i = 0; i < k; i++) new Worker(__filename, { workerData: { seed: 1000 + i * 7919, seconds, per } })
    .on('error', e => { console.error(e); process.exit(1); })
    .on('message', m => {
      n += m.n; for (const [t, a] of Object.entries(m.found)) (all[t] = all[t] || []).push(...a);
      if (--left) return;
      const lines = [];
      for (const t of TECH) {
        const pure = all[t.id + 'true'] || [], mixed = all[t.id + 'false'] || [];
        const list = [...pure, ...mixed].slice(0, per);
        console.log(t.name.padEnd(14), 'pure', String(pure.length).padStart(5), ' other', String(mixed.length).padStart(5), ' kept', list.length);
        list.forEach((p, i) => lines.push(JSON.stringify([t.id + i, p.t, p.rate, p.pure ? 1 : 0, p.s])));
      }
      fs.writeFileSync(path.join(__dirname, '../puzzles.js'),
        '// Made by tools/generate.js. Each row: id, technique, rating, 1 if nothing easier is available, position.\nconst PUZZLES = [\n' + lines.join(',\n') + '\n];\n');
      console.log(n + ' sudokus mined, ' + lines.length + ' positions written');
    });
}

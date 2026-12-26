// Checks every shipped position with logic written separately from engine.js.
// Usage: node tools/check.js [shard/of]   e.g. 0/4 checks every fourth position, starting at the first
const fs = require('fs'), path = require('path'), assert = require('assert');
const E = require('../engine.js');
const src = fs.readFileSync(path.join(__dirname, '../puzzles.js'), 'utf8');
const [shard, of] = (process.argv[2] || '0/1').split('/').map(Number);
const PUZZLES = new Function(src + ';return PUZZLES')().filter((_, i) => i % of === shard);

const R = c => Math.floor(c / 9), C = c => c % 9, B = c => Math.floor(R(c) / 3) * 3 + Math.floor(C(c) / 3);
const see = (a, b) => a !== b && (R(a) === R(b) || C(a) === C(b) || B(a) === B(b));
const cells = [...Array(81).keys()], NINE = [1, 2, 3, 4, 5, 6, 7, 8, 9];
const houses = [R, C, B].flatMap(f => NINE.map(n => cells.filter(c => f(c) === n - 1)));

// Plain backtracking on sets of digits.
function solutions(cand, limit) {
  const out = [];
  // Clear the givens from their neighbours first, or the search explodes.
  const start = cand.map((x, c) => x.length === 1 ? x : x.filter(d => !cells.some(p => see(c, p) && cand[p].length === 1 && cand[p][0] === d)));
  (function go(cs) {
    let pick = -1;
    for (const c of cells) { if (!cs[c].length) return; if (cs[c].length > 1 && (pick < 0 || cs[c].length < cs[pick].length)) pick = c; }
    if (pick < 0) { if (houses.every(h => new Set(h.map(c => cs[c][0])).size === 9)) out.push(cs.map(x => x[0])); return; }
    for (const d of cs[pick]) {
      const n = cs.map(x => x), q = [pick]; n[pick] = [d]; let ok = true;
      while (q.length && ok) { const x = q.pop(), v = n[x][0]; for (const p of cells) if (see(x, p) && n[p].includes(v)) { n[p] = n[p].filter(y => y !== v); if (!n[p].length) { ok = false; break; } if (n[p].length === 1) q.push(p); } }
      if (ok) go(n);
      if (out.length >= limit) return;
    }
  })(start);
  return out;
}

// Textbook definitions, by brute force. Each returns "sorted cells" ids that make at least one elimination.
const id = a => [...a].sort((x, y) => x - y).join();
function choose(a, k) { if (!k) return [[]]; if (a.length < k) return []; const [h, ...t] = a; return [...choose(t, k - 1).map(x => [h, ...x]), ...choose(t, k)]; }
const cache = {}; const chooseIdx = (n, k) => cache[n + '-' + k] ||= choose([...Array(n).keys()], k);
function brute(t, cd) {
  const found = new Set(), open = cells.filter(c => cd[c].length > 1);
  if (t === 'xy' || t === 'xz') {
    const two = open.filter(c => cd[c].length === 2);
    for (const p of open.filter(c => cd[c].length === (t === 'xy' ? 2 : 3)))
      for (const a of two) if (see(p, a)) for (const b of two) if (a < b && see(p, b) && !houses.some(h => [p, a, b].every(c => h.includes(c)))) {
        const z = cd[a].filter(d => cd[b].includes(d)); if (z.length !== 1) continue;
        const rest = [...cd[a], ...cd[b]].filter(d => d !== z[0]).sort();
        const want = t === 'xy' ? cd[p] : cd[p].filter(d => d !== z[0]);
        if (t === 'xz' && !cd[p].includes(z[0]) || rest.join() !== [...want].sort().join()) continue;
        if (open.some(c => c !== p && cd[c].includes(z[0]) && see(c, a) && see(c, b) && (t === 'xy' || see(c, p)))) found.add(id([p, a, b]));
      }
  } else if ('xwsfjf'.includes(t)) {
    const k = { xw: 2, sf: 3, jf: 4 }[t];
    for (const d of NINE) for (const [f, g] of [[R, C], [C, R]]) for (const ls of chooseIdx(9, k)) {
      const mine = open.filter(c => cd[c].includes(d) && ls.includes(f(c)));
      const cross = new Set(mine.map(g));
      if (cross.size !== k || ls.some(l => mine.filter(c => f(c) === l).length < 2)) continue;
      if (open.some(c => cd[c].includes(d) && cross.has(g(c)) && !ls.includes(f(c)))) found.add(id(mine));
    }
  } else {
    const k = t[1] === 't' ? 3 : 4;
    for (const h of houses) { const o = h.filter(c => cd[c].length > 1); if (o.length <= k) continue;
      for (const ix of chooseIdx(o.length, k)) {
        const s = ix.map(i => o[i]), out = o.filter(c => !s.includes(c));
        const inS = new Set(s.flatMap(c => cd[c])), inOut = new Set(out.flatMap(c => cd[c]));
        if (t[0] === 'n') { if (inS.size === k && cells.some(c => !s.includes(c) && cd[c].length > 1 && cd[c].some(d => inS.has(d)) && houses.some(q => q.includes(c) && s.every(x => q.includes(x))))) found.add(id(s)); }
        else { const only = [...inS].filter(d => !inOut.has(d)); if (only.length === k && inS.size > k) found.add(id(s)); }
      } }
  }
  return found;
}

const tally = {}; let compared = 0;
for (const [pid, t, rate, pure, s] of PUZZLES) {
  const { g, given } = E.decode(s), cd = g.map(m => NINE.filter(d => m >> (d - 1) & 1));
  assert.equal(E.encode(g, given), s, pid + ' round trip');
  const clues = cd.map((x, c) => given[c] ? x : NINE);
  const sol = solutions(clues, 2);
  assert.equal(sol.length, 1, pid + ' has one solution');
  sol[0].forEach((d, c) => assert(cd[c].includes(d), pid + ' keeps the solution'));
  assert.deepEqual(E.basics(g.slice()), g, pid + ' has no basic move left');
  const all = E.findAll(g);
  for (const i of all) for (const e of [...i.elims, ...i.extra]) assert.notEqual(sol[0][Math.floor(e / 10)], e % 10, pid + ' unsound ' + i.tech);
  for (const T of E.TECH) {                                   // engine and brute force agree exactly
    const mine = new Set(all.filter(i => i.tech === T.id && i.elims.length).map(i => id(i.cells)));
    const want = brute(T.id, cd);
    assert.deepEqual([...mine].sort(), [...want].sort(), pid + ' ' + T.id);
    compared += want.size;
  }
  assert(all.some(i => i.tech === t && i.elims.length), pid + ' has its target');
  const sh = E.shuffle({ g, given }, Math.random);            // shuffling keeps the same logic
  const count = l => E.TECH.map(T => l.filter(i => i.tech === T.id && i.elims.length).length).join();
  assert.equal(count(E.findAll(sh.g)), count(all), pid + ' shuffle');
  const y = tally[t] ||= { n: 0, pure: 0, lo: 9999, hi: 0 }; y.n++; y.pure += pure; y.lo = Math.min(y.lo, rate); y.hi = Math.max(y.hi, rate);
}
console.table(tally);
console.log(PUZZLES.length + ' positions OK; ' + compared + ' pattern instances match brute force');

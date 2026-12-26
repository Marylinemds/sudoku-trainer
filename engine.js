// Sudoku technique engine: finds every instance of each technique in a position.
// A position is an array of 81 candidate bitmasks (bit d-1 = digit d). A solved cell has one bit.
// Runs in the browser (window.Engine) and in Node (module.exports).
(function (root) {
  const bits = Array.from({ length: 512 }, (_, m) => { let n = 0; while (m) { n += m & 1; m >>= 1; } return n; });
  const digits = m => { const o = []; for (let d = 1; d <= 9; d++) if (m >> (d - 1) & 1) o.push(d); return o; };
  const row = c => c / 9 | 0, col = c => c % 9, box = c => (row(c) / 3 | 0) * 3 + (col(c) / 3 | 0);

  // Units 0-8 are rows, 9-17 columns, 18-26 boxes.
  const units = Array.from({ length: 27 }, () => []);
  for (let c = 0; c < 81; c++) { units[row(c)].push(c); units[9 + col(c)].push(c); units[18 + box(c)].push(c); }
  const unitsOf = c => [row(c), 9 + col(c), 18 + box(c)];
  const sees = Array.from({ length: 81 }, (_, a) => Array.from({ length: 81 }, (_, b) =>
    a !== b && (row(a) === row(b) || col(a) === col(b) || box(a) === box(b))));
  const peers = sees.map(s => s.flatMap((v, i) => v ? [i] : []));

  const combos = {};
  for (let n = 5; n <= 9; n++) for (let k = 2; k <= 4; k++) {
    const out = [];
    (function go(s, a) { if (a.length === k) return void out.push(a); for (let i = s; i < n; i++) go(i + 1, [...a, i]); })(0, []);
    combos[n + '_' + k] = out;
  }
  const pick = (n, k) => n < 5 ? smallCombos(n, k) : combos[n + '_' + k];
  function smallCombos(n, k) {
    const out = [];
    (function go(s, a) { if (a.length === k) return void out.push(a); for (let i = s; i < n; i++) go(i + 1, [...a, i]); })(0, []);
    return out;
  }

  const sortNum = a => a.sort((x, y) => x - y);
  const key = (c, d) => c * 10 + d;            // one candidate, as a number

  // --- Subsets -------------------------------------------------------------
  function nakedSubsets(g, k, tech) {
    const seen = new Map();
    for (let u = 0; u < 27; u++) {
      const open = units[u].filter(c => bits[g[c]] > 1);
      if (open.length <= k) continue;
      for (const idx of pick(open.length, k)) {
        let m = 0; for (const i of idx) m |= g[open[i]];
        if (bits[m] !== k) continue;
        const cells = idx.map(i => open[i]), id = cells.join();
        if (seen.has(id)) continue;
        // Cells sharing both a line and a box clear both.
        const shared = unitsOf(cells[0]).filter(v => cells.every(c => units[v].includes(c)));
        const el = new Set(), extra = new Set();
        for (const v of shared) for (const c of units[v]) if (!cells.includes(c) && bits[g[c]] > 1)
          for (const d of digits(g[c] & m)) el.add(key(c, d));
        // Also valid: a digit held by only some of the cells, seen from outside the unit.
        for (const d of digits(m)) {
          const at = cells.filter(c => g[c] >> (d - 1) & 1);
          for (let c = 0; c < 81; c++) if (!cells.includes(c) && bits[g[c]] > 1 && g[c] >> (d - 1) & 1
            && at.every(a => sees[a][c]) && !el.has(key(c, d))) extra.add(key(c, d));
        }
        seen.set(id, { tech, cells, digits: digits(m), unit: u, shared, open: open.length, elims: sortNum([...el]), extra: [...extra] });
      }
    }
    return [...seen.values()];
  }

  function hiddenSubsets(g, k, tech) {
    const out = [];
    for (let u = 0; u < 27; u++) {
      const open = units[u].filter(c => bits[g[c]] > 1);
      if (open.length <= k) continue;
      let all = 0; for (const c of open) all |= g[c];
      const ds = digits(all);
      if (ds.length < k) continue;
      const pos = ds.map(d => { let p = 0; open.forEach((c, i) => { if (g[c] >> (d - 1) & 1) p |= 1 << i; }); return p; });
      for (const idx of pick(ds.length, k)) {
        let p = 0; for (const i of idx) p |= pos[i];
        if (bits[p] !== k) continue;
        const cells = open.filter((_, i) => p >> i & 1), dd = idx.map(i => ds[i]);
        let m = 0; for (const d of dd) m |= 1 << (d - 1);
        const el = []; for (const c of cells) for (const d of digits(g[c] & ~m)) el.push(key(c, d));
        out.push({ tech, cells, digits: dd, unit: u, shared: [u], open: open.length, elims: sortNum(el), extra: [] });
      }
    }
    return out;
  }

  // --- Fish ----------------------------------------------------------------
  function fish(g, k, tech) {
    const out = [];
    for (let d = 1; d <= 9; d++) for (let o = 0; o < 2; o++) {       // o=0: rows are the base
      const lines = [];
      for (let l = 0; l < 9; l++) {
        let p = 0; units[o * 9 + l].forEach((c, i) => { if (bits[g[c]] > 1 && g[c] >> (d - 1) & 1) p |= 1 << i; });
        if (bits[p] >= 2 && bits[p] <= k) lines.push([l, p]);
      }
      if (lines.length < k) continue;
      for (const idx of pick(lines.length, k)) {
        let p = 0; for (const i of idx) p |= lines[i][1];
        if (bits[p] !== k) continue;
        const base = idx.map(i => lines[i][0]), cover = [];
        for (let i = 0; i < 9; i++) if (p >> i & 1) cover.push(i);
        const cells = [], el = [];
        for (const x of cover) for (let l = 0; l < 9; l++) {
          const c = o ? x * 9 + l : l * 9 + x;
          if (bits[g[c]] < 2 || !(g[c] >> (d - 1) & 1)) continue;
          if (base.includes(l)) cells.push(c); else el.push(key(c, d));
        }
        out.push({ tech, cells: sortNum(cells), digits: [d], base: base.map(l => o * 9 + l), cover: cover.map(x => (1 - o) * 9 + x), elims: sortNum(el), extra: [] });
      }
    }
    return out;
  }

  // --- Wings ---------------------------------------------------------------
  function wings(g, xyz, tech) {
    const out = [];
    for (let p = 0; p < 81; p++) {
      if (bits[g[p]] !== (xyz ? 3 : 2)) continue;
      const near = peers[p].filter(c => bits[g[c]] === 2 && (xyz ? (g[c] & ~g[p]) === 0 : bits[g[c] & g[p]] === 1));
      for (let i = 0; i < near.length; i++) for (let j = i + 1; j < near.length; j++) {
        const a = near[i], b = near[j], z = g[a] & g[b];
        if (sees[a][b] || bits[z] !== 1 || bits[g[a] | g[b] | g[p]] !== 3) continue;
        if (!xyz && (z & g[p])) continue;
        const d = digits(z)[0], el = [];
        for (let c = 0; c < 81; c++) if (c !== p && bits[g[c]] > 1 && g[c] & z && sees[a][c] && sees[b][c] && (!xyz || sees[p][c])) el.push(key(c, d));
        out.push({ tech, cells: sortNum([p, a, b]), pivot: p, pincers: [a, b], digits: [d], pivotDigits: digits(g[p]), elims: el, extra: [] });
      }
    }
    return out;
  }

  // Easiest first. `rate` is the base puzzle rating.
  const TECH = [
    { id: 'nt', name: 'Naked triple', rate: 1000, find: g => nakedSubsets(g, 3, 'nt') },
    { id: 'xw', name: 'X-Wing', rate: 1100, find: g => fish(g, 2, 'xw') },
    { id: 'ht', name: 'Hidden triple', rate: 1250, find: g => hiddenSubsets(g, 3, 'ht') },
    { id: 'xy', name: 'XY-Wing', rate: 1300, find: g => wings(g, false, 'xy') },
    { id: 'nq', name: 'Naked quad', rate: 1400, find: g => nakedSubsets(g, 4, 'nq') },
    { id: 'xz', name: 'XYZ-Wing', rate: 1450, find: g => wings(g, true, 'xz') },
    { id: 'sf', name: 'Swordfish', rate: 1550, find: g => fish(g, 3, 'sf') },
    { id: 'hq', name: 'Hidden quad', rate: 1700, find: g => hiddenSubsets(g, 4, 'hq') },
    { id: 'jf', name: 'Jellyfish', rate: 1800, find: g => fish(g, 4, 'jf') }
  ];
  const findAll = g => TECH.flatMap(t => t.find(g));

  // --- Basics: singles, locked candidates, pairs ----------------------------
  function remove(g, c, m) { if (bits[g[c]] > 1 && g[c] & m) { g[c] &= ~m; return true; } return false; }

  // One basic step. Returns true if anything changed. Throws on contradiction.
  function basicStep(g) {
    let ch = false;
    for (let c = 0; c < 81; c++) {
      if (!g[c]) throw new Error('contradiction');
      if (bits[g[c]] === 1) for (const p of peers[c]) if (g[p] & g[c]) {
        if (bits[g[p]] === 1) throw new Error('contradiction');
        g[p] &= ~g[c]; ch = true;
      }
    }
    if (ch) return true;
    for (const u of units) for (let d = 0; d < 9; d++) {
      const at = u.filter(c => g[c] >> d & 1);
      if (!at.length) throw new Error('contradiction');
      if (at.length === 1 && bits[g[at[0]]] > 1) { g[at[0]] = 1 << d; ch = true; }
    }
    if (ch) return true;
    for (let u = 0; u < 27; u++) for (let d = 0; d < 9; d++) {        // locked candidates, both ways
      const at = units[u].filter(c => g[c] >> d & 1);
      if (at.length < 2 || at.length > 3) continue;
      for (const v of unitsOf(at[0])) if (v !== u && at.every(c => units[v].includes(c)))
        for (const c of units[v]) if (!at.includes(c)) ch = remove(g, c, 1 << d) || ch;
    }
    if (ch) return true;
    for (const s of [...nakedSubsets(g, 2, 'np'), ...hiddenSubsets(g, 2, 'hp')]) if (s.elims.length) { apply(g, s.elims); return true; }
    return false;
  }
  function basics(g) { while (basicStep(g)); return g; }
  function apply(g, elims) { for (const e of elims) g[e / 10 | 0] &= ~(1 << (e % 10 - 1)); }

  const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
  // Naked and hidden subsets that split one unit between them make the same deduction.
  const mirrors = (a, b) => 'nthtnqhq'.includes(a.tech) && 'nthtnqhq'.includes(b.tech) && a.tech[0] !== b.tech[0]
    && a.elims.length > 0 && same(a.elims, b.elims) && a.cells.every(c => !b.cells.includes(c))
    && a.shared.some(u => b.shared.includes(u));

  // --- Compact position format: two base-36 characters per cell, +512 for a given
  const encode = (g, given) => Array.from(g, (m, c) => (m + (given[c] ? 512 : 0)).toString(36).padStart(2, '0')).join('');
  const decode = s => {
    const g = [], given = [];
    for (let i = 0; i < 81; i++) { const v = parseInt(s.slice(i * 2, i * 2 + 2), 36); g.push(v & 511); given.push(v > 511); }
    return { g, given };
  };

  // --- Symmetry: relabel digits, shuffle rows/columns within and between bands, transpose.
  // The logic is unchanged, but the position looks new.
  function shuffle(pos, rnd) {
    const perm = n => { const a = [...Array(n).keys()]; for (let i = n - 1; i > 0; i--) { const j = rnd() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const line = () => perm(3).flatMap(b => perm(3).map(i => b * 3 + i));
    const R = line(), C = line(), D = perm(9), t = rnd() < .5;
    const g = Array(81), given = Array(81);
    for (let r = 0; r < 9; r++) for (let c = 0; c < 9; c++) {
      const from = t ? C[c] * 9 + R[r] : R[r] * 9 + C[c];
      let m = 0; for (const d of digits(pos.g[from])) m |= 1 << D[d - 1];
      g[r * 9 + c] = m; given[r * 9 + c] = pos.given[from];
    }
    return { g, given };
  }

  const Engine = { bits, digits, row, col, box, units, unitsOf, sees, peers, TECH, findAll, basics, apply, mirrors, same, encode, decode, shuffle, key };
  if (typeof module !== 'undefined' && module.exports) module.exports = Engine; else root.Engine = Engine;
})(typeof self !== 'undefined' ? self : this);

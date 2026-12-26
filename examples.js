// The "See example" page: one real position per pattern, explained in steps on the board.
// Examples.show(id) draws a pattern's page; app.js decides when it is open.
const Examples = (() => {
  const E = Engine, $ = id => document.getElementById(id);
  const list = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a.at(-1);
  const WORD = ['', 'one', 'two', 'three', 'four'], unit = u => ['row', 'column', 'box'][u / 9 | 0] + ' ' + (u % 9 + 1);
  const cell = c => `r${E.row(c) + 1}c${E.col(c) + 1}`;

  // Pattern: [puzzle id, the pattern's cells, definition]
  const PICK = {
    nt: ['nt37', 'r2c1 r2c3 r2c6', 'Three cells in one row, column or box that use only three digits between them.'],
    xw: ['xw43', 'r1c2 r1c4 r9c2 r9c4', 'One digit, two lines, and the same two places in each: the corners of a rectangle.'],
    ht: ['ht3', 'r5c4 r5c6 r6c4', 'Three digits that fit in only three cells of a row, column or box, hidden among other candidates.'],
    xy: ['xy50', 'r2c1 r2c8 r4c1', 'Three cells with two candidates each. Whatever the middle one is, an outer one gets the same digit.'],
    nq: ['nq33', 'r4c1 r4c2 r5c3 r6c3', 'Four cells in one row, column or box that use only four digits between them.'],
    xz: ['xz22', 'r1c9 r2c7 r4c9', 'An XY-Wing whose middle cell also holds the shared digit.'],
    sf: ['sf42', 'r2c1 r2c3 r6c3 r6c4 r7c1 r7c4', 'An X-Wing with one more line: one digit, three lines, and the same three places.'],
    hq: ['hq5', 'r5c1 r5c2 r6c1 r6c2', 'Four digits that fit in only four cells of a row, column or box, hidden among other candidates.'],
    jf: ['jf26', 'r5c1 r5c2 r5c4 r6c2 r6c9 r8c1 r8c4 r9c1 r9c2 r9c9', 'A Swordfish with one more line: one digit, four lines, and the same four places.']
  };

  // Every way to give each item its own slot. ok(item, slot) says what is allowed.
  function ways(items, slots, ok) {
    const out = [];
    (function go(i, used) { if (i === items.length) return void out.push(used); for (const s of slots) if (!used.includes(s) && ok(items[i], s)) go(i + 1, [...used, s]); })(0, []);
    return out;
  }

  // A step: { t: caption, dim: cells to keep bright, sel, area, pill: {candidate: colour}, x: candidates cut, no: cells ruled out, put: {cell: digit}, lines, pivot }
  function steps(t, g, i) {
    const has = (c, d) => E.bits[g[c]] > 1 && g[c] >> (d - 1) & 1, all = [...Array(81).keys()], cutCells = i.elims.map(e => e / 10 | 0), n = WORD[i.base ? i.base.length : i.cells.length];
    const many = new Set(cutCells).size > 1, red = many ? 'red cells' : 'red cell';
    if (i.base) {                                                       // fish
      const d = i.digits[0], where = all.filter(c => has(c, d)), rows = i.base[0] < 9, L = rows ? 'row' : 'column', X = rows ? 'column' : 'row', cover = list(i.cover.map(u => u % 9 + 1));
      const pill = Object.fromEntries(where.map(c => [E.key(c, d), 0])), area = i.base.flatMap(u => E.units[u]);
      const link = us => us.flatMap(u => { const m = i.cells.filter(c => E.units[u].includes(c)); return m.slice(1).map((c, k) => [m[k], c]); });
      const w = ways(i.base, i.cover, (b, c) => i.cells.some(x => E.units[b].includes(x) && E.units[c].includes(x)));
      const put = way => Object.fromEntries(i.base.map((b, k) => [i.cells.find(x => E.units[b].includes(x) && E.units[way[k]].includes(x)), d]));
      const first = w[0], other = w.slice().sort((a, b) => b.filter((v, k) => v !== first[k]).length - a.filter((v, k) => v !== first[k]).length)[0];
      return [
        { t: `Follow one digit. Here it’s ${d}. These are all the places it can still go.`, dim: where, pill },
        { t: `In ${L}s ${list(i.base.map(u => u % 9 + 1))}, the ${d} has ${n === 'two' ? 'exactly two' : 'only a few'} places.`, dim: [...where, ...area], pill, area, sel: i.cells },
        { t: `Join them up. All those places fall in the same ${n} ${X}s: ${cover}.`, dim: [...where, ...area], pill, area, sel: i.cells, lines: [...link(i.base), ...link(i.cover)] },
        { t: `Each ${L} needs its ${d}. Fill them in one way, and ${n === 'two' ? 'both' : 'all ' + n} ${X}s get a ${d}. That rules out the ${red}.`, dim: [...i.cells, ...cutCells], pill, area, put: put(first), no: cutCells },
        { t: `Fill them in another way. The same ${n} ${X}s are taken, so the ${red} ${many ? 'are' : 'is'} ruled out again.`, dim: [...i.cells, ...cutCells], pill, area, put: put(other), no: cutCells },
        { t: `So ${d} can’t go anywhere else in ${X}s ${cover}. Cross it out there. The same works with rows and columns swapped.`, dim: [...where, ...area], pill, sel: i.cells, x: i.elims, lines: link(i.cover) }
      ];
    }
    if (i.pincers) {                                                    // wings
      const z = i.digits[0], P = i.pivot, [A, B] = i.pincers, a = E.digits(g[A]).find(d => d !== z), b = E.digits(g[B]).find(d => d !== z), xyz = t === 'xz';
      const pill = {}; for (const c of i.cells) for (const d of E.digits(g[c])) pill[E.key(c, d)] = d === z ? 0 : d === a ? 1 : 2;
      const wing = [[P, A], [P, B]], seen = [...i.cells, ...cutCells];
      const out = [
        { t: `Start from a cell with ${xyz ? 'three' : 'two'} candidates, here ${list(E.digits(g[P]))}. It’s called the pivot.`, dim: [P], sel: [P], pill, pivot: P },
        { t: `It sees two cells with two candidates each: ${E.digits(g[A]).join('')} and ${E.digits(g[B]).join('')}. ${xyz ? 'All three cells' : 'Both of those'} hold a ${z}.`, dim: i.cells, sel: i.cells, pill, pivot: P, lines: wing },
        { t: `Say the pivot is ${a}. The cell at the arrow can’t be ${a}, so it’s ${z}. That rules out ${z} in the ${red}.`, dim: seen, put: { [P]: a, [A]: z }, pill, lines: [[P, A, 1]], no: cutCells },
        { t: `Say the pivot is ${b}. The other cell can’t be ${b}, so that one is ${z}. The ${red} ${many ? 'are' : 'is'} ruled out again.`, dim: seen, put: { [P]: b, [B]: z }, pill, lines: [[P, B, 1]], no: cutCells }
      ];
      if (xyz) out.push({ t: `And if the pivot is ${z}, that’s the ${z}. Ruled out once more.`, dim: seen, put: { [P]: z }, pill, no: cutCells });
      out.push({ t: `One of the ${xyz ? 'three' : 'two outer'} cells is always ${z}. ${many ? 'The crossed cells see' : 'The crossed cell sees'} ${xyz ? 'all three' : 'both'}, so ${many ? 'they' : 'it'} can’t be ${z}.`,
        dim: seen, sel: i.cells, pill, pivot: P, x: i.elims, lines: (xyz ? i.cells : i.pincers).map(c => [c, cutCells[0], 1]) });
      return out;
    }
    const U = E.units[i.unit], open = U.filter(c => E.bits[g[c]] > 1), ds = i.digits, pill = {};                      // subsets
    for (const c of i.cells) for (const d of ds) if (has(c, d)) pill[E.key(c, d)] = ds.indexOf(d);
    const w = ways(i.cells, ds, has)[0], put = Object.fromEntries(i.cells.map((c, k) => [c, w[k]])), full = i.cells.some(c => E.bits[g[c]] === ds.length);
    return t[0] === 'n' ? [
      { t: `Look inside ${unit(i.unit)}. It has ${open.length} open cells.`, dim: U, area: U },
      { t: `These ${n} hold only ${list(ds)} between them.${full ? '' : ' No single cell needs all ' + n + '.'}`, dim: U, area: U, sel: i.cells, pill },
      { t: `${n[0].toUpperCase() + n.slice(1)} cells, ${n} digits: they use up ${list(ds)} in some order. This is one way.`, dim: U, area: U, put },
      { t: `So those digits can’t go anywhere else in ${unit(i.unit)}. Cross them out.`, dim: U, area: U, sel: i.cells, pill, x: i.elims }
    ] : [
      { t: `Look inside ${unit(i.unit)}. It’s crowded, and no cell stands out.`, dim: U, area: U },
      { t: `Don’t ask what each cell can hold. Ask where each digit can go: ${list(ds)} fit only in these ${n} cells.`, dim: U, area: U, sel: i.cells, pill },
      { t: `${n[0].toUpperCase() + n.slice(1)} digits need ${n} cells, so these are full. This is one way to fill them.`, dim: U, area: U, put },
      { t: 'Nothing else fits there. Cross out every other candidate in those cells.', dim: U, area: U, sel: i.cells, pill, x: i.elims }
    ];
  }

  const edge = x => (E.col(x) === 8 ? ' e' : E.col(x) % 3 === 2 ? ' r' : '') + (E.row(x) === 8 ? ' f' : E.row(x) % 3 === 2 ? ' b' : '');
  function build(t) {
    const [id, want] = PICK[t], pos = E.decode(PUZZLES.find(p => p[0] === id)[4]);
    const i = E.findAll(pos.g).find(i => i.tech === t && i.elims.length && i.cells.map(cell).join(' ') === want);
    return { ...pos, i, steps: steps(t, pos.g, i) };
  }

  let cur, k = 0;
  function line([a, b, arrow]) {
    if (arrow && Math.hypot(E.col(a) - E.col(b), E.row(a) - E.row(b)) < 1.5) return '';   // neighbours need no arrow                                        // stops short of both cell centres
    const x1 = E.col(a) + .5, y1 = E.row(a) + .5, x2 = E.col(b) + .5, y2 = E.row(b) + .5, l = Math.hypot(x2 - x1, y2 - y1), gap = arrow ? .36 : .3, u = (x2 - x1) / l * gap, v = (y2 - y1) / l * gap;
    return `<path d="M${x1 + u} ${y1 + v}L${x2 - u} ${y2 - v}"${arrow ? ' marker-end="url(#tip)"' : ' class="join"'}/>`;
  }
  function draw() {
    const s = cur.steps[k], S = n => new Set(s[n] || []), dim = S('dim'), sel = S('sel'), area = S('area'), no = S('no'), x = S('x'), put = s.put || {}, pill = s.pill || {};
    $('exboard').innerHTML = cur.g.map((m, c) => {
      const ds = E.digits(m), one = ds.length === 1, p = put[c];
      const inner = p ? p : one ? ds[0] : '<span class="p">' + [1, 2, 3, 4, 5, 6, 7, 8, 9].map(d => { const e = E.key(c, d); return !ds.includes(d) ? '<span></span>' : `<span class="${x.has(e) ? 'x' : e in pill ? 'k k' + pill[e] : ''}">${d}</span>`; }).join('') + '</span>';
      return `<span class="c${one ? ' big' + (cur.given[c] ? ' given' : '') : ''}${edge(c)}${area.has(c) ? ' area' : ''}${sel.has(c) ? ' sel' : ''}${no.has(c) ? ' no' : ''}${p ? ' put' : ''}${s.pivot === c ? ' pivot' : ''}${dim.has(c) ? '' : ' dim'}">${inner}</span>`;
    }).join('') + `<svg viewBox="0 0 9 9" aria-hidden="true"><defs><marker id="tip" viewBox="0 0 8 8" refX="6" refY="4" markerWidth="4.5" markerHeight="4.5" orient="auto"><path d="M0 0L8 4L0 8z" fill="var(--wire)" stroke="none"/></marker></defs>${(s.lines || []).map(line).join('')}</svg>`;
    $('exboard').setAttribute('aria-label', 'Example board. ' + s.t);
    [...$('exsteps').children].forEach((li, n) => { li.className = n === k ? 'on' : ''; li.firstChild.setAttribute('aria-current', n === k ? 'step' : 'false'); });
    $('exprev').disabled = !k; $('exnext').textContent = k < cur.steps.length - 1 ? 'Next' : 'Back to puzzle';
    $('excount').textContent = `Step ${k + 1} of ${cur.steps.length}`;
  }
  function go(n) { k = Math.max(0, Math.min(cur.steps.length - 1, n)); draw(); }
  function show(t) {
    const T = E.TECH.find(x => x.id === t), nm = /^(naked|hidden)/i.test(T.name) ? T.name.toLowerCase() : T.name;
    cur = build(t); k = 0;
    $('extitle').textContent = `How ${/^X/.test(nm) ? 'an' : 'a'} ${nm} works`; $('exdef').textContent = PICK[t][2];
    $('exsteps').innerHTML = cur.steps.map((s, n) => `<li><button data-n="${n}">${s.t}</button></li>`).join('');
    $('exmore').innerHTML = E.TECH.map(x => `<button data-t="${x.id}" aria-pressed="${x.id === t}">${x.name}</button>`).join('');
    draw();
  }
  $('exsteps').addEventListener('click', e => { const b = e.target.closest('button'); if (b) go(+b.dataset.n); });
  $('exprev').onclick = () => go(k - 1);
  const last = () => k === cur.steps.length - 1;
  return { show, build, PICK, edge, next: () => go(k + 1), prev: () => go(k - 1), last };
})();

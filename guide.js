// Guided practice: the search for each pattern, as a few small questions answered on the board.
// Guide.questions() returns functions of what has been answered so far (ctx, plain JSON); each makes one question:
//   { type: 'line' | 'cell' | 'digit', text, start, single, can(cell), value(cell), view(sel), live(sel), check(sel), show }
// or { skip: ctx, note } when the answer is already plain. Also holds the eye filters used in unguided practice.
(function (root) {
  const E = typeof module !== 'undefined' && module.exports ? require('./engine.js') : root.Engine;
  const list = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
  const WORD = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
  const cap = s => s[0].toUpperCase() + s.slice(1);
  const unit = u => ['row', 'column', 'box'][u / 9 | 0] + ' ' + (u % 9 + 1);
  const cell = c => `r${E.row(c) + 1}c${E.col(c) + 1}`;
  const nums = a => [...a].sort((x, y) => x - y), eq = (a, b) => E.same(nums(a), nums(b));
  const SIZE = { nt: 3, ht: 3, nq: 4, hq: 4, xw: 2, sf: 3, jf: 4, xy: 3, xz: 3 };
  const NAME = { nt: 'naked triple', ht: 'hidden triple', nq: 'naked quad', hq: 'hidden quad' };
  const upTo = n => n === 2 ? 'exactly two' : n === 3 ? 'two or three' : 'two to four';
  const NOTHING = 'That one is real, but it removes nothing here. Look for another.';

  function questions(t, g, all, stage, diagnose) {
    const n = SIZE[t], cells = [...Array(81).keys()], open = c => E.bits[g[c]] > 1, has = (c, d) => open(c) && g[c] >> (d - 1) & 1;
    const mine = all.filter(i => i.tech === t), good = mine.filter(i => i.elims.length), lead = good[0], at = i => all.indexOf(i);
    const pills = (cs, ds) => { const p = {}; for (const c of cs) ds.forEach((d, k) => { if (has(c, d)) p[E.key(c, d)] = k % 4; }); return p; };

    // Last question, the same for every pattern: which cells lose something?
    function cut(text, wrong, lit) {
      return ctx => {
        const i = all[ctx.i], want = [...new Set(i.elims.map(e => e / 10 | 0))], ok = [...want, ...i.extra.map(e => e / 10 | 0)];
        return {
          type: 'cell', text: text(i), start: [], can: open, show: want,
          view: sel => ({ lit: [...lit(i), ...sel], sel: i.cells.filter(c => !sel.includes(c)), cut: sel, pivot: i.pivot, pill: pills(i.cells, i.digits), x: i.elims.filter(e => sel.includes(e / 10 | 0)) }),
          check: sel => sel.some(c => !ok.includes(c)) ? { msg: wrong(i) }
            : want.every(c => sel.includes(c)) ? { ok: true, ctx } : { soft: true, msg: `Right so far. ${cap(WORD[want.filter(c => !sel.includes(c)).length] || 'some')} more to find.` }
        };
      };
    }

    if ('xwsfjf'.includes(t)) {
      const line = (o, l) => E.units[o + l], w = o => o ? ['column', 'row'] : ['row', 'column'];
      const places = (d, u) => u.filter(c => has(c, d)), able = (d, o) => [...Array(9).keys()].filter(l => { const k = places(d, line(o, l)).length; return k >= 2 && k <= n; });
      const orient = i => i.base[0] < 9 ? 0 : 9, across = (d, o, sel) => nums(new Set(sel.flatMap(l => places(d, line(o, l)).map(c => (o ? E.row : E.col)(c) + 1))));
      const view = (d, o) => sel => { const on = sel.flatMap(l => line(o, l)), dc = cells.filter(c => has(c, d)); return { lit: [...dc, ...on], area: on, sel: dc.filter(c => on.includes(c)), pill: pills(dc, [d]) }; };
      const value = o => c => (o ? E.col : E.row)(c);
      const digit = () => ({
        type: 'digit', single: true, start: [], show: [lead.digits[0]], text: `One digit has a${{ xw: 'n X-Wing', sf: ' Swordfish', jf: ' Jellyfish' }[t]}. Try the digits and look for lines where it has ${upTo(n)} places.`,
        view: sel => sel.length ? { lit: cells.filter(c => has(c, sel[0])), pill: pills(cells, sel) } : {},
        check: sel => { const i = good.find(i => i.digits[0] === sel[0]); return i ? { ok: true, ctx: { d: sel[0], o: orient(i) } } : { msg: `Not the ${sel[0]}s. No ${WORD[n]} rows or columns line up for it.` }; }
      });
      const count = () => {
        const d = lead.digits[0], o = orient(lead), want = able(d, o), [L, X] = w(o);
        if (want.length === n) return { skip: { d, o, only: 1 }, note: '' };
        return {
          type: 'line', text: `Follow the ${d}s. Tap every ${L} where the ${d} has ${upTo(n)} places.`, start: [], can: () => true, value: value(o), show: want, view: view(d, o),
          check: sel => eq(sel, want) ? { ok: true, ctx: { d, o } }
            : { msg: sel.some(l => !want.includes(l)) ? `Count again: ${L} ${sel.find(l => !want.includes(l)) + 1} has ${WORD[places(d, line(o, sel.find(l => !want.includes(l)))).length]}.` : `There ${want.length - sel.length === 1 ? 'is one more' : 'are more'}. Check each ${L} in turn.`, soft: sel.every(l => want.includes(l)) }
        };
      };
      const trio = ctx => {
        const { d, o } = ctx, [L, X] = w(o), fits = good.filter(i => i.digits[0] === d && orient(i) === o);
        return {
          type: 'line', start: stage || ctx.only ? [] : able(d, o), can: () => true, value: value(o), show: fits[0].base.map(u => u % 9), view: view(d, o),
          text: stage || ctx.only ? `Follow the ${d}s. Tap ${WORD[n]} ${L}s whose ${d}s all fall in the same ${WORD[n]} ${X}s.` : `${cap(WORD[n])} of these ${L}s use the same ${WORD[n]} ${X}s. Tap the others to drop them.`,
          live: sel => stage || !sel.length ? '' : `${cap(X)}s used: ${across(d, o, sel).join(', ')}.`,
          check: sel => {
            const is = i => i.digits[0] === d && orient(i) === o && eq(i.base.map(u => u % 9), sel), i = good.find(is);
            if (i) return { ok: true, ctx: { i: at(i) } };
            if (mine.some(is)) return { msg: NOTHING, soft: true };
            if (sel.length !== n) return { msg: `Keep exactly ${WORD[n]} ${L}s. You have ${sel.length}.`, soft: true };
            const k = across(d, o, sel); return { msg: `Those ${L}s use ${X}s ${list(k)}. That’s ${WORD[k.length]}, and you need ${WORD[n]}.` };
          }
        };
      };
      const X = i => (i.cover[0] < 9 ? 'rows ' : 'columns ') + list(i.cover.map(u => u % 9 + 1));
      return [stage ? digit : count, trio, cut(i => `${cap(X(i))} are taken. Tap every other cell there that loses its ${i.digits[0]}.`, i => `Stay in ${X(i)}, outside your ${WORD[n]} ${i.base[0] < 9 ? 'rows' : 'columns'}.`,
        i => [...cells.filter(c => has(c, i.digits[0])), ...i.cover.flatMap(u => E.units[u])])];
    }

    if (t === 'xy' || t === 'xz') {
      const xyz = t === 'xz', two = cells.filter(c => E.bits[g[c]] === 2), start = xyz ? cells.filter(c => E.bits[g[c]] === 3) : two, near = p => two.filter(c => E.sees[p][c]);
      const pivot = () => ({
        type: 'cell', single: true, start: [], can: c => start.includes(c), show: [lead.pivot],
        text: xyz ? 'Only three-candidate cells are lit. Tap one that sees two pairs made from its own digits.' : 'Only two-candidate cells are lit. Tap one that sees two partners: each shares one of its digits, and both have the same extra digit.',
        view: sel => ({ lit: sel.length ? [...start, ...near(sel[0])] : start, sel, hit: sel.length ? near(sel[0]) : [] }),
        live: sel => sel.length ? 'Blue cells are the pairs it sees.' : '',
        check: ([p]) => good.some(i => i.pivot === p) ? { ok: true, ctx: { p } } : mine.some(i => i.pivot === p) ? { msg: NOTHING, soft: true }
          : { msg: `${cell(p)} is ${E.digits(g[p]).join('')}. ${near(p).length < 2 ? 'It doesn’t see two pairs.' : 'None of the pairs it sees fit together.'} Try another.` }
      });
      const partners = ({ p }) => {
        const ds = E.digits(g[p]), fits = good.filter(i => i.pivot === p);
        return {
          type: 'cell', start: [], can: c => near(p).includes(c), show: fits[0].pincers,
          text: xyz ? `The pivot is ${ds.join('')}. Tap its two partners: two different pairs made only from ${list(ds)}.` : `The pivot is ${ds.join('')}. Tap its two partners: one with a ${ds[0]}, one with a ${ds[1]}, and the same extra digit in both.`,
          view: sel => ({ lit: [p, ...near(p)], sel: [p, ...sel], hit: near(p), pivot: p }),
          check: sel => {
            const is = i => i.pivot === p && eq(i.pincers, sel), i = good.find(is);
            return i ? { ok: true, ctx: { i: at(i) } } : mine.some(is) ? { msg: NOTHING, soft: true } : sel.length !== 2 ? { msg: 'A wing has exactly two partners.', soft: true }
              : { msg: xyz ? `Each partner may use only ${list(ds)}, and they can’t both be the same pair or share a row, column or box.` : `You picked ${sel.map(c => E.digits(g[c]).join('')).join(' and ')}. One needs a ${ds[0]}, the other a ${ds[1]}, and they must share the extra digit.` };
          }
        };
      };
      const wing = () => ({
        type: 'cell', start: [], can: open, show: lead.cells, text: xyz ? 'Tap all three cells: one with three candidates, and the two pairs it sees.' : 'Only two-candidate cells are lit. Tap all three cells of the wing.',
        view: sel => ({ lit: xyz ? [...two, ...start] : two, sel }),
        check: sel => { const is = i => eq(i.cells, sel), i = good.find(is); if (i) return { ok: true, ctx: { i: at(i) } }; if (mine.some(is)) return { msg: NOTHING, soft: true }; const d = diagnose(sel, t); return { msg: d.t, soft: !d.slip }; }
      });
      return [...(stage ? [wing] : [pivot, partners]), cut(i => xyz ? `One of these three is always ${i.digits[0]}. Tap every cell that sees all three and loses its ${i.digits[0]}.` : `One partner is always ${i.digits[0]}. Tap every cell that sees both partners and loses its ${i.digits[0]}.`,
        i => xyz ? `It must see all three cells, so look inside the pivot’s box.` : `Each cell must share a row, column or box with both partners, and hold a ${i.digits[0]}.`, i => [...i.cells, ...cells.filter(c => has(c, i.digits[0]))])];
    }

    const U = E.units[lead.unit], free = U.filter(open), where = unit(lead.unit), N = WORD[n];
    if (t[0] === 'n') {
      const few = free.filter(c => E.bits[g[c]] <= n), used = sel => E.digits(sel.reduce((m, c) => m | g[c], 0));
      const count = () => few.length === n ? { skip: {} } : {
        type: 'cell', text: `${cap(where)} has a ${NAME[t]}. Tap every cell that could be in it: ${upTo(n)} candidates, no more.`, start: [], can: c => free.includes(c), show: few,
        view: sel => ({ lit: U, area: U, sel }),
        check: sel => eq(sel, few) ? { ok: true, ctx: {} } : sel.some(c => !few.includes(c)) ? { msg: `${cell(sel.find(c => !few.includes(c)))} has too many candidates.` } : { msg: 'There are more. Check each open cell.', soft: true }
      };
      const trio = () => ({
        type: 'cell', text: `${stage ? cap(where) + ' has a ' + NAME[t] + '. ' : ''}Tap the ${N} cells that use only ${N} digits between them.`, start: [], can: c => free.includes(c), show: lead.cells,
        view: sel => ({ lit: stage ? U : [...U.filter(c => !open(c)), ...few], area: U, sel }), live: sel => stage || !sel.length ? '' : `Digits used: ${used(sel).join(', ')}.`,
        check: sel => { const is = i => eq(i.cells, sel), i = good.find(is); return i ? { ok: true, ctx: { i: at(i) } } : mine.some(is) ? { msg: NOTHING, soft: true } : sel.length !== n ? { msg: `Pick exactly ${N} cells.`, soft: true } : { msg: `Those cells use ${list(used(sel))}. That’s ${WORD[used(sel).length]} digits, and you need ${N}.` }; }
      });
      return [...(stage ? [] : [count]), trio, cut(i => `${list(i.digits)} are used up. Tap every other cell in ${list(i.shared.map(unit))} that loses one of them.`, i => `Look only in ${list(i.shared.map(unit))}, for cells that still hold ${i.digits.slice(0, -1).join(', ')} or ${i.digits[n - 1]}.`, i => i.shared.flatMap(u => E.units[u]))];
    }
    const spots = d => free.filter(c => has(c, d)), ds = [1, 2, 3, 4, 5, 6, 7, 8, 9].filter(d => spots(d).length), few = ds.filter(d => spots(d).length <= n);
    const view = sel => ({ lit: U, area: U, sel: free.filter(c => sel.some(d => has(c, d))), pill: pills(free, sel) });
    const count = () => few.length === n ? { skip: {} } : {
      type: 'digit', text: `${cap(where)} has a ${NAME[t]}. Which digits have only ${upTo(n)} places in it? Pick them all.`, start: [], show: few, view,
      check: sel => eq(sel, few) ? { ok: true, ctx: {} } : sel.some(d => !few.includes(d)) ? { msg: (d => spots(d).length ? `The ${d} has ${WORD[spots(d).length]} places. That’s too many.` : `The ${d} is already placed there.`)(sel.find(d => !few.includes(d))) } : { msg: 'There are more. Go through the digits one by one.', soft: true }
    };
    const trio = () => ({
      type: 'digit', text: `${stage ? cap(where) + ' has a ' + NAME[t] + '. ' : ''}Which ${N} digits fit only in the same ${N} cells?`, start: [], show: lead.digits, view,
      live: sel => stage || !sel.length ? '' : `Cells used: ${WORD[free.filter(c => sel.some(d => has(c, d))).length]}.`,
      check: sel => { const is = i => i.unit === lead.unit && eq(i.digits, sel), i = good.find(is); if (i) return { ok: true, ctx: { i: at(i) } }; if (mine.some(is)) return { msg: NOTHING, soft: true }; const k = free.filter(c => sel.some(d => has(c, d))).length; return sel.length !== n ? { msg: `Pick exactly ${N} digits.`, soft: true } : { msg: `Those digits spread over ${WORD[k]} cells. You need ${N}.` }; }
    });
    return [...(stage ? [] : [count]), trio, cut(i => `These ${N} cells are full. Tap each one that loses other candidates.`, () => `Only the ${N} marked cells can lose something here.`, () => U)];
  }

  // --- Eye filters: [id, button, group]. Buttons in one group replace each other; a cell must pass every group in use.
  function filters(t) {
    const n = SIZE[t], r = n === 2 ? '2' : '2–' + n, big = n + 3 + '+';
    if ('xwsfjf'.includes(t)) return [['row', `Rows with ${r}`, 'line'], ['col', `Columns with ${r}`, 'line']];
    if (t === 'xy') return [['two', '2 candidates', 'a'], ['sight', 'In sight', 'b']];
    if (t === 'xz') return [['two', '2 candidates', 'a'], ['three', '3 candidates', 'c'], ['sight', 'In sight', 'b']];
    return [...(t[0] === 'n' ? [['few', `Up to ${n}`, 'a']] : []), ['rows', `Rows ${big}`, 'line'], ['cols', `Columns ${big}`, 'line'], ['boxes', `Boxes ${big}`, 'line']];
  }
  // Which cells stay lit, and what to tell the player. lit is null when nothing should fade.
  function filter(t, on, g, digit, sel) {
    const n = SIZE[t], open = c => E.bits[g[c]] > 1, all = [...Array(81).keys()], tests = [], say = [];
    const lines = (o, f) => new Set([...Array(9).keys()].filter(l => f(E.units[o + l])).flatMap(l => E.units[o + l]));
    if (on.includes('row') || on.includes('col')) {
      const L = on.includes('row') ? 'rows' : 'columns';
      if (!digit) return { lit: null, say: 'Now pick a digit to follow.' };
      const s = lines(L === 'rows' ? 0 : 9, u => { const k = u.filter(c => open(c) && g[c] >> (digit - 1) & 1).length; return k >= 2 && k <= n; });
      tests.push(c => s.has(c)); say.push(s.size ? `Lit: ${L} where the ${digit} has ${upTo(n)} places.` : `The ${digit} has no such ${L}. Try another digit.`);
    }
    const num = [...(on.includes('two') ? [2] : []), ...(on.includes('three') ? [3] : [])];
    if (num.length) { tests.push(c => num.includes(E.bits[g[c]])); say.push(`Lit: cells with ${num.map(x => WORD[x]).join(' or ')} candidates.`); }
    if (on.includes('sight')) { if (sel.length) { tests.push(c => sel.every(s => s === c || E.sees[s][c])); say.push(sel.length > 1 ? 'Only cells that see all your cells.' : 'Only cells that see yours.'); } else say.push('Select a cell to light up what it sees.'); }
    if (on.includes('few')) { tests.push(c => open(c) && E.bits[g[c]] <= n); say.push(`Lit: cells with up to ${WORD[n]} candidates.`); }
    const u = ['rows', 'cols', 'boxes'].findIndex(x => on.includes(x));
    if (u >= 0) { const s = lines(u * 9, x => x.filter(open).length >= n + 3); tests.push(c => s.has(c)); say.push(`${on.includes('few') ? 'Only in' : 'Lit:'} ${['rows', 'columns', 'boxes'][u]} with ${WORD[n + 3]} or more open cells.`); }
    return { lit: tests.length ? new Set(all.filter(c => tests.every(f => f(c)))) : null, say: say.join(' ') };
  }

  const Guide = { questions, filters, filter };
  if (typeof module !== 'undefined' && module.exports) module.exports = Guide; else root.Guide = Guide;
})(typeof self !== 'undefined' ? self : this);

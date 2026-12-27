{
const E = Engine, $ = id => document.getElementById(id), KEY = 'sudoku-pattern-trainer';
const T = Object.fromEntries(E.TECH.map(t => [t.id, t])), BY = Object.fromEntries(PUZZLES.map(p => [p[0], p]));
const WORD = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
const SIZE = { nt: 3, ht: 3, nq: 4, hq: 4, xw: 2, sf: 3, jf: 4, xy: 3, xz: 3 };
const kind = t => 'nthtnqhq'.includes(t) ? 'set' : 'xyxz'.includes(t) ? 'wing' : 'fish';

// ---- State -------------------------------------------------------------------
const fresh = () => ({ v: 1, rating: 1200, delta: 0, played: 0, streak: 0, best: 0, stats: {}, missed: [], seen: [], mode: 'theme', theme: 'xy', guided: true, steps: {}, cur: null });
let S = fresh(), G, all, found, msg = { t: '', k: '' }, digit = 0, cursor = 40, filt = [];
const load = () => { try { const d = JSON.parse(localStorage.getItem(KEY)); return d && d.v === 1 ? d : null; } catch { return null; } };
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { } };

// ---- Wording -----------------------------------------------------------------
const list = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a.at(-1);
const cellName = c => `r${E.row(c) + 1}c${E.col(c) + 1}`;
const unitName = u => ['row', 'column', 'box'][u / 9 | 0] + ' ' + (u % 9 + 1);
const lines = us => (us[0] < 9 ? 'rows ' : 'columns ') + list(us.map(u => u % 9 + 1));
const name = t => T[t].name;
const low = t => 'fishwing'.includes(kind(t)) ? name(t) : name(t).toLowerCase();
const an = t => (/^X/.test(name(t)) ? 'an ' : 'a ') + low(t);

function explain(i) {
  const n = WORD[SIZE[i.tech]], cs = list(i.cells.map(cellName)), k = kind(i.tech), z = i.digits[0];
  if (k === 'fish') return `In ${lines(i.base)}, digit ${z} fits only in ${lines(i.cover)}. Those ${n} ${i.cover[0] < 9 ? 'rows' : 'columns'} must each take their ${z} from the marked cells, so ${z} goes from the rest of them.`;
  if (k === 'wing') {
    const [a, b] = i.pincers;
    return `The pivot is ${cellName(i.pivot)} (${i.pivotDigits.join('')}). ` + (i.tech === 'xy'
      ? `Whichever digit it takes, either ${cellName(a)} or ${cellName(b)} becomes ${z}. Any cell that sees both can’t be ${z}.`
      : `Whatever it takes, one of ${cs} is ${z}. Any cell that sees all three can’t be ${z}.`);
  }
  return i.tech[0] === 'n'
    ? `${cs} hold only ${list(i.digits)} between them. Those cells use up all ${n} digits, so the digits go from the rest of ${list(i.shared.map(unitName))}.`
    : `In ${unitName(i.unit)}, the digits ${list(i.digits)} fit only in ${cs}. Those ${n} cells are fully taken, so their other candidates go.`;
}

// Says why a selection is not the pattern being practised. slip=false means it does not count as a mistake.
function diagnose(sel, t) {
  const g = G.g, n = SIZE[t], k = kind(t);
  if (k !== 'fish' && sel.length !== n) return { t: `${an(t)[0].toUpperCase() + an(t).slice(1)} is exactly ${WORD[n]} cells. You picked ${sel.length}.`, slip: false };
  if (k === 'set') {
    const us = E.unitsOf(sel[0]).filter(u => sel.every(c => E.units[u].includes(c)));
    if (!us.length) return { t: 'Those cells don’t all share one row, column or box.', slip: true };
    if (t[0] === 'n') {
      const ds = E.digits(sel.reduce((m, c) => m | g[c], 0));
      return { t: `Together those cells hold ${list(ds)}. That is ${WORD[ds.length]} digits for ${WORD[n]} cells, so nothing is locked.`, slip: true };
    }
    const best = us.map(u => { const out = E.units[u].filter(c => !sel.includes(c)).reduce((m, c) => m | g[c], 0); return [u, E.digits(sel.reduce((m, c) => m | g[c], 0) & ~out)]; }).sort((a, b) => b[1].length - a[1].length)[0];
    return { t: `In ${unitName(best[0])}, ${best[1].length ? 'only ' + list(best[1]) + (best[1].length > 1 ? ' are' : ' is') : 'no digit is'} confined to those cells. You need ${WORD[n]} such digits.`, slip: true };
  }
  if (k === 'fish') {
    const common = E.digits(sel.reduce((m, c) => m & g[c], 511));
    if (!common.length) return { t: 'A fish follows one digit. Those cells have no candidate in common.', slip: true };
    const rs = new Set(sel.map(E.row)).size, cs = new Set(sel.map(E.col)).size;
    if (rs !== n || cs !== n) return { t: `Those cells span ${WORD[rs]} ${rs > 1 ? 'rows' : 'row'} and ${WORD[cs]} ${cs > 1 ? 'columns' : 'column'}. ${an(t)[0].toUpperCase() + an(t).slice(1)} needs ${WORD[n]} of each.`, slip: true };
    return { t: 'The shape is right, but it leaks: the digit has other places in both the rows and the columns you chose. One direction must be closed.', slip: true };
  }
  const want = t === 'xy' ? '2, 2, 2' : '3, 2, 2', have = sel.map(c => E.bits[g[c]]).sort((a, b) => b - a).join(', ');
  if (want !== have) return { t: `Candidate counts should be ${want}. Yours are ${have}.`, slip: true };
  if (E.bits[sel.reduce((m, c) => m | g[c], 0)] !== 3) return { t: 'The three cells should use exactly three different digits between them.', slip: true };
  return { t: 'The digits or sight lines don’t connect. One cell, the pivot, must see both others, and the outer two must share the target digit.', slip: true };
}

// ---- Rounds ------------------------------------------------------------------
function choose() {
  let pool = S.mode === 'missed' ? S.missed.map(i => BY[i]).filter(Boolean)
    : S.mode === 'theme' ? PUZZLES.filter(p => p[1] === S.theme) : PUZZLES.filter(p => p[3]);
  const last = S.cur && S.cur.id;
  if (pool.length > 1) pool = pool.filter(p => p[0] !== last);
  if (S.mode === 'missed') return pool[0];
  let un = pool.filter(p => !S.seen.includes(p[0]));
  if (un.length < 6) { const ids = new Set(pool.map(p => p[0])); S.seen = S.seen.filter(i => !ids.has(i)); un = pool; }
  if (S.mode === 'rated') {                          // any pattern is equally likely, so the rating gives nothing away
    const ts = [...new Set(un.map(p => p[1]))], t = ts[Math.random() * ts.length | 0];
    un = un.filter(p => p[1] === t).sort((a, b) => Math.abs(a[2] - S.rating) - Math.abs(b[2] - S.rating)).slice(0, 12);
  }
  return un[Math.random() * un.length | 0];
}
function next() {
  const p = choose();
  if (!p) { S.mode = 'rated'; return next(); }
  if (S.mode !== 'missed') S.seen.push(p[0]);
  const pos = E.shuffle(E.decode(p[4]), Math.random);
  S.cur = { id: p[0], mode: S.mode, s: E.encode(pos.g, pos.given), step: 1, sel: [], marks: [], hint: 0, failed: false };
  S.delta = 0; digit = 0; msg = { t: '', k: '' }; filt = [];
  open(); startGuide(); save(); draw();
}

// ---- Guided practice ---------------------------------------------------------
// S.steps[pattern] = [stage, clean solves in that stage]; stage 1 asks fewer questions.
const guiding = () => S.cur.mode === 'theme' && S.cur.guide && S.cur.step < 3;
const asks = () => Guide.questions(puzzle()[1], G.g, all, S.cur.guide.stage, diagnose);
const ask = () => asks()[S.cur.guide.k](S.cur.guide.ctx);
function startGuide() {                              // (re)starts the questions, or drops them when unguided
  const c = S.cur; delete c.guide;
  if (c.mode !== 'theme' || !S.guided || c.step === 3) return;
  Object.assign(c, { step: 1, sel: [], marks: [] }); delete c.pat; found = null; digit = 0; msg = { t: '', k: '' };
  c.guide = { stage: (S.steps[puzzle()[1]] || [0])[0], k: 0, ctx: {}, sel: [], clean: true };
  settle();
}
function settle() {                                  // skips questions whose answer is already plain
  const u = S.cur.guide; let q;
  while ((q = ask()).skip) { u.ctx = q.skip; u.k++; }
  u.sel = q.start.slice();
}
function checkGuide() {
  const u = S.cur.guide, r = ask().check(u.sel);
  if (!r.ok) { if (!r.soft) u.clean = false; msg = { k: r.soft ? '' : 'bad', t: r.msg }; return; }
  u.ctx = r.ctx; msg = { t: '', k: '' };
  if (++u.k < asks().length) return settle();
  const t = puzzle()[1], st = S.steps[t] = S.steps[t] || [0, 0]; let more = '';
  lock(all[u.ctx.i]); S.cur.marks = found.elims.slice(); S.cur.step = 3;
  if (u.clean && st[0] === u.stage) {
    if (++st[1] === 3 && !st[0]) { S.steps[t] = [1, 0]; more = 'Three clean ones. Next time you get fewer questions.'; }
    else if (st[0] && st[1] >= 3) more = 'You’re finding these with little help. Try one unguided.';
  }
  msg = { k: 'good', t: `<b>${u.clean ? 'You found it' : 'Got there'}: ${low(t)}.</b> ${explain(found)}${more ? ` <b>${more}</b>` : ''}` };
}
function setGuided(on) {
  if (S.guided === on) return;
  S.guided = on; msg = { t: '', k: '' }; filt = [];
  if (S.cur.step < 3) { if (on) startGuide(); else { delete S.cur.guide; digit = 0; } }
}
function open() {                                    // rebuild what follows from S.cur
  const c = S.cur; G = E.decode(c.s); all = E.findAll(G.g);
  found = c.pat ? all.find(i => i.tech === c.pat[0] && E.same(i.cells, c.pat[1]) && E.same(i.digits, c.pat[2])) : null;
}
const puzzle = () => BY[S.cur.id], hidden = () => S.cur.mode === 'rated' && S.cur.step === 1 && !S.cur.hint;
const target = () => all.filter(i => i.tech === puzzle()[1] && i.elims.length)[0];

function score(ok) {                                 // counted once per puzzle
  const c = S.cur; if (c.scored) return; c.scored = true;
  const t = puzzle()[1], st = S.stats[t] = S.stats[t] || [0, 0]; st[1]++; if (ok) st[0]++;
  if (c.mode === 'rated') {
    const k = S.played < 15 ? 48 : 24, ex = 1 / (1 + 10 ** ((puzzle()[2] - S.rating) / 400));
    S.delta = Math.round(k * ((ok ? 1 : 0) - ex)); S.rating = Math.max(400, S.rating + S.delta); S.played++;
    S.streak = ok ? S.streak + 1 : 0; S.best = Math.max(S.best, S.streak);
  }
  if (ok) S.missed = S.missed.filter(i => i !== c.id);
  else { S.missed = S.missed.filter(i => i !== c.id); S.missed.push(c.id); }
}
function fail() { S.cur.failed = true; score(false); }
function lock(i) { found = i; S.cur.pat = [i.tech, i.cells, i.digits]; S.cur.sel = i.cells.slice(); S.cur.step = 2; S.cur.marks = []; }

function checkCells() {
  const c = S.cur, sel = c.sel.slice().sort((a, b) => a - b), t = puzzle()[1], free = c.mode === 'rated';
  const hits = all.filter(i => E.same(i.cells, sel)), useful = hits.filter(i => i.elims.length), goal = all.filter(i => i.tech === t && i.elims.length);
  let hit = useful.find(i => i.tech === t), mirror = null;
  if (!hit) { mirror = useful.find(i => goal.some(m => E.mirrors(i, m))); hit = mirror; }
  if (!hit && free) hit = useful[0];
  if (hit) {
    lock(hit);
    msg = { k: 'good', t: `<b>${name(hit.tech)}.</b> ` + (mirror ? `It makes the same cut as the ${low(t)} in the other cells of the unit, so it counts. ` : '') + 'Pick a digit, then tap cells to remove it.' };
    if (kind(hit.tech) === 'fish') digit = hit.digits[0];
  } else if (useful.length) msg = { k: '', t: `That’s a real ${low(useful[0].tech)}, but you’re practising the ${low(t)}. Keep looking.` };
  else if (hits.length) msg = { k: '', t: `That is a valid ${low(hits[0].tech)}, but it removes nothing here. Find one that does. This doesn’t count as a mistake.` };
  else if (all.some(i => i.base && i.elims.length && (free || i.tech === t) && sel.length >= Math.max(3, i.cells.length - 2) && sel.every(x => i.cells.includes(x))))
    msg = { k: '', t: 'Right so far, but the fish has more corners. Add the missing ones.' };
  else {
    const d = free && !c.hint ? { t: 'Those cells don’t form any of the nine patterns.', slip: true } : diagnose(sel, t);
    msg = { k: 'bad', t: d.t }; if (d.slip) fail();
  }
}
function checkMarks() {
  const c = S.cur, bad = c.marks.filter(e => !found.elims.includes(e) && !found.extra.includes(e)), left = found.elims.filter(e => !c.marks.includes(e));
  if (bad.length) {
    msg = { k: 'bad', t: `The pattern doesn’t remove ${list(bad.slice(0, 4).map(e => `${e % 10} from ${cellName(e / 10 | 0)}`))}${bad.length > 4 ? ' and others' : ''}. I’ve unmarked ${bad.length > 1 ? 'them' : 'it'}.` };
    c.marks = c.marks.filter(e => !bad.includes(e)); fail();
  } else if (left.length) msg = { k: '', t: `All correct so far. ${left.length === 1 ? 'One more candidate goes' : left.length + ' more candidates go'}.` };
  else finish(!c.failed);
}
function finish(ok, shown) {
  score(ok); S.cur.step = 3; digit = 0;
  msg = { k: ok ? 'good' : '', t: `<b>${shown ? 'Here it is: ' + low(found.tech) : ok ? 'Solved: ' + low(found.tech) : 'Got there: ' + low(found.tech)}.</b> ${explain(found)}` };
}
function hint() {
  const c = S.cur, i = found || target(), k = kind(i.tech); fail();
  if (c.step === 2) {
    if (c.hint < 10) { c.hint = 10; const cells = new Set(i.elims.map(e => e / 10 | 0)).size;
      msg = { k: '', t: k === 'set' ? (i.tech[0] === 'n' ? `Look for ${list(i.digits)} in the rest of ${list(i.shared.map(unitName))}.` : `Keep only ${list(i.digits)} in the marked cells.`) : k === 'fish' ? `Look down ${lines(i.cover)}, outside the marked cells.` : `The digit to remove is ${i.digits[0]}, from ${WORD[cells] || cells} ${cells > 1 ? 'cells' : 'cell'}.` }; }
    else { c.marks = i.elims.slice(); finish(false, true); }
    return;
  }
  if (!c.hint && c.mode === 'rated') { c.hint = 1; msg = { k: '', t: `Look for ${an(i.tech)}.` }; }
  else if (c.hint < 2) { c.hint = 2;
    if (k === 'fish') { digit = i.digits[0]; msg = { k: '', t: `Follow digit ${digit}. The closed lines are ${i.base[0] < 9 ? 'rows' : 'columns'}.` }; }
    else msg = { k: '', t: k === 'wing' ? `The outlined cell, ${cellName(i.pivot)}, is the pivot.` : `It is in ${unitName(i.unit)}.` }; }
  else { lock(i); if (k === 'fish') digit = i.digits[0]; msg = { k: '', t: 'Those are the cells. Now mark every candidate they remove.' }; }
}
function answer() { fail(); if (!found) lock(target()); S.cur.marks = found.elims.slice(); finish(false, true); }

// ---- Drawing -----------------------------------------------------------------
$('board').innerHTML = [...Array(81).keys()].map(c => `<button class="c" data-c="${c}"></button>`).join('');
const cells = [...$('board').children];
$('pad').innerHTML = [1, 2, 3, 4, 5, 6, 7, 8, 9].map(d => `<button id="d${d}" data-d="${d}">${d}</button>`).join('');

function draw() {
  const c = S.cur, step = c.step, t = puzzle()[1], i = found || (c.hint >= 2 ? target() : null), k = i && kind(i.tech);
  const u = guiding() ? ask() : null, v = u && u.view(S.cur.guide.sel), has = n => new Set(v && v[n] || []);
  const vl = has('lit'), vs = has('sel'), va = has('area'), vh = has('hit'), vc = has('cut'), vx = has('x');
  const canFilter = !u && c.mode !== 'rated' && step === 1, fl = canFilter && filt.length ? Guide.filter(t, filt, G.g, digit, c.sel) : null;
  const area = new Set(!i ? [] : k === 'set' ? E.units[i.unit] : k === 'fish' && step > 1 ? i.base.flatMap(u => E.units[u]) : []);
  const pivot = i && k === 'wing' && (step > 1 || c.hint >= 2) ? i.pivot : -1, marks = new Set(c.marks);
  $('board').className = 'board' + (step === 3 ? ' done' : '');
  cells.forEach((el, x) => {
    const m = G.g[x], ds = E.digits(m), one = ds.length === 1, sel = c.sel.includes(x), show = digit && !one && ds.includes(digit);
    const co = E.col(x), ro = E.row(x);
    el.className = 'c' + (one ? ' big' + (G.given[x] ? ' given' : '') + (ds[0] === digit ? ' same' : '') : '') + Examples.edge(x)
      + (area.has(x) ? ' area' : '') + (show ? ' has' : '') + (sel ? ' sel' : '') + (x === pivot ? ' pivot' : '');
    if (v) el.className = 'c' + (one ? ' big' + (G.given[x] ? ' given' : '') : '') + Examples.edge(x) + (va.has(x) ? ' area' : '') + (vh.has(x) ? ' has' : '')
      + (vs.has(x) ? ' sel' : '') + (vc.has(x) ? ' no' : '') + (x === v.pivot ? ' pivot' : '') + (v.lit && !vl.has(x) ? ' dim' : '');
    else if (fl && fl.lit && !fl.lit.has(x) && !sel) el.className = el.className.replace(' same', '') + ' dim';
    el.tabIndex = x === cursor ? 0 : -1;
    el.setAttribute('aria-label', `Row ${ro + 1}, column ${co + 1}: ` + (one ? ds[0] : 'candidates ' + ds.join(' ')));
    el.setAttribute('aria-pressed', v ? vs.has(x) || vc.has(x) : one ? ds[0] === digit : sel);
    el.innerHTML = one ? ds[0] : '<span class="p">' + [1, 2, 3, 4, 5, 6, 7, 8, 9].map(d => !ds.includes(d) ? '<span></span>'
      : `<span data-d="${d}" class="${v ? (vx.has(E.key(x, d)) ? 'x' : v.pill && E.key(x, d) in v.pill ? 'k k' + v.pill[E.key(x, d)] : '') : marks.has(E.key(x, d)) ? 'x' : d === digit || step === 3 && sel && found.digits.includes(d) ? 'd' : ''}">${d}</span>`).join('') + '</span>';
  });
  $('rating').textContent = S.rating; $('delta').textContent = S.delta ? (S.delta > 0 ? '+' : '−') + Math.abs(S.delta) : '';
  $('streak').textContent = S.streak; $('best').textContent = S.best;
  for (const m of ['rated', 'theme', 'missed']) $('m-' + m).setAttribute('aria-pressed', S.mode === m);
  $('m-missed').textContent = 'Missed' + (S.missed.length ? ' ' + S.missed.length : ''); $('m-missed').disabled = !S.missed.length && S.mode !== 'missed';
  $('title').textContent = hidden() ? 'Which pattern is here?' : step === 3 || found ? name(found.tech) : 'Find the ' + low(t);
  $('sub').textContent = hidden() ? 'Any of the nine. Mistakes and hints cost points.'
    : `Puzzle rated ${puzzle()[2]}` + (c.mode === 'rated' ? '. Mistakes and hints cost points.' : '. No effect on your rating.');
  Object.assign(document.body.dataset, { step, mode: S.mode });
  $('pickbox').hidden = S.mode !== 'theme'; $('pick').value = S.theme;
  $('msg').className = msg.k;
  $('msg').innerHTML = msg.t || (step === 1 ? 'Tap the cells that form the pattern, then check.' : 'Pick a digit, then tap each cell to remove it from.');
  $('msg').classList.toggle('plain', canFilter && !msg.t && !(fl && fl.say));
  if (fl && fl.say && !msg.t) $('msg').textContent = fl.say;
  $('msg').classList.toggle('told', !!u && !!msg.t);
  if (u) {
    const live = u.live && !msg.t ? u.live(S.cur.guide.sel) : '';
    $('msg').innerHTML = `<p>${u.text}</p>` + (msg.t || live ? `<p class="fb">${msg.t || live}</p>` : '');
  }
  $('dots').hidden = !u; if (u) $('dots').innerHTML = asks().map((_, n) => `<i class="${n <= S.cur.guide.k ? 'on' : ''}"></i>`).join('');
  $('filters').hidden = !canFilter; $('filters').innerHTML = !canFilter ? '' : Guide.filters(t).map(([id, label]) => `<button id="f-${id}" data-f="${id}" aria-pressed="${filt.includes(id)}">${label}</button>`).join('');
  $('g-on').setAttribute('aria-pressed', S.guided); $('g-off').setAttribute('aria-pressed', !S.guided);
  $('pad').hidden = $('padlab').hidden = !!u && u.type !== 'digit';
  $('padlab').textContent = u ? 'Pick digits' : step === 2 ? 'Pick a digit, then tap cells to remove it' : 'Highlight a digit';
  for (let d = 1; d <= 9; d++) $('d' + d).setAttribute('aria-pressed', u ? u.type === 'digit' && S.cur.guide.sel.includes(d) : d === digit);
  $('check').textContent = step === 1 ? `Check cells${c.sel.length ? ' (' + c.sel.length + ')' : ''}` : step === 2 ? `Check removals${c.marks.length ? ' (' + c.marks.length + ')' : ''}` : 'Next puzzle';
  if (u) $('check').textContent = 'Check';
  $('hint').textContent = u ? 'Show me' : 'Hint';
  $('check').disabled = u ? !S.cur.guide.sel.length : step === 1 && !c.sel.length || step === 2 && !c.marks.length;
  for (const b of ['hint', 'clear', 'answer']) $(b).hidden = step === 3 || b === 'answer' && !!u;
  $('example').hidden = hidden(); $('example').className = step === 3 || u ? 'wide' : ''; $('answer').className = hidden() ? 'wide' : '';
  document.querySelectorAll('#cards button').forEach(b => {
    const s = S.stats[b.dataset.t]; b.setAttribute('aria-pressed', S.mode === 'theme' && S.theme === b.dataset.t);
    b.querySelector('small').textContent = s ? `${s[0]} of ${s[1]} clean` : 'Not tried yet';
  });
}

// Pattern silhouettes: cells [row, column], tinted unit, joining lines.
const ART = {
  nt: { u: 'r4', c: [[4, 1], [4, 4], [4, 7]] }, xw: { c: [[2, 2], [2, 6], [6, 2], [6, 6]], l: [[2, 2, 2, 6], [6, 2, 6, 6], [2, 2, 6, 2], [2, 6, 6, 6]] },
  ht: { u: 'b4', c: [[3, 4], [4, 3], [5, 5]] }, xy: { c: [[1, 1], [1, 6], [6, 1]], l: [[1, 1, 1, 6], [1, 1, 6, 1]], x: [[6, 6]] },
  nq: { u: 'c4', c: [[0, 4], [3, 4], [5, 4], [8, 4]] }, xz: { c: [[4, 4], [3, 3], [4, 8]], l: [[4, 4, 3, 3], [4, 4, 4, 8]], x: [[4, 3]] },
  sf: { c: [[1, 1], [1, 4], [4, 4], [4, 7], [7, 1], [7, 7]], l: [[1, 1, 1, 4], [4, 4, 4, 7], [7, 1, 7, 7], [1, 1, 7, 1], [1, 4, 4, 4], [4, 7, 7, 7]] },
  hq: { u: 'b4', c: [[3, 3], [3, 5], [4, 4], [5, 3]] },
  jf: { c: [[1, 1], [1, 3], [3, 3], [3, 5], [5, 5], [5, 7], [7, 1], [7, 7]], l: [[1, 1, 1, 3], [3, 3, 3, 5], [5, 5, 5, 7], [7, 1, 7, 7], [1, 1, 7, 1], [1, 3, 3, 3], [3, 5, 5, 5], [5, 7, 7, 7]] }
};
const art = a => {
  const m = v => v * 10 + 5, u = !a.u ? '' : a.u[0] === 'r' ? '<rect x="0" y="40" width="90" height="10"/>' : a.u[0] === 'c' ? '<rect x="40" y="0" width="10" height="90"/>' : '<rect x="30" y="30" width="30" height="30"/>';
  return `<svg viewBox="-1 -1 92 92" aria-hidden="true"><rect width="90" height="90" rx="3" fill="var(--soft)"/><g fill="var(--hit)">${u}</g>
  <path d="M30 0V90M60 0V90M0 30H90M0 60H90" stroke="var(--line)" stroke-width="1.2"/>
  ${(a.l || []).map(l => `<path d="M${m(l[1])} ${m(l[0])}L${m(l[3])} ${m(l[2])}" stroke="var(--strong)" stroke-width="2"/>`).join('')}
  ${a.c.map(([r, c]) => `<rect x="${c * 10}" y="${r * 10}" width="10" height="10" rx="2.5" fill="var(--mark)" stroke="#0c2b33" stroke-width="1.2"/>`).join('')}
  ${(a.x || []).map(([r, c]) => `<path d="M${c * 10 + 2} ${r * 10 + 2}l6 6m0-6l-6 6" stroke="var(--cut)" stroke-width="2.6" stroke-linecap="round"/>`).join('')}</svg>`;
};
$('cards').innerHTML = E.TECH.map(t => `<button data-t="${t.id}" id="t-${t.id}">${art(ART[t.id])}<span>${t.name}</span><small></small></button>`).join('');

$('pick').innerHTML = E.TECH.map(t => `<option value="${t.id}">${t.name}</option>`).join('');

// ---- Input -------------------------------------------------------------------
const toggle = (a, v) => { const i = a.indexOf(v); if (i < 0) a.push(v); else a.splice(i, 1); };
const act = f => { f(); save(); draw(); };
function tap(x, d, precise) {
  const c = S.cur; cursor = x;
  if (guiding()) {
    const q = ask(), u = c.guide; if (q.type === 'digit' || !q.can(x)) return draw();
    const val = q.value ? q.value(x) : x;
    if (q.single) u.sel = u.sel[0] === val ? [] : [val]; else toggle(u.sel, val);
    msg = { t: '', k: '' }; save(); return draw();
  }
  if (E.bits[G.g[x]] === 1) return setDigit(E.digits(G.g[x])[0]);     // a placed number: highlight all its matches
  if (c.step === 3) return precise && d ? setDigit(d) : draw();
  if (c.step === 1) { toggle(c.sel, x); if (msg.k !== '' || c.hint < 1) msg = { t: '', k: '' }; }
  else {
    const e = digit || (precise ? d : 0);
    if (!e) msg = { k: '', t: 'Pick the digit to remove first, then tap the cells.' };
    else if (G.g[x] >> (e - 1) & 1) toggle(c.marks, E.key(x, e));
    else msg = { k: '', t: `${cellName(x)} has no ${e} to remove.` };
  }
  save(); draw();
}
$('board').addEventListener('click', e => {
  const b = e.target.closest('.c'); if (!b) return;
  const s = e.target.closest('[data-d]'); tap(+b.dataset.c, s ? +s.dataset.d : 0, e.pointerType === 'mouse');
});
$('board').addEventListener('keydown', e => {
  const mv = { ArrowUp: -9, ArrowDown: 9, ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (!mv) return;
  e.preventDefault(); const n = cursor + mv;
  if (n < 0 || n > 80 || Math.abs(mv) === 1 && E.row(n) !== E.row(cursor)) return;
  cells[cursor].tabIndex = -1; cursor = n; cells[n].tabIndex = 0; cells[n].focus();
});
const setDigit = d => {
  if (guiding()) {
    const q = ask(), u = S.cur.guide; if (q.type !== 'digit') return;
    if (q.single) u.sel = u.sel[0] === d ? [] : [d]; else toggle(u.sel, d);
    msg = { t: '', k: '' }; save(); return draw();
  }
  digit = digit === d ? 0 : d; draw();
};
$('pad').addEventListener('click', e => { const b = e.target.closest('button'); if (b) setDigit(+b.dataset.d); });
const go = () => { if ($('check').disabled) return; S.cur.step === 3 ? next() : act(guiding() ? checkGuide : S.cur.step === 1 ? checkCells : checkMarks); };
function help() {                                    // Hint, or the answer to the current guided question
  if (!guiding()) return hint();
  const u = S.cur.guide; u.sel = ask().show.slice(); u.clean = false; msg = { k: '', t: 'Here’s the answer. Look it over, then press Check.' };
}
$('check').onclick = go;
$('hint').onclick = () => act(help);
$('answer').onclick = () => act(answer);
$('clear').onclick = () => act(() => { if (guiding()) S.cur.guide.sel = []; else if (S.cur.step === 1) S.cur.sel = []; else S.cur.marks = []; msg = { t: '', k: '' }; });
// The example page lives at #example-<pattern>, so the browser's own Back works too.
const exampleId = () => { const m = /^#example-(\w\w)$/.exec(location.hash); return m && T[m[1]] ? m[1] : null; };
let scroll = 0, pushed = false;
function route() {
  const t = exampleId(), was = !$('ex').hidden;
  if (t) { Examples.show(t); if (!was) scroll = scrollY; }
  for (const i of ['ex', 'exlow']) $(i).hidden = !t;
  for (const i of ['gamehead', 'game', 'gamelow']) $(i).hidden = !!t;
  if (t) { scrollTo(0, 0); $('extitle').focus({ preventScroll: true }); }
  else if (was) { scrollTo(0, scroll); pushed = false; $('example').focus({ preventScroll: true }); }
}
function closeExample() {
  if (pushed) { history.back(); setTimeout(() => { if (exampleId()) location.hash = ''; }, 200); }
  else { history.replaceState(null, '', location.pathname + location.search); route(); }
}
addEventListener('hashchange', route);
$('example').onclick = () => { pushed = true; location.hash = 'example-' + (found ? found.tech : puzzle()[1]); };
$('back').onclick = closeExample;
$('exnext').onclick = () => Examples.last() ? closeExample() : Examples.next();
$('exmore').onclick = e => { const b = e.target.closest('button'); if (b) location.replace('#example-' + b.dataset.t); };
document.addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.target.tagName === 'SELECT') return;
  if (exampleId()) { if (e.key === 'ArrowRight') Examples.next(); else if (e.key === 'ArrowLeft') Examples.prev(); else if (e.key === 'Escape') closeExample(); return; }
  if (/^[1-9]$/.test(e.key)) setDigit(+e.key);
  else if (e.key === 'c' && S.cur.step < 3 || e.key === 'n' && S.cur.step === 3) go();
  else if (e.key === 'h' && S.cur.step < 3) act(help);
});
const mode = m => { if (S.mode === m && S.cur.step < 3) return; S.mode = m; next(); };
for (const m of ['rated', 'theme', 'missed']) $('m-' + m).onclick = () => mode(m);
$('cards').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; S.mode = 'theme'; S.theme = b.dataset.t; next(); document.querySelector('.top').scrollIntoView({ block: 'start' }); });
$('pick').onchange = () => { S.mode = 'theme'; S.theme = $('pick').value; next(); };
$('g-on').onclick = () => act(() => setGuided(true));
$('g-off').onclick = () => act(() => setGuided(false));
$('filters').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  const id = b.dataset.f, fs = Guide.filters(puzzle()[1]), group = fs.find(f => f[0] === id)[2];
  filt = filt.includes(id) ? filt.filter(f => f !== id) : [...filt.filter(f => fs.find(x => x[0] === f)[2] !== group), id];
  msg = { t: '', k: '' }; draw(); $('f-' + id).focus();
};
let armed = 0;
$('reset').onclick = () => {
  if (!armed) { $('reset').textContent = 'Erase rating and history?'; armed = setTimeout(() => { armed = 0; $('reset').textContent = 'Reset progress'; }, 4000); return; }
  clearTimeout(armed); armed = 0; $('reset').textContent = 'Reset progress'; S = fresh(); next();
};

// ---- Start -------------------------------------------------------------------
const hot = window.claude && window.claude.hot;
function start(d) {
  S = { ...fresh(), ...(d && d.v === 1 ? d : load() || {}) };
  if (S.cur && BY[S.cur.id]) { open(); if (S.cur.step > 1 && !found) next(); else { if (S.cur.step === 3) msg = { k: '', t: `<b>${name(found.tech)}.</b> ${explain(found)}` };
    const c = S.cur;                                 // a puzzle begun before guided practice existed carries on unguided
    if (c.mode === 'theme' && c.step < 3 && S.guided && !c.guide) { if (c.sel.length || c.step > 1 || c.hint) S.guided = false; else startGuide(); }
    draw(); } } else next();
  route();
}
if (hot && hot.snapshot) hot.snapshot(() => S);
if (hot && hot.ready) hot.ready(start); else start(hot && hot.data);
}

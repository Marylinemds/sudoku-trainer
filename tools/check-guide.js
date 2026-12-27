// Plays every position through guided practice, full and shortened, using each question's own answer.
const fs = require('fs'), path = require('path'), assert = require('assert'), E = require('../engine.js'), Guide = require('../guide.js');
const PUZZLES = new Function(fs.readFileSync(path.join(__dirname, '../puzzles.js'), 'utf8') + ';return PUZZLES')();
const asked = {}, texts = {}; let runs = 0;
for (const [id, t, , , s] of PUZZLES) for (const stage of [0, 1]) for (const turn of [0, 1]) {
  const pos = turn ? E.shuffle(E.decode(s), Math.random) : E.decode(s), g = pos.g, all = E.findAll(g), qs = Guide.questions(t, g, all, stage, () => ({ t: 'no', slip: true }));
  let ctx = {}, n = 0;
  for (const make of qs) {
    const q = make(ctx), tag = id + ' stage ' + stage;
    if (q.skip) { ctx = q.skip; continue; }
    n++; assert(q.text && !/undefined|NaN|  /.test(q.text), tag + ' text: ' + q.text); (texts[t] = texts[t] || new Set()).add(q.text.replace(/\d+/g, '#'));
    for (const sel of [q.start, q.show, q.show.slice(1)]) { q.view(sel); if (q.live) assert(!/undefined/.test(q.live(sel))); }
    if (q.type === 'cell') assert(q.show.every(q.can), tag + ' answer can be tapped');
    const wrong = q.type === 'digit' ? [1, 2, 3, 4, 5, 6, 7, 8, 9] : q.type === 'line' ? [0, 1, 2, 3, 4, 5, 6, 7, 8] : [...Array(81).keys()].filter(q.can);
    if (!q.single && wrong.length > q.show.length) { const r = q.check(wrong); assert(!r.ok && r.msg && !/undefined|NaN/.test(r.msg), tag + ' rejects everything: ' + JSON.stringify(r)); }
    const r = q.check(q.show); assert(r.ok, tag + ' accepts its answer: ' + r.msg); ctx = r.ctx;
  }
  const i = all[ctx.i]; assert(i && i.tech === t && i.elims.length, id + ' ends on the pattern');
  if (stage) assert(n <= 3); const k = t + stage; asked[k] = asked[k] || {}; asked[k][n] = (asked[k][n] || 0) + 1; runs++;
  // The matching filters never fade a cell of the pattern.
  for (const f of ['two+three', 'few', 'row', 'col', 'rows', 'cols', 'boxes']) for (const j of all.filter(x => x.tech === t && x.elims.length)) {
    const ids = f.split('+').filter(x => Guide.filters(t).some(y => y[0] === x)); if (!ids.length) continue;
    if (f === 'row' && j.base[0] > 8 || f === 'col' && j.base[0] < 9) continue;
    const u = ['rows', 'cols', 'boxes'].indexOf(f); if (u >= 0 && (j.unit / 9 | 0) !== u) continue;
    const { lit } = Guide.filter(t, ids, g, j.digits[0], []); assert(j.cells.every(c => lit.has(c)), id + ' filter ' + f + ' hides the pattern');
  }
}
console.log('questions asked per run:', JSON.stringify(asked)); if (process.argv[2]) for (const t in texts) console.log(t, [...texts[t]].slice(0, 9));
console.log(runs + ' guided runs OK');

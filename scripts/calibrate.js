// Calibrate the decision thresholds on your own labelled examples (the JEV-as-a-Judge paper recommends about 100).
//   1. use the app in dev: every decision is appended to data/decisions.jsonl
//   2. node scripts/calibrate.js --template [data/decisions.jsonl] > labelled.jsonl     then fill in "label" (the answer that was right) by hand
//   3. node scripts/calibrate.js labelled.jsonl [--use interrupt] [--act 0.95] [--ask 0.75]      accuracy against confidence, and suggested thresholds
// A row is {answer, confidence, label, use?, backend?}. Rows with label null are skipped.
const fs = require('fs');
const BUCKETS = [[0, .6], [.6, .7], [.7, .8], [.8, .85], [.85, .9], [.9, .95], [.95, 1.0001]];
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function analyze(rows, {act = .95, ask = .75, min = 3} = {}) {
  rows = rows.filter(r => r && r.label !== null && r.label !== undefined && typeof r.confidence === 'number');
  const hit = r => same(r.answer, r.label), acc = rs => rs.length ? rs.filter(hit).length / rs.length : null;
  const buckets = BUCKETS.map(([lo, hi]) => { const rs = rows.filter(r => r.confidence >= lo && r.confidence < hi); return {from: lo, to: Math.min(hi, 1), n: rs.length, accuracy: acc(rs)} });
  // the lowest confidence cut-off whose accepted rows are at least `target` accurate (with a few examples behind it)
  const suggest = target => { const cuts = [...new Set(rows.map(r => r.confidence))].sort((a, b) => a - b);
    for (const c of cuts) { const rs = rows.filter(r => r.confidence >= c); if (rs.length >= min && acc(rs) >= target) return {threshold: c, accuracy: acc(rs), coverage: rs.length / rows.length, n: rs.length} }
    return null };
  return {n: rows.length, accuracy: acc(rows), buckets, act: suggest(act), ask: suggest(ask), targets: {act, ask}};
}
module.exports = {analyze};

if (require.main === module) {
  const a = process.argv.slice(2), val = n => { const i = a.indexOf('--' + n); return i >= 0 ? a[i + 1] : null };
  const read = f => fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => { try { return JSON.parse(l) } catch (e) { return null } }).filter(Boolean);
  if (a.includes('--template')) {
    const f = a.find((x, i) => !x.startsWith('--') && a[i - 1] !== '--use') || 'data/decisions.jsonl', use = val('use');
    for (const r of read(f)) if (!use || r.use === use) console.log(JSON.stringify({use: r.use, backend: r.backend, question: r.question && r.question.instructions, options: r.question && r.question.options, stateHash: r.stateHash, answer: r.answer, confidence: r.confidence, label: null}));
  } else {
    const f = a.find((x, i) => !x.startsWith('--') && !['--use', '--act', '--ask'].includes(a[i - 1]));
    if (!f) { console.error('usage: node scripts/calibrate.js labelled.jsonl  (or --template)'); process.exit(1) }
    const use = val('use'), rows = read(f).filter(r => !use || r.use === use);
    const r = analyze(rows, {act: +val('act') || .95, ask: +val('ask') || .75});
    if (!r.n) { console.error('No labelled rows (label must not be null).'); process.exit(1) }
    console.log(`${r.n} labelled decisions, overall accuracy ${(r.accuracy * 100).toFixed(1)}%\n`);
    console.log('confidence    n   accuracy');
    for (const b of r.buckets) console.log(`${b.from.toFixed(2)}-${b.to.toFixed(2)}  ${String(b.n).padStart(4)}   ${b.accuracy == null ? '   -' : (b.accuracy * 100).toFixed(0).padStart(3) + '%'}`);
    const line = (name, s, t) => console.log(s ? `${name}: threshold ${s.threshold.toFixed(2)} keeps accuracy ${(s.accuracy * 100).toFixed(0)}% over ${s.n} decisions (${(s.coverage * 100).toFixed(0)}% of all)` : `${name}: no cut-off reaches ${(t * 100).toFixed(0)}% accuracy on this data`);
    console.log(''); line('act  ', r.act, r.targets.act); line('ask  ', r.ask, r.targets.ask);
    console.log('\nPut the numbers in Decider.CONFIG.uses.<use> (src/decider.js). Do not tune them closely to a few dozen rows.');
  }
}

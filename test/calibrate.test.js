const test = require('node:test'), assert = require('node:assert/strict');
const {analyze} = require('../scripts/calibrate.js');
// a decider that is right 100% above 0.9 and a coin flip below
const rows = [];
for (let i = 0; i < 20; i++) rows.push({answer: 'a', label: 'a', confidence: 0.93 + (i % 3) * .01});
for (let i = 0; i < 20; i++) rows.push({answer: 'a', label: i % 2 ? 'a' : 'b', confidence: 0.55 + (i % 3) * .01});
test('accuracy per bucket', () => {
  const r = analyze(rows);
  assert.equal(r.n, 40); assert.equal(r.accuracy, .75);
  assert.equal(r.buckets[0].accuracy, .5); assert.equal(r.buckets[5].accuracy, 1);
});
test('suggests the lowest confidence cut-off that reaches the target', () => {
  const r = analyze(rows, {act: .95});
  assert.ok(r.act.threshold >= .93 && r.act.threshold < 1); assert.equal(r.act.accuracy, 1); assert.equal(r.act.coverage, .5);
});
test('says so when no cut-off is accurate enough, and skips unlabelled rows', () => {
  const noisy = Array.from({length: 10}, (_, i) => ({answer: 'a', label: i % 2 ? 'a' : 'b', confidence: .5 + i * .01})).concat([{answer: 'a', label: null, confidence: .99}]);
  const r = analyze(noisy, {act: .95}); assert.equal(r.n, 10); assert.equal(r.act, null);
});
test('structured answers compare by value', () => {
  assert.equal(analyze([{answer: {s: 3}, label: {s: 3}, confidence: .9}]).accuracy, 1);
});

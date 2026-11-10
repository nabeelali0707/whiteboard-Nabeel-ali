const test = require('node:test'), assert = require('node:assert/strict');
const Tutor = require('../src/tutor.js'), D = require('../src/decider.js');
const Q = n => ({q: 'q' + n, key: 'k' + n, hint1: 'think-' + n, hint2: 'closer-' + n, explain: 'because-' + n, example: null});
const acts = (t, verdicts) => verdicts.map(v => t.answer(v).action);

test('ladder: hint1, hint2, then concede on the third miss', () => {
  const t = Tutor.create([Q(1), Q(2)]);
  assert.deepEqual(acts(t, ['wrong', 'wrong', 'wrong']), ['hint1', 'hint2', 'concede']);
  assert.equal(t.current().q, 'q2');   // moved on after conceding
});
test('concede brings the worked example and carries on, not before three misses', () => {
  const t = Tutor.create([Q(1), Q(2)]);
  t.answer('wrong'); t.answer('wrong');
  const last = t.answer('wrong');
  assert.equal(last.showExample, true); assert.equal(last.next, true);
});
test('correct answer: praise, no hints, next question', () => {
  const t = Tutor.create([Q(1), Q(2)]);
  const s = t.answer('correct');
  assert.equal(s.action, 'praise'); assert.equal(s.hinted, false); assert.equal(s.next, true); assert.equal(t.current().q, 'q2');
});
test('fade: after a success the next question starts at the lightest help again', () => {
  const t = Tutor.create([Q(1), Q(2), Q(3)]);
  assert.equal(t.answer('wrong').action, 'hint1'); assert.equal(t.answer('wrong').action, 'hint2');
  const s = t.answer('correct'); assert.equal(s.action, 'praise'); assert.equal(s.hinted, true);   // got there with help
  assert.equal(t.level(), 0);
  assert.equal(t.answer('wrong').action, 'hint1');   // NOT hint2: the ladder reset
});
test('fade also after a concession', () => {
  const t = Tutor.create([Q(1), Q(2)]);
  acts(t, ['wrong', 'wrong', 'wrong']);
  assert.equal(t.level(), 0); assert.equal(t.answer('wrong').action, 'hint1');
});
test('unsure: one free retry, then it counts as a miss', () => {
  const t = Tutor.create([Q(1)]);
  assert.equal(t.answer('unsure').action, 'rephrase');
  assert.equal(t.answer('unsure').action, 'hint1');
  assert.equal(t.level(), 1);
});
test('the quiz ends cleanly and counts first-try successes', () => {
  const t = Tutor.create([Q(1), Q(2), Q(3)]);
  t.answer('correct'); t.answer('wrong'); t.answer('correct'); const last = t.answer('correct');
  assert.equal(last.next, false); assert.equal(t.current(), null); assert.equal(t.answer('correct').action, 'finish');
  assert.deepEqual(t.progress(), {index: 3, total: 3, firstTry: 2});
});
test('skip moves on without a worked example', () => {
  const t = Tutor.create([Q(1), Q(2)]);
  const s = t.skip(); assert.equal(s.showExample, false); assert.equal(t.current().q, 'q2');
});
test('the teacher says something different for each rung', () => {
  const q = Q(1);
  const said = ['hint1', 'hint2', 'concede', 'praise', 'rephrase'].map(action => Tutor.say({action}, q));
  assert.equal(new Set(said).size, 5);
  assert.match(Tutor.say({action: 'hint1'}, q), /think-1/); assert.match(Tutor.say({action: 'hint2'}, q), /closer-1/); assert.match(Tutor.say({action: 'concede'}, q), /because-1/);
  assert.equal(Tutor.say({action: 'praise', hinted: true}, q), 'Yes, you got there.');
});

/* the judge, with a fake decider */
const decider = (answer, confidence) => ({decide: async () => [{answer, confidence, verdict: D.verdict(confidence, 'answer')}]});
test('judge: addresses it, partial, off target, unsure', async () => {
  const q = Q(1);
  assert.equal(await Tutor.judge(decider(2, .95), q, 'because of x'), 'correct');
  assert.equal(await Tutor.judge(decider(1, .95), q, 'something'), 'wrong');
  assert.equal(await Tutor.judge(decider(0, .95), q, 'banana'), 'wrong');
  assert.equal(await Tutor.judge(decider(2, .4), q, 'x'), 'unsure');   // low confidence is never trusted as a pass
  assert.equal(await Tutor.judge(decider(null, 0), q, 'x'), 'unsure');
});
test('judge is not swayed by length: it only passes what the decider scored', async () => {
  const asked = []; const spy = {decide: async (state, qs) => { asked.push({state, qs}); return [{answer: 0, confidence: .99, verdict: 'act'}] }};
  assert.equal(await Tutor.judge(spy, Q(1), 'word '.repeat(100)), 'wrong');
  assert.match(asked[0].qs[0].instructions, /not its length/); assert.equal(asked[0].qs[0].type, 'score');
  assert.match(asked[0].state, /What a good answer covers: k1/);
});
test('end to end with the real Decider and a fake backend: the ladder climbs on judged answers', async () => {
  const scripted = [{answer: 0, confidence: .95}, {answer: 1, confidence: .95}, {answer: 0, confidence: .95}, {answer: 2, confidence: .95}];
  D.register('llm', async () => [scripted.shift()]); D.CONFIG.backend = 'llm';
  const t = Tutor.create([Q(1), Q(2)]), seen = [];
  for (const a of ['no idea', 'sort of', 'hmm']) seen.push(t.answer(await Tutor.judge(D, t.current(), a)).action);
  seen.push(t.answer(await Tutor.judge(D, t.current(), 'got it')).action);
  assert.deepEqual(seen, ['hint1', 'hint2', 'concede', 'praise']);
});
test('parseQuiz keeps good questions, drops broken ones, caps at 3', () => {
  const good = n => ({q: 'q' + n, key: 'k', hint1: 'a', hint2: 'b', explain: 'c', example: {say: 'look', draw: [{t: 'text', text: 'x'}, 5]}});
  const out = Tutor.parseQuiz([good(1), {q: 'no hints'}, null, good(2), good(3), good(4)]);
  assert.equal(out.length, 3); assert.equal(out[0].example.draw.length, 1); assert.equal(out[0].example.clear, true);
  assert.equal(Tutor.parseQuiz([{q: 'x', hint1: 'a', hint2: 'b', explain: 'c'}])[0].example, null);
});

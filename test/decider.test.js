const test = require('node:test'), assert = require('node:assert/strict');
const D = require('../src/decider.js');
const choice = {type: 'choice', options: ['clarify', 'simplify', 'example'], instructions: 'what does the student want'};
const yesno = {type: 'yesno', instructions: 'is it on topic'};
const score = {type: 'score', levels: ['off target', 'partial', 'addresses it'], instructions: 'how well does it answer'};
const fake = answers => async () => answers;
const reset = (backend) => { D.CONFIG.backend = backend; D.CONFIG.uses.interrupt = {act: .85, ask: .6}; D.onDecision = null };

test('verdict: act above 0.85, ask from 0.6 to 0.85, escalate below 0.6', () => {
  assert.equal(D.verdict(.95), 'act'); assert.equal(D.verdict(.851), 'act');
  assert.equal(D.verdict(.85), 'ask'); assert.equal(D.verdict(.7), 'ask'); assert.equal(D.verdict(.6), 'ask');
  assert.equal(D.verdict(.59), 'escalate'); assert.equal(D.verdict(0), 'escalate');
});
test('thresholds can be set per use', () => {
  D.CONFIG.uses.interrupt = {act: .95, ask: .7};
  assert.equal(D.verdict(.9, 'interrupt'), 'ask'); assert.equal(D.verdict(.65, 'interrupt'), 'escalate'); assert.equal(D.verdict(.96, 'interrupt'), 'act');
  assert.equal(D.verdict(.9, 'gate'), 'act');
  reset('llm');
});
test('decide: act, ask and escalate come through a fake backend', async () => {
  reset('llm');
  for (const [conf, want] of [[.97, 'act'], [.72, 'ask'], [.3, 'escalate']]) {
    D.register('llm', fake([{answer: 'simplify', probabilities: {simplify: conf}, confidence: conf}]));
    const [r] = await D.decide('too hard', [choice]);
    assert.equal(r.answer, 'simplify'); assert.equal(r.verdict, want);
  }
});
test('decide: an answer that is not on offer is worthless and escalates', async () => {
  reset('llm');
  D.register('llm', fake([{answer: 'banana', confidence: .99}, {answer: 'maybe', confidence: .99}, {answer: 7, confidence: .99}]));
  const out = await D.decide('x', [choice, yesno, score]);
  for (const r of out) { assert.equal(r.answer, null); assert.equal(r.confidence, 0); assert.equal(r.verdict, 'escalate') }
});
test('decide: yes/no strings and score strings are accepted', async () => {
  reset('llm');
  D.register('llm', fake([{answer: 'yes', confidence: .9}, {answer: '2', confidence: .9}]));
  const [a, b] = await D.decide('x', [yesno, score]);
  assert.equal(a.answer, true); assert.equal(b.answer, 2);
});
test('decide: a failing or slow backend escalates instead of throwing', async () => {
  reset('llm');
  D.register('llm', async () => { throw new Error('boom') });
  assert.equal((await D.decide('x', [choice]))[0].verdict, 'escalate');
  D.register('llm', () => new Promise(() => {}));
  const keep = D.CONFIG.timeoutMs; D.CONFIG.timeoutMs = 30;
  assert.equal((await D.decide('x', [choice]))[0].verdict, 'escalate'); D.CONFIG.timeoutMs = keep;
});
test('swapping backends is the one config line', async () => {
  D.register('llm', fake([{answer: 'clarify', confidence: .9}])); D.register('jev', fake([{answer: 'example', confidence: .9}]));
  D.CONFIG.backend = 'llm'; assert.equal((await D.decide('x', [choice]))[0].answer, 'clarify');
  D.CONFIG.backend = 'jev'; assert.equal((await D.decide('x', [choice]))[0].answer, 'example');
  D.CONFIG.backend = 'auto'; D.setAvailable({jev: false}); assert.equal((await D.decide('x', [choice]))[0].answer, 'clarify');
  D.setAvailable({jev: true}); assert.equal((await D.decide('x', [choice]))[0].answer, 'example');
  reset('llm');
});
test('every decision is logged with state hash, question, answer, confidence, backend and latency', async () => {
  reset('llm'); const log = []; D.onDecision = e => log.push(e);
  D.register('llm', fake([{answer: 'example', probabilities: {example: .9}, confidence: .9}]));
  await D.decide('show me one', [choice], {use: 'interrupt'});
  assert.equal(log.length, 1);
  const e = log[0]; assert.equal(e.backend, 'llm'); assert.equal(e.use, 'interrupt'); assert.equal(e.answer, 'example'); assert.equal(e.confidence, .9);
  assert.equal(e.stateHash, D.hash('show me one')); assert.equal(typeof e.latencyMs, 'number'); assert.equal(e.question.type, 'choice'); assert.equal(e.verdict, 'act');
  reset('llm');
});
test('llm reply parsing: fences, prose around the array, garbage', () => {
  const qs = [choice, yesno];
  assert.deepEqual(D.parseLLM('```json\n[{"answer":"clarify","confidence":0.9},{"answer":true,"confidence":0.8}]\n```', qs).map(x => x.answer), ['clarify', true]);
  assert.equal(D.parseLLM('Sure! [{"answer":"clarify"}] hope that helps', qs)[0].answer, 'clarify');
  assert.equal(D.parseLLM('no json here', qs), null);
  assert.equal(D.parseLLM('[{"answer":', qs), null);
  assert.equal(D.parseLLM('[{"answer":"clarify"}]', qs)[1], undefined);   // short reply: the missing one normalises to confidence 0
});
test('jev request mapping matches the System One API', () => {
  const q = D.toJev([{...choice, criteria: {clarify: 'asks what something means'}}, score, yesno]);
  assert.deepEqual(q.q0, {type: 'choice', instructions: choice.instructions, criteria: {clarify: 'asks what something means', simplify: 'simplify', example: 'example'}});
  assert.deepEqual(q.q1, {type: 'score', instructions: score.instructions, criteria: score.levels});
  assert.deepEqual(q.q2, {type: 'noul', instructions: yesno.instructions});
});
test('jev response mapping: choice, score (argmax), noul (distance from 0.5 is the confidence)', () => {
  const out = D.fromJev({
    q0: {type: 'choice', choice: 'simplify', confidence: .8, probabilities: {clarify: .1, simplify: .8, example: .1}},
    q1: {type: 'score', score: 1.7, confidence: .55, probabilities: {'0': .1, '1': .1, '2': .8}},
    q2: {type: 'noul', noul: .98}}, [choice, score, yesno]);
  assert.deepEqual(out[0], {answer: 'simplify', probabilities: {clarify: .1, simplify: .8, example: .1}, confidence: .8});
  assert.equal(out[1].answer, 2); assert.equal(out[1].confidence, .55);
  assert.equal(out[2].answer, true); assert.ok(Math.abs(out[2].confidence - .98) < 1e-9);
  assert.equal(D.fromJev({q0: {type: "noul", noul: 0.1}}, [yesno])[0].answer, false);
  assert.equal(D.fromJev({}, [choice])[0], null);
});

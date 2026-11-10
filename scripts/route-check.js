// Real calls to the question router, with the server running: node scripts/route-check.js [port]. Costs a few cents at most.
// Prints what Jev chose, how sure it was, and how long it took. Fails on any wrong replay/repeat/slower/continue:
// sending a question to the LLM by mistake only costs a few seconds, but a wrong action ignores the student.
const port = process.argv[2] || 5173;
const scenes = [
  'What if a word could look at every other word to work out what it means?',
  'Each word starts as a list of numbers called a vector.',
  'We turn each vector into three new ones: a query, a key and a value.',
  'The query is what a word is looking for, the key is what a word offers.',
  'We compare a query with each key using a dot product, which measures how aligned they are.',
  'Softmax turns those scores into weights that add up to one.',
  'Each word then takes a weighted sum of all the values.'];
const cases = [
  ['wait, what was a key again?', 'go_back', 3], ['can you show the query and key part again?', 'go_back', 3],
  ['go back to where you explained vectors', 'go_back', 1], ['remind me what softmax did', 'go_back', 5],
  ['what were the three new vectors called?', 'go_back', 2], ['show me the dot product bit again', 'go_back', 4],
  ['say that again', 'repeat'], ["sorry, I didn't catch that", 'repeat'], ['can you repeat the last part?', 'repeat'], ['huh? one more time', 'repeat'],
  ['slow down please', 'slower'], ["you're going too fast", 'slower'], ['too quick for me', 'slower'],
  ['ok got it, keep going', 'continue'], ['makes sense, continue', 'continue'], ['next', 'continue'], ['yes I understand', 'continue'],
  ['why a dot product and not something else?', 'new_answer'], ['give me a real example', 'new_answer'], ['how is this different from an RNN?', 'new_answer'],
  ['why do we need three vectors instead of one?', 'new_answer'], ['explain that like I am ten', 'new_answer'], ['what happens with very long sentences?', 'new_answer'],
  ['who invented this?', 'new_answer'], ['does the order of words matter here?', 'new_answer'], ['what does softmax look like as a formula?', 'new_answer'],
  ['is a key the same as a value?', 'new_answer'], ['what is the capital of France?', 'new_answer'],
];
(async () => {
  const ms = []; let wrongAct = 0, missed = 0;
  for (const [question, want, wantScene] of cases) {
    const t = Date.now();
    const r = await fetch(`http://127.0.0.1:${port}/api/route`, {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({question, scenes, current: scenes.length - 1})});
    const d = await r.json(), took = Date.now() - t; ms.push(took);
    if (!r.ok) { console.log('HTTP', r.status, d.code, String(d.message).slice(0, 200)); process.exitCode = 1; continue }
    const ok = d.action === want && (want !== 'go_back' || d.scene === wantScene);
    const tag = ok ? 'ok   ' : d.action === 'new_answer' ? 'miss ' : 'WRONG';
    if (!ok) d.action === 'new_answer' ? missed++ : wrongAct++;
    console.log(tag, String(took).padStart(5) + 'ms', (d.action + (d.scene != null ? ':' + d.scene : '')).padEnd(12), 'raw', String(d.raw).padEnd(10), 'p', (d.p || 0).toFixed(2), 'ps', (d.ps || 0).toFixed(2), '|', question);
  }
  ms.sort((a, b) => a - b);
  console.log(`\n${cases.length} questions: ${wrongAct} wrong actions, ${missed} sent to the LLM needlessly. Latency median ${ms[ms.length >> 1]}ms, max ${ms[ms.length - 1]}ms`);
  if (wrongAct) process.exitCode = 1;
})();

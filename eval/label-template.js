// Makes the worksheet for labelling scenes (the scene gate threshold needs about 100 of these, labelled by a person).
//   node eval/label-template.js > eval/labels.jsonl      then set "label" to "good" or "bad" on each line
// "good" = readable, consistent with earlier scenes, and the narration matches what is drawn. Look at the scene in the app first (or ?debug=1).
// A labelled file is what `Decider` gate decisions are compared with when tuning Decider.CONFIG.uses.gate (see npm run calibrate).
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '..', 'test', 'fixtures');
for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.json')).sort()) {
  const l = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
  l.scenes.forEach((s, i) => console.log(JSON.stringify({lesson: f.replace(/\.json$/, ''), scene: i + 1, say: s.say,
    drawn: s.draw.map(e => e.label || e.text || e.name || e.t).filter(Boolean), terms: (l.plan && l.plan.terms) || [], label: null})));
}

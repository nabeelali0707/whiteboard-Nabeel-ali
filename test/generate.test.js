const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('src/generate.js','utf8').split('/* ---------- AI access')[0];
const ctx=vm.createContext({ICON_NAMES:'cell(nucleus),sun',TOPIC_TYPES:{dsa:{},math:{},comparison:{},process:{}},S:{kid:false},iconExtras:q=>/volcano/i.test(q)?'volcano(crater,vent,lava)':'',csHeuristic:q=>/binary search/i.test(q),clamp:(v,a,b)=>Math.max(a,Math.min(b,v))});
vm.runInContext(source,ctx);
const run=s=>vm.runInContext(s,ctx);
test('old plans stay valid; visual plans are bounded and reject invalid beat references',()=>{
  const p=JSON.parse(run('JSON.stringify(cleanPlan({beats:["Hook","Explain","Recap"],visuals:[{beat:1,figure:"one two three four five six seven eight nine",layout:"hero"},{beat:1,figure:"duplicate"},{beat:9,figure:"absent"},{beat:2,figure:"valid",layout:"invalid"}],stage:"A volcano"}))'));
  assert.equal(p.stage,'A volcano');assert.equal(p.visuals.length,2);assert.equal(p.visuals[0].figure.split(' ').length,8);assert.equal(p.visuals[1].layout,'free');
  assert.equal(run('cleanPlan({beats:["Hook","Explain","Recap"]}).visuals'),undefined);
  assert.equal(run('cleanPlan({beats:[]})'),null);
});
test('prompts include only relevant modules and carry visual plans',()=>{
  const plain=run('buildPrompt("volcano",null,"")');
  assert.ok(plain.includes('"t":"group"'));assert.ok(!plain.includes('DATA STRUCTURE ELEMENTS'));assert.ok(!plain.includes('"t":"graph"'));assert.ok(!plain.includes('"t":"mascot"'));
  assert.ok(run('buildPrompt("binary search",null,"")').includes('DATA STRUCTURE ELEMENTS'));
  assert.ok(run('buildPrompt("derivatives",null,"")').includes('"fn":"x^2-2"'));
  assert.ok(run('buildPrompt("volcano",null,"AUDIENCE: a child")').includes('"t":"mascot"'));
  const p=run('buildPrompt("volcano",cleanPlan({beats:["Hook","Explain","Recap"],stage:"The volcano",visuals:[{beat:2,figure:"magma chamber",layout:"hero"}]}),"")');
  assert.ok(p.includes('Keep this worked example: The volcano'));assert.ok(p.includes('Draw: magma chamber | Layout: hero'));
});
test('newer icons are listed only for topics where they belong',()=>{
  assert.ok(run('buildPrompt("how a volcano erupts",null,"")').includes('MORE ICONS for this topic (exact object only): volcano(crater,vent,lava)'));
  assert.ok(!run('buildPrompt("binary search",null,"")').includes('MORE ICONS'));
});
test('examples obey element count and references are defined before use',()=>{
  const examples=JSON.parse(run('JSON.stringify(EXAMPLES)'));
  for(const ex of Object.values(examples)){
    assert.ok(ex.draw.length<=4);const ids=new Set();
    for(const e of ex.draw){for(const ref of [e.target,e.to,e.from])if(typeof ref==='string'&&!['right'].includes(ref))assert.ok(ids.has(ref.split(/[.@]/)[0]),ref);if(e.id)ids.add(e.id)}
  }
});
test('extractor still handles streamed JSON lines and escaped braces',()=>{
  const extract=run('makeExtractor()'),first=JSON.stringify({say:'a } "quote"',draw:[]}),second=JSON.stringify({say:'b',draw:[]});
  assert.equal(extract(first.slice(0,-1)).length,0);
  assert.equal(extract(first+'\n'+second).length,2);
});

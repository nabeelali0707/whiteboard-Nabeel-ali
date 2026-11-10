const test=require('node:test'),assert=require('node:assert/strict');
const Lint=require('../src/lint.js');
const codes=r=>r.issues.map(i=>i.code);
const group=(id,extra={})=>({t:'group',id,parts:[{s:'circle',n:'core',at:[50,50],r:20}],...extra});

test('a clean scene passes through unchanged',()=>{
  const draw=[group('a'),group('b'),{t:'arrow',from:'a',to:'b',label:'causes'},{t:'tag',text:'Core',to:'a.core'}],r=Lint.lintScene({draw},new Map());
  assert.deepEqual(r.issues,[]);assert.deepEqual(r.draw,draw);assert.equal(r.moved+r.renamed,0);
});
test('does not mutate the scene it is given',()=>{
  const draw=[{t:'arrow',from:'a',to:'b'},group('a'),group('b')],before=JSON.stringify(draw);Lint.lintScene({draw},new Map());assert.equal(JSON.stringify(draw),before);
});
test('a connector written before its figures is moved after them',()=>{
  const r=Lint.lintScene({draw:[{t:'arrow',from:'a',to:'b'},group('a'),{t:'tag',text:'T',to:'b.core'},group('b')]},new Map());
  assert.deepEqual(r.draw.slice(0,2).map(e=>e.t),['group','group']);assert.deepEqual(r.draw.slice(2).map(e=>e.t).sort(),['arrow','tag']);assert.ok(r.moved>=1);assert.deepEqual(r.issues,[]);
});
test('ids that contain "." or "@" are renamed together with every reference to them',()=>{
  const r=Lint.lintScene({draw:[group('cell.one'),group('b'),{t:'arrow',from:'cell.one',to:'b'},{t:'highlight',target:'cell.one.core'}]},new Map());
  assert.equal(r.draw[0].id,'cell_one');assert.equal(r.draw[2].from,'cell_one');assert.equal(r.draw[3].target,'cell_one.core');assert.equal(r.renamed,1);assert.deepEqual(r.issues,[]);
});
test('unknown element types, empty figures and broken graphs are removed and reported as errors',()=>{
  const r=Lint.lintScene({draw:[{t:'laser'},{t:'group',parts:[{s:'script'}]},{t:'graph',fn:'alert(1)'},{t:'text',text:'  '},{t:'box',label:'ok'}]},new Map());
  assert.deepEqual(r.draw.map(e=>e.t),['box']);assert.deepEqual(codes(r),['unknown-type','bad-figure','bad-graph','empty-text']);
  assert.deepEqual(r.issues.map(i=>i.index),[0,1,2,3]);assert.equal(Lint.errors(r).length,4);assert.equal(Lint.describe(r).length,4);
});
test('references must resolve: to this scene, to earlier scenes, and to named parts',()=>{
  const before=Lint.knownAfter([group('old'),{t:'icon',name:'cell',id:'c'}]);
  const ok=Lint.lintScene({draw:[group('new'),{t:'arrow',from:'old',to:'new'},{t:'tag',text:'N',to:'old.core'}]},before);assert.deepEqual(ok.issues,[]);
  const bad=Lint.lintScene({draw:[group('new'),{t:'arrow',from:'gone',to:'new'},{t:'tag',text:'N',to:'new.nope'},{t:'highlight',target:'ghost'}]},before);
  assert.deepEqual(codes(bad),['dangling-ref','dangling-part','dangling-ref']);assert.deepEqual(bad.draw.map(e=>e.t),['group']);
});
test('coordinates are a valid fallback for a missing id, and slots are not references',()=>{
  const r=Lint.lintScene({draw:[group('a'),{t:'arrow',from:'missing',fromAt:[2,2],to:'a'},{t:'tag',text:'T',to:'missing',at:[3,3]},{t:'move',target:'a',to:'right'},{t:'arrow',from:[1,1],to:[3,3]}]},new Map());
  assert.deepEqual(r.issues,[]);assert.equal(r.draw.length,5);
});
test('erase makes an id unknown for later scenes; graph positions and data-structure parts are accepted',()=>{
  const k=Lint.knownAfter([group('a'),{t:'array',id:'arr',items:[1,2]},{t:'graph',id:'g',fn:'x'},{t:'erase',target:'a'}]);
  assert.equal(k.has('a'),false);assert.ok(k.has('arr')&&k.has('g'));
  const r=Lint.lintScene({draw:[{t:'tag',text:'x',to:'arr.1'},{t:'move',target:'p',to:'g@0.5'},{t:'tag',text:'o',to:'g.origin'}]},k);
  assert.deepEqual(codes(r),['dangling-ref']);assert.equal(r.removed[0].el.target,'p');
});
test('erase or animate of something that is not there is a harmless warning, not an error',()=>{
  const r=Lint.lintScene({draw:[group('a'),{t:'erase',target:'zzz'},{t:'animate',target:'yyy',anim:'spin'}]},new Map());
  assert.deepEqual(codes(r),['stale-target','stale-target']);assert.equal(Lint.errors(r).length,0);assert.equal(r.draw.length,1);
});
test('warnings never remove anything: long labels, duplicate ids, crowded scenes',()=>{
  const draw=[group('a',{label:'one two three four five'}),group('a'),...Array.from({length:6},(_,i)=>group('x'+i))],r=Lint.lintScene({draw},new Map());
  assert.ok(codes(r).includes('long-label')&&codes(r).includes('duplicate-id')&&codes(r).includes('crowded-scene'));assert.equal(Lint.errors(r).length,0);assert.equal(r.draw.length,8);
});
test('a scene whose every element was invalid is an error',()=>{
  const r=Lint.lintScene({draw:[{t:'laser'},{t:'erase',target:'x'}]},new Map());assert.ok(codes(r).includes('nothing-drawn'));
  assert.ok(!codes(Lint.lintScene({draw:[{t:'highlight',target:'a'}]},Lint.knownAfter([group('a')]))).includes('nothing-drawn'));   // an annotation-only scene is legitimate
  assert.equal(Lint.lintScene({draw:[]},new Map()).issues.length,0);   // an empty scene is the model's choice
});
test('every element type the engine accepts is known to the lint',()=>{
  for(const t of ['text','box','circle','icon','path','graph','wave','mascot','array','list','tree','stack','queue','net','code','arrow','line','tag','bubble','highlight','erase','animate','zoom','move','arrayState','graphSecant','group','ellipse','poly','diamond','cylinder','cloud','star','angle','brace','numberline','bars','pie','table','timeline','grid'])assert.ok(Lint.TYPES.has(t),t);
});
test('the saved fixtures lint without errors that the engine would not also drop',()=>{
  const fs=require('node:fs'),dir='test/fixtures';let scenes=0,errors=[];
  for(const f of fs.readdirSync(dir).filter(f=>f.endsWith('.json'))){const l=JSON.parse(fs.readFileSync(dir+'/'+f,'utf8'));let board=new Map();
    for(const [i,sc] of l.scenes.entries()){if(sc.clear||i===0)board=new Map();const r=Lint.lintScene(sc,board);scenes++;board=Lint.knownAfter(r.draw,board);for(const e of Lint.errors(r))errors.push(f+' scene '+(i+1)+': '+e.code)}}
  assert.ok(scenes>40);console.log('# fixtures: '+scenes+' scenes, '+errors.length+' lint errors'+(errors.length?' ('+errors.slice(0,6).join('; ')+')':''));
  assert.ok(errors.length/scenes<.2,errors.join('\n'));   // old lessons were not written for this lint; a few dropped elements are expected, wholesale breakage is not
});

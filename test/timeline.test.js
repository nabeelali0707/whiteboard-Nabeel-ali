const test=require('node:test'),assert=require('node:assert/strict');
const Timeline=require('../src/timeline.js');
const scenes=[
  {say:'Water evaporates from the ocean and rises as vapour into the sky.',pause:1,draw:[{t:'box'},{t:'arrow',cue:'rises'},{t:'text'}]},
  {say:'Then it cools.',pause:0,draw:[{t:'circle'}]},
  {say:'',pause:0,draw:[]}];
test('build lays scenes end to end and is pure',()=>{
  const a=Timeline.build(scenes),b=Timeline.build(scenes);assert.deepEqual(a,b);
  assert.equal(a.scenes.length,3);assert.equal(a.scenes[0].start,0);
  for(let i=1;i<3;i++)assert.ok(Math.abs(a.scenes[i].start-(a.scenes[i-1].start+a.scenes[i-1].dur))<1e-9);
  assert.ok(Math.abs(a.total-a.scenes.reduce((t,s)=>t+s.dur,0))<1e-9);
  assert.equal(JSON.stringify(scenes).includes('start'),false);   // inputs untouched
});
test('cues: first drawing starts at once, a cue phrase is honoured, order never goes backwards',()=>{
  const c=Timeline.cues(scenes[0]);assert.equal(c[0],0);assert.ok(c[1]>=scenes[0].say.toLowerCase().indexOf('rises')-8);assert.ok(c[2]>=c[1]);
  assert.deepEqual(Timeline.cues({say:'x',draw:[]}),[]);
});
test('at: scene, narration position, finished drawings and the drawing in progress',()=>{
  const tl=Timeline.build(scenes),s0=tl.scenes[0];
  const start=Timeline.at(tl,0);assert.equal(start.scene,0);assert.equal(start.char,0);assert.deepEqual(start.done,[]);assert.equal(start.active.index,0);assert.ok(start.active.p<.01);
  const mid=Timeline.at(tl,s0.items[1].start+s0.items[1].dur*.5);assert.equal(mid.scene,0);assert.deepEqual(mid.done,[0]);assert.equal(mid.active.index,1);assert.ok(Math.abs(mid.active.p-.5)<1e-6);
  const end=Timeline.at(tl,s0.dur-.01);assert.equal(end.scene,0);assert.deepEqual(end.done,[0,1,2]);assert.equal(end.active,null);
  assert.equal(Timeline.at(tl,s0.dur+.01).scene,1);
  assert.equal(Timeline.at(tl,-5).scene,0);assert.equal(Timeline.at(tl,1e9).scene,2);assert.equal(Timeline.at({scenes:[],total:0},3),null);
  assert.ok(Timeline.at(tl,s0.talk/2).char>0&&Timeline.at(tl,s0.talk/2).char<s0.len);
});
test('seeking is monotone: later instants never show fewer finished drawings or less narration within a scene',()=>{
  const tl=Timeline.build(scenes);let last=null;
  for(let t=0;t<=tl.total;t+=.05){const p=Timeline.at(tl,t);if(last&&p.scene===last.scene){assert.ok(p.char>=last.char);assert.ok(p.done.length>=last.done.length)}last=p}
});
test('a measured scene duration replaces the estimate and rescales cue times',()=>{
  const est=Timeline.build(scenes),measured=Timeline.build([{...scenes[0],dur:est.scenes[0].dur*2},...scenes.slice(1)]);
  assert.ok(Math.abs(measured.scenes[0].dur-est.scenes[0].dur*2)<1e-9);assert.ok(measured.scenes[0].items[1].start>est.scenes[0].items[1].start);
  assert.ok(measured.scenes[1].start>est.scenes[1].start);
});
test('sceneStart and sceneDrawn bracket a scene',()=>{
  const tl=Timeline.build(scenes);assert.equal(Timeline.sceneStart(tl,1),tl.scenes[1].start);
  const d=Timeline.sceneDrawn(tl,0);assert.ok(d>0&&d<=tl.scenes[0].start+tl.scenes[0].dur);assert.deepEqual(Timeline.at(tl,d-1e-6).done.concat(Timeline.at(tl,d-1e-6).active?[Timeline.at(tl,d-1e-6).active.index]:[]).sort(),[0,1,2]);
  assert.equal(Timeline.sceneDrawn(tl,9),0);
});

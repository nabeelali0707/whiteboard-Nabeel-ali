const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const ctx=vm.createContext({document:{getElementById(){return null}}});
vm.runInContext(fs.readFileSync('src/icons.js','utf8')+';this.out={ICONS,ICON_ANCHORS,ICON_NAMES,ICON_GROUPS,ICON_EXTRA,iconExtras};',ctx);
const {ICONS,ICON_ANCHORS,ICON_NAMES,ICON_GROUPS,ICON_EXTRA,iconExtras}=ctx.out;
test('every icon is made of safe path commands inside its 100 box',()=>{
  for(const [name,mk] of Object.entries(ICONS)){const specs=mk();assert.ok(Array.isArray(specs)&&specs.length,name);
    for(const s of specs){assert.match(s.d,/^[MLCQAZHVTSmlcqazhv0-9eE.,\s-]+$/,name);for(const v of s.d.match(/-?\d+\.?\d*/g)||[])assert.ok(+v>=-3&&+v<=103,name+' '+v)}}
});
test('anchors belong to real icons and lie inside the box',()=>{
  for(const [name,parts] of Object.entries(ICON_ANCHORS)){assert.ok(ICONS[name],name);for(const [part,p] of Object.entries(parts)){assert.match(part,/^[A-Za-z0-9_-]+$/);assert.ok(p.length===2&&p.every(v=>v>=0&&v<=100),name+'.'+part)}}
});
test('the figure library is larger than before and every grouped icon exists',()=>{
  assert.ok(Object.keys(ICONS).length>=100);for(const g of Object.values(ICON_GROUPS))for(const n of g.names)assert.ok(ICONS[n]&&ICON_ANCHORS[n],n);
});
test('the always-on prompt list stays short; extras appear only for matching topics',()=>{
  assert.ok(ICON_NAMES.length<800);for(const n of ICON_EXTRA)assert.ok(!ICON_NAMES.split(', ').some(x=>x.startsWith(n+'(')||x===n),n);
  assert.match(iconExtras('how does a volcano erupt'),/volcano\(crater,vent,lava\)/);assert.match(iconExtras('how a bill becomes law'),/gavel/);assert.match(iconExtras('how do lungs work'),/lungs/);
  assert.equal(iconExtras('how does binary search work'),'');assert.equal(iconExtras(''),'');
});

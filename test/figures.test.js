const test=require('node:test'),assert=require('node:assert/strict');
const Figures=require('../src/figures.js');

test('group compiles bounded paths and named parts without mutating input',()=>{
  const el={t:'group',parts:[{s:'poly',n:'cone',pts:[[8,92],[40,30],[60,30],[92,92]],fill:true,c:'red'},{s:'ellipse',n:'chamber',at:[50,82],rx:16,ry:6},{s:'text',text:'magma chamber extra',at:[50,82]}]},before=JSON.stringify(el),result=Figures.compile(el);
  assert.equal(result.parts.length,3);assert.deepEqual(result.anchors.chamber,[50,82]);assert.equal(result.parts[0].fill,true);assert.equal(result.parts[2].text,'magma chambe');assert.equal(JSON.stringify(el),before);
});
test('invalid parts are dropped, names cannot overwrite inherited properties, count is bounded',()=>{
  const r=Figures.compile({t:'group',parts:[{s:'script',text:'bad'},{s:'path',d:'M 0 0 <script>'},{s:'circle',n:'a',r:5},{s:'circle',n:'a',r:6},{s:'circle',n:'__proto__',r:5},...Array.from({length:30},()=>({s:'circle',r:2}))]});
  assert.equal(r.parts.length,21);assert.equal(r.dropped,14);assert.deepEqual(r.anchors.__proto__,[50,50]);assert.equal(Object.getPrototypeOf(r.anchors),null);
  assert.equal(Figures.compile({t:'unknown'}),null);assert.equal(Figures.compile({t:'group',parts:[null]}),null);
});
test('strict path parser validates arguments, flags, commands, complexity and finite numbers',()=>{
  for(const source of ['M 0','L 0 0','M0 0 L1e999 1','M0 0 A5 5 0 2 0 9 9','M0 0 Q5 5 8','M0 0 R5 5','M0 0 <img>','m0 0 l2 2','M0 0 '+Array(12).fill('L1 1').join(' ')])assert.equal(Figures.path(source),null,source);
  assert.equal(Figures.path('M -10 120 L 200 -30 Z').d,'M 0 100 L 100 0 Z');
  assert.ok(Figures.path('M0 0 10 10 H20 V30 C1 2 3 4 5 6 Q1 2 3 4 A4 5 0 1 0 20 30 Z'));
});
test('shape primitives and educational presets all produce drawable geometry',()=>{
  const examples=[{t:'ellipse',rx:2,ry:1},{t:'poly',sides:5},{t:'diamond'},{t:'star'},{t:'cloud'},{t:'cylinder'},{t:'angle',deg:[0,60]},{t:'brace'},{t:'bars',labels:['A','B'],values:[1,3],hl:1},{t:'pie',labels:['A','B'],values:[2,3]},{t:'numberline',min:-2,max:3,step:1,marks:[{value:1,label:'one'}],range:[0,2]},{t:'timeline',events:[{date:'1789',label:'Revolution'},{date:'1799',label:'Coup'}]},{t:'table',rows:[['A','B'],['1','2']],header:true,hl:[1,0]},{t:'grid',rows:2,cols:3,values:[[1,2,3],[4,5,6]],hl:[[1,2]]}];
  for(const e of examples){const r=Figures.compile(e);assert.ok(r,e.t);assert.equal(r.dropped,0,e.t);assert.ok(r.parts.every(p=>p.d||p.s==='text'),e.t);assert.ok(r.bounds.every(Number.isFinite),e.t)}
  assert.equal(Figures.compile({t:'grid',rows:2,cols:3,values:[[1,2,3],[4,5,6]]}).parts.length,12);
});
test('function parser has mathematical precedence and only explicit arithmetic/functions',()=>{
  assert.equal(Figures.parseFn('-x^2+2')(3),-7);assert.equal(Figures.parseFn('2^3^2')(0),512);assert.equal(Figures.parseFn('2^-2')(0),.25);
  assert.equal(Figures.parseFn('sqrt(abs(x))+log(exp(2))')(-9),5);assert.equal(Figures.parseFn('sin(x)+cos(x)')(0),1);
  for(const source of ['Math.sin(x)','process.exit()','x;alert(1)','x[0]','constructor(x)','2x','x+','sin x','1e999','('.repeat(25)+'x'+')'.repeat(25),'x'.repeat(300)])assert.equal(Figures.parseFn(source),null,source);
  assert.ok(Number.isNaN(Figures.parseFn('1/x')(0)));assert.ok(Number.isNaN(Figures.parseFn('sqrt(x)')(-1)));
});
test('graph supports real domains, data interpolation, multiple series and gaps',()=>{
  const g=Figures.graph({fn:'x^2-2',xrange:[-3,3],yrange:[-3,8]});assert.deepEqual(g.point(.5),[0,-2]);assert.equal(g.series.length,1);assert.equal(g.ticks.x.length,6);
  assert.equal(g.point(-.1),null);assert.equal(g.point(1.1),null);
  const d=Figures.graph({points:[[0,0],[2,4],[4,0]]});assert.deepEqual(d.point(.25),[1,2]);assert.deepEqual(d.xrange,[0,4]);
  const multiple=Figures.graph({curves:[{fn:'sin(x)',color:'blue'},{points:[[-3,-1],[3,1]],color:'red'}],xrange:[-3,3]});assert.equal(multiple.series.length,2);assert.equal(multiple.series[1].color,'red');
  const pole=Figures.graph({fn:'1/x',xrange:[-1,1],yrange:[-10,10]});assert.equal(pole.point(.5),null);assert.ok(pole.series[0].points.includes(null));
  assert.equal(Figures.graph({fn:'alert(x)'}),null);assert.equal(Figures.graph({points:[[0,Infinity]]}),null);
});

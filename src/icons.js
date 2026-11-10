/* ---------- constants and helpers ---------- */
const W=960,H=560,CELL=80,NS='http://www.w3.org/2000/svg';
const COLORS={ink:'#1d2733',blue:'#2457d6',red:'#d6403a',green:'#1f9254',orange:'#e0791a',purple:'#7b44c9'};
const SIZES={s:26,m:34,l:46,xl:64};
const $=id=>document.getElementById(id);
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const f1=n=>Math.round(n*10)/10;
const PT=p=>f1(p[0])+' '+f1(p[1]);
let uid=0;
function svgEl(tag,attrs){const e=document.createElementNS(NS,tag);if(attrs)for(const k in attrs)e.setAttribute(k,attrs[k]);return e}
function hashStr(s){let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}return h>>>0}
function rng(seed){let a=seed>>>0;return()=>{a=(a+0x6D2B79F5)>>>0;let t=a;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296}}

/* ---------- icon geometry (100x100 box, strokes only) ---------- */
const rotc=(cmds,deg,cx=50,cy=50)=>{const a=deg*Math.PI/180,co=Math.cos(a),si=Math.sin(a);
  return cmds.map(c=>{const o=[c[0]];for(let i=1;i<c.length;i+=2){const x=c[i]-cx,y=c[i+1]-cy;o.push(f1(cx+x*co-y*si),f1(cy+x*si+y*co))}return o.join(' ')}).join(' ')};
const circ=(cx,cy,r)=>`M${cx-r} ${cy} A${r} ${r} 0 1 0 ${cx+r} ${cy} A${r} ${r} 0 1 0 ${cx-r} ${cy}`;
const pol=(cx,cy,r,a)=>[cx+r*Math.cos(a),cy+r*Math.sin(a)];
function gearD(teeth=8,ro=44,ri=34){const st=2*Math.PI/teeth;let d='';
  for(let t=0;t<teeth;t++){const a=t*st;const ps=[pol(50,50,ri,a-.3*st),pol(50,50,ro,a-.17*st),pol(50,50,ro,a+.17*st),pol(50,50,ri,a+.3*st)];
    ps.forEach((p,i)=>{d+=(t===0&&i===0?'M':'L')+PT(p)+' '})}
  return d+'Z'}
function starD(){let d='';for(let i=0;i<10;i++){const p=pol(50,52,i%2?20:46,-Math.PI/2+i*Math.PI/5);d+=(i?'L':'M')+PT(p)+' '}return d+'Z'}
function ellD(cx,cy,rx,ry,deg){const a=deg*Math.PI/180;let d='';for(let i=0;i<=40;i++){const t=i/40*2*Math.PI,x=rx*Math.cos(t),y=ry*Math.sin(t);
  d+=(i?'L':'M')+PT([cx+x*Math.cos(a)-y*Math.sin(a),cy+x*Math.sin(a)+y*Math.cos(a)])+' '}return d+'Z'}
function ringHalf(a0,a1){const o0=pol(50,50,38,a0),o1=pol(50,50,38,a1),i1=pol(50,50,24,a1),i0=pol(50,50,24,a0);
  return `M${PT(o0)} A38 38 0 0 1 ${PT(o1)} L${PT(i1)} A24 24 0 0 0 ${PT(i0)} Z`}
function raysD(){let d='';for(let i=0;i<8;i++){const a=i*Math.PI/4;d+='M'+PT(pol(50,50,29,a))+' L'+PT(pol(50,50,44,a))+' '}return d}
const ICONS={
  battery:()=>[{d:'M10 30 H78 V70 H10 Z'},{d:'M78 42 H92 V58 H78'},{d:'M62 50 H74 M68 44 V56',c:'red'},{d:'M22 50 H34',c:'blue'}],
  bulb:()=>[{d:'M50 10 C26 10 18 32 28 48 C33 56 38 59 38 68 H62 C62 59 67 56 72 48 C82 32 74 10 50 10 Z',fill:1},{d:'M40 76 H60 M43 84 H57 M47 92 H53'},{d:'M42 68 V54 L50 46 L58 54 V68'}],
  'bar-magnet':()=>[{d:'M4 34 H96 V66 H4 Z'},{d:'M50 34 V66'},{d:'M20 56 V44 L34 56 V44',c:'red'},{d:'M82 44 H70 V50 H82 V56 H70',c:'blue'}],
  magnet:()=>[{d:'M18 92 V46 A32 32 0 0 1 82 46 V92 H62 V46 A12 12 0 0 0 38 46 V92 Z'},{d:'M18 76 H38',c:'red'},{d:'M62 76 H82',c:'blue'}],
  gear:()=>[{d:gearD()},{d:circ(50,50,12)}],
  fan:()=>[0,1,2].map(k=>({d:rotc([['M',50,50],['C',64,36,64,10,48,10],['C',36,10,36,34,50,50]],k*120),fill:1})).concat([{d:circ(50,50,6)}]),
  loop:()=>[{d:'M30 20 H70 Q76 20 76 26 V74 Q76 80 70 80 H30 Q24 80 24 74 V26 Q24 20 30 20 Z'},{d:circ(50,50,3)}],
  commutator:()=>[{d:ringHalf(.25,Math.PI-.25),c:'orange',fill:1},{d:ringHalf(Math.PI+.25,2*Math.PI-.25),c:'blue',fill:1},{d:circ(50,50,6)}],
  coil:()=>[{d:'M6 50 C6 20 26 20 26 50 C26 80 46 80 46 50 C46 20 66 20 66 50 C66 80 86 80 86 50 C86 30 94 30 94 50'}],
  resistor:()=>[{d:'M4 50 H20 L28 28 L44 72 L60 28 L76 72 L84 50 H96'}],
  sun:()=>[{d:circ(50,50,18),fill:1},{d:raysD()}],
  moon:()=>[{d:'M62 12 A40 40 0 1 0 90 66 A32 32 0 0 1 62 12 Z',fill:1}],
  cloud:()=>[{d:'M26 72 C8 72 6 48 26 46 C26 24 58 18 66 40 C86 36 96 62 78 72 Z',fill:1}],
  drop:()=>[{d:'M50 8 C50 8 20 45 20 62 A30 30 0 0 0 80 62 C80 45 50 8 50 8 Z',fill:1}],
  atom:()=>[{d:ellD(50,50,44,16,0)},{d:ellD(50,50,44,16,60)},{d:ellD(50,50,44,16,120)},{d:circ(50,50,6),fill:1}],
  lens:()=>[{d:'M50 8 C88 28 88 72 50 92 C12 72 12 28 50 8 Z',fill:1},{d:'M4 50 H96'}],
  person:()=>[{d:circ(50,20,11)},{d:'M50 31 V62 M50 40 L30 54 M50 40 L70 54 M50 62 L36 92 M50 62 L64 92'}],
  heart:()=>[{d:'M50 85 C10 55 10 20 32 20 C42 20 48 26 50 32 C52 26 58 20 68 20 C90 20 90 55 50 85 Z',fill:1}],
  check:()=>[{d:'M16 54 L40 78 L84 24'}],
  cross:()=>[{d:'M20 20 L80 80 M80 20 L20 80'}],
  question:()=>[{d:'M32 34 C32 8 72 8 72 34 C72 52 50 52 50 68 M50 84 V88'}],
  bolt:()=>[{d:'M58 6 L22 56 H46 L38 94 L80 40 H54 Z',fill:1}],
  star:()=>[{d:starD(),fill:1}],
  cycle:()=>[{d:'M80 30 A36 36 0 1 0 86 56'},{d:'M80 30 L84 12 M80 30 L62 28'}],
  thermometer:()=>[{d:'M42 14 A8 8 0 0 1 58 14 V58 A18 18 0 1 1 42 58 Z'},{d:'M50 28 V70',c:'red'},{d:circ(50,72,7),c:'red',fill:1}],
  earth:()=>[{d:circ(50,50,40),fill:1},{d:'M10 50 H90 M50 10 C30 30 30 70 50 90 M50 10 C70 30 70 70 50 90 M16 30 C40 38 60 38 84 30 M16 70 C40 62 60 62 84 70'}],
  leaf:()=>[{d:'M20 80 C10 40 40 10 85 15 C90 60 60 90 20 80 Z',fill:1},{d:'M20 80 C40 60 55 45 75 28'}],
  house:()=>[{d:'M10 50 L50 14 L90 50 M20 44 V88 H80 V44 M42 88 V62 H58 V88'}],
  book:()=>[{d:'M10 20 H46 Q50 20 50 24 V84 Q46 80 10 80 Z M90 20 H54 Q50 20 50 24 V84 Q54 80 90 80 Z'}],
  tree:()=>[{d:'M50 94 V56'},{d:'M50 8 C20 12 14 44 36 54 C20 62 30 82 50 76 C70 82 80 62 64 54 C86 44 80 12 50 8 Z',fill:1,c:'green'}],
  flower:()=>[0,1,2,3,4].map(k=>{const a=k*72-90,c=pol(50,50,24,a*Math.PI/180);return{d:ellD(c[0],c[1],16,9,a),fill:1}}).concat([{d:circ(50,50,9),c:'orange',fill:1}]),
  fire:()=>[{d:'M50 6 C54 28 80 38 80 64 A30 30 0 0 1 20 64 C20 50 28 44 34 34 C38 46 44 48 46 44 C52 32 44 20 50 6 Z',fill:1,c:'orange'}],
  snowflake:()=>[{d:'M50 6 V94 M12 28 L88 72 M12 72 L88 28'},{d:'M40 14 L50 24 L60 14 M40 86 L50 76 L60 86'}],
  key:()=>[{d:circ(28,50,18)},{d:'M46 50 H94 M80 50 V66 M90 50 V62'}],
  lock:()=>[{d:'M22 46 H78 V92 H22 Z'},{d:'M33 46 V32 A17 17 0 0 1 67 32 V46'},{d:circ(50,68,5),fill:1}],
  clock:()=>[{d:circ(50,50,42)},{d:'M50 24 V50 L70 62'}],
  rain:()=>[{d:'M26 62 C8 62 6 38 26 36 C26 14 58 8 66 30 C86 26 96 52 78 62 Z',fill:1},{d:'M30 74 L24 92 M50 74 L44 92 M70 74 L64 92',c:'blue'}],
  mountain:()=>[{d:'M4 88 L36 28 L54 58 L66 40 L96 88 Z',fill:1},{d:'M27 44 L36 28 L45 44'}],
  wave:()=>[{d:'M2 40 C14 20 26 20 38 40 S62 60 74 40 S92 22 98 34'},{d:'M2 68 C14 48 26 48 38 68 S62 88 74 68 S92 50 98 62',c:'blue'}],
  magnifier:()=>[{d:circ(42,42,30)},{d:'M64 64 L94 94'}],
  computer:()=>[{d:'M8 16 H92 V66 H8 Z'},{d:'M50 66 V82 M30 90 H70 M50 82 L30 90 M50 82 L70 90'}],
  phone:()=>[{d:'M30 6 H70 Q76 6 76 12 V88 Q76 94 70 94 H30 Q24 94 24 88 V12 Q24 6 30 6 Z'},{d:'M42 84 H58'}],
  car:()=>[{d:'M6 66 V52 L20 48 L32 30 H64 L78 48 L94 52 V66 Z'},{d:circ(28,68,9),fill:1},{d:circ(74,68,9),fill:1}],
  plane:()=>[{d:'M50 6 C57 6 58 14 58 24 L94 52 V60 L58 48 V72 L70 84 V92 L50 86 L30 92 V84 L42 72 V48 L6 60 V52 L42 24 C42 14 43 6 50 6 Z',fill:1}],
  rocket:()=>[{d:'M50 6 C72 24 72 56 62 74 H38 C28 56 28 24 50 6 Z',fill:1},{d:circ(50,38,8)},{d:'M38 64 L24 84 L40 80 M62 64 L76 84 L60 80'},{d:'M44 82 L50 98 L56 82',c:'orange'}],
  flask:()=>[{d:'M40 8 H60 M44 8 V38 L14 84 Q10 94 22 94 H78 Q90 94 86 84 L56 38 V8'},{d:'M26 70 H74 L82 84 Q84 90 76 90 H24 Q16 90 18 84 Z',c:'blue',fill:1}],
  dna:()=>[{d:'M30 6 C94 30 6 70 70 94'},{d:'M70 6 C6 30 94 70 30 94',c:'red'},{d:'M44 22 H60 M36 50 H64 M40 78 H56'}],
  brain:()=>[{d:'M50 20 C40 6 18 12 22 32 C6 36 8 58 24 60 C20 76 36 88 50 80 C64 88 80 76 76 60 C92 58 94 36 78 32 C82 12 60 6 50 20 Z',fill:1},{d:'M50 20 V80 M30 40 C38 40 42 46 50 46 M70 40 C62 40 58 46 50 46'}],
  eye:()=>[{d:'M4 50 C26 18 74 18 96 50 C74 82 26 82 4 50 Z'},{d:circ(50,50,15),fill:1},{d:circ(50,50,5),c:'ink',fill:1}],
  fish:()=>[{d:'M8 50 C28 22 62 22 78 50 C62 78 28 78 8 50 Z',fill:1},{d:'M78 50 L96 32 V68 Z'},{d:circ(30,46,3),fill:1}],
  bird:()=>[{d:'M4 42 C22 18 42 30 50 52 C58 30 78 18 96 42'}],
  pencil:()=>[{d:'M14 86 L22 62 L72 12 L88 28 L38 78 Z M62 22 L78 38 M22 62 L38 78'}],
  coin:()=>[{d:circ(50,50,40),fill:1},{d:'M60 34 C48 26 34 36 44 46 C54 54 62 58 56 68 C50 76 38 72 36 66 M50 20 V30 M50 70 V82'}],
  cup:()=>[{d:'M16 32 H68 V62 Q68 86 42 86 Q16 86 16 62 Z'},{d:'M68 40 H80 Q92 40 92 52 Q92 62 68 62'},{d:'M30 8 Q24 16 30 22 M46 8 Q40 16 46 22',c:'blue'}],
  speaker:()=>[{d:'M8 38 H28 L52 18 V82 L28 62 H8 Z',fill:1},{d:'M64 36 Q76 50 64 64 M74 24 Q94 50 74 76'}],
  shield:()=>[{d:'M50 6 L88 20 V50 C88 74 68 88 50 96 C32 88 12 74 12 50 V20 Z',fill:1},{d:'M34 50 L46 62 L68 36'}],
  network:()=>[{d:'M50 28 L24 72 M50 28 L76 72 M32 78 H68'},{d:circ(50,22,10),fill:1},{d:circ(20,78,10),fill:1},{d:circ(80,78,10),fill:1}],
  chip:()=>[{d:'M26 26 H74 V74 H26 Z M40 40 H60 V60 H40 Z'},{d:'M38 26 V10 M50 26 V10 M62 26 V10 M38 74 V90 M50 74 V90 M62 74 V90 M26 38 H10 M26 50 H10 M26 62 H10 M74 38 H90 M74 50 H90 M74 62 H90'}],
  document:()=>[{d:'M22 6 H60 L80 26 V94 H22 Z M60 6 V26 H80'},{d:'M34 46 H68 M34 58 H68 M34 70 H54'}],
  database:()=>[{d:'M18 24 A32 12 0 1 0 82 24 A32 12 0 1 0 18 24 M18 24 V76 A32 12 0 0 0 82 76 V24 M18 50 A32 12 0 0 0 82 50'}],
  flag:()=>[{d:'M20 94 V8'},{d:'M20 12 H82 L66 30 L82 48 H20',fill:1}],
  arrowup:()=>[{d:'M50 92 V12 M22 40 L50 10 L78 40'}],
  cell:()=>[{d:circ(50,50,42),fill:1},{d:circ(40,44,13)},{d:circ(66,64,5)},{d:circ(62,30,4)},{d:circ(30,70,5)}],
  plant:()=>[{d:'M50 94 V46'},{d:'M50 62 C30 62 20 48 20 32 C38 32 50 42 50 62 Z',fill:1,c:'green'},{d:'M50 50 C50 30 62 18 80 18 C80 36 68 50 50 50 Z',fill:1,c:'green'},{d:'M30 94 H70'}],
  virus:()=>{const ks=[0,1,2,3,4,5,6,7].map(k=>k*Math.PI/4);
    return[{d:circ(50,50,26),fill:1},{d:ks.map(a=>{const p=pol(50,50,26,a),q=pol(50,50,39,a);return'M'+f1(p[0])+' '+f1(p[1])+' L'+f1(q[0])+' '+f1(q[1])}).join(' ')},
      ...ks.map(a=>{const p=pol(50,50,43,a);return{d:circ(f1(p[0]),f1(p[1]),4),c:'red'}}),{d:circ(44,46,5)},{d:circ(58,56,4)}]},
  bacteria:()=>[{d:'M28 34 H66 A16 16 0 0 1 66 66 H28 A16 16 0 0 1 28 34 Z',fill:1},{d:'M82 50 Q88 40 94 50 Q98 58 99 52',c:'green'},{d:'M12 46 Q6 36 2 44',c:'green'},{d:circ(36,48,4)},{d:circ(52,54,4)},{d:circ(64,44,3)}],
  ear:()=>[{d:'M60 90 C42 94 34 78 40 66 C46 56 30 52 30 38 C30 18 48 8 62 12 C80 18 82 40 72 52 C64 60 66 70 60 78'},{d:'M50 36 C54 26 68 30 66 40 C64 48 54 46 56 58'}],
  drum:()=>[{d:'M14 34 A36 12 0 1 0 86 34 A36 12 0 1 0 14 34',fill:1},{d:'M14 34 V72 A36 12 0 0 0 86 72 V34'},{d:'M24 44 L38 82 M50 46 V84 M76 44 L62 82',c:'red'},{d:'M66 4 L50 26 M92 12 L62 30',c:'orange'}],
  bell:()=>[{d:'M50 6 V14'},{d:'M50 14 C28 14 28 42 26 62 L16 74 H84 L74 62 C72 42 72 14 50 14 Z',fill:1},{d:circ(50,82,6),c:'orange'}],
  planet:()=>[{d:circ(50,50,24),fill:1},{d:'M8 58 C4 46 92 30 92 42 C96 54 12 70 8 58 Z',c:'orange'},{d:'M36 42 Q50 36 62 44'}],
  microscope:()=>[{d:'M34 12 L50 6 L62 44 L46 50 Z',fill:1},{d:'M50 50 V60 M38 64 H74'},{d:'M60 28 C86 36 86 74 62 82 V90'},{d:'M22 92 H84',c:'ink'}],
  rainbow:()=>[['red',40],['orange',33],['green',26],['blue',19],['purple',12]].map(([c,r])=>({d:`M${50-r} 78 A${r} ${r} 0 0 1 ${50+r} 78`,c})),
  prism:()=>[{d:'M50 18 L82 76 H18 Z',fill:1,c:'blue'},{d:'M2 54 L36 47',c:'ink'},{d:'M63 44 L98 28',c:'red'},{d:'M64 50 L98 44',c:'orange'},{d:'M64 56 L98 60',c:'green'},{d:'M63 62 L98 78',c:'purple'}],
  mascot:()=>MASCOT('happy')
};
/* Prof. Dot, the friendly presenter for young learners (like the host of a kids' science show). Moods change the face only. */
function MASCOT(mood){const face={happy:'M38 54 Q50 66 62 54',wow:circ(50,58,6),think:'M40 58 Q46 54 52 58 T62 56'}[mood]||'M38 54 Q50 66 62 54';
  return[{d:'M28 98 Q30 74 50 72 Q70 74 72 98',c:'purple',fill:1},{d:circ(50,42,27),fill:1,c:'orange'},
    {d:circ(39,40,9)+' '+circ(61,40,9)+' M48 40 H52',c:'blue'},{d:circ(39,41,2.5)+' '+circ(61,41,2.5),c:'ink'},
    {d:mood==='wow'?'M31 26 Q38 20 45 26 M55 26 Q62 20 69 26':'M32 28 Q38 25 45 28 M55 28 Q62 25 68 28',c:'ink'},{d:face,c:'red'},
    {d:'M38 16 Q44 4 50 14 Q56 4 62 16',c:'ink'},...(mood==='think'?[{d:'M70 76 Q76 66 66 60',c:'purple'}]:[])]}
const ICON_ANCHORS={
  cell:{nucleus:[40,44],membrane:[92,50]},battery:{positive:[68,50],negative:[28,50]},
  bulb:{filament:[50,54],base:[50,84]},atom:{nucleus:[50,50]},gear:{axle:[50,50]},
  plant:{stem:[50,76],leftLeaf:[33,48],rightLeaf:[65,34],roots:[50,94]},leaf:{vein:[50,50]}
};
const ICON_NAMES=Object.keys(ICONS).map(name=>name+(ICON_ANCHORS[name]?'('+Object.keys(ICON_ANCHORS[name]).join(',')+')':'')).join(', ');

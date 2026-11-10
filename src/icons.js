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

/* ---------- more figures: science, engineering, body, society (each in the same 100x100 stroke style, with named parts) ---------- */
Object.assign(ICONS,{
  volcano:()=>[{d:'M6 92 L38 34 H62 L94 92 Z',fill:1},{d:'M38 34 Q50 44 62 34'},{d:'M50 48 V84',c:'red'},{d:'M43 30 Q36 14 50 6 Q64 14 57 30',c:'red',fill:1},{d:'M28 20 L22 12 M72 20 L78 12 M20 36 L12 32',c:'orange'}],
  telescope:()=>[{d:'M8 56 L66 24 L76 42 L18 74 Z',fill:1},{d:'M66 24 L74 18 L84 36 L76 42'},{d:'M38 66 L28 94 M38 66 L50 94 M38 66 V94'},{d:'M22 52 L32 70',c:'blue'}],
  beaker:()=>[{d:'M30 10 H70 M34 10 V40 L12 84 Q10 92 18 92 H82 Q90 92 88 84 L66 40 V10'},{d:'M22 68 H78 L86 84 Q88 92 80 92 H20 Q12 92 14 84 Z',c:'blue',fill:1},{d:circ(44,80,3)+' '+circ(58,76,4),c:'blue'}],
  testtube:()=>[{d:'M36 8 H64 M40 8 V78 A10 10 0 0 0 60 78 V8'},{d:'M40 54 H60 V78 A10 10 0 0 1 40 78 Z',c:'green',fill:1},{d:circ(48,66,2)+' '+circ(54,60,2),c:'green'}],
  satellite:()=>[{d:'M40 40 H60 V60 H40 Z',fill:1},{d:'M6 42 H34 V58 H6 Z M66 42 H94 V58 H66 Z',c:'blue',fill:1},{d:'M34 50 H40 M60 50 H66 M20 42 V58 M80 42 V58'},{d:'M50 40 V28 M43 24 Q50 14 57 24',c:'red'}],
  turbine:()=>[{d:'M46 94 L50 44 L54 94 Z',fill:1},...[0,1,2].map(k=>({d:rotc([['M',50,40],['L',46,6],['L',54,6],['L',50,40]],k*120,50,40),fill:1,c:'blue'})),{d:circ(50,40,4)},{d:'M36 94 H64'}],
  solarpanel:()=>[{d:'M20 20 H92 L80 64 H8 Z',fill:1,c:'blue'},{d:'M44 20 L32 64 M68 20 L56 64 M14 42 H86'},{d:'M44 64 V90 M30 90 H58'},{d:circ(12,10,5),c:'orange'}],
  lever:()=>[{d:'M6 60 L94 36 L96 44 L8 68 Z',fill:1},{d:'M50 54 L36 90 H64 Z',c:'blue',fill:1},{d:'M8 40 H26 V60 H8 Z',c:'orange',fill:1},{d:'M92 6 V30 M86 22 L92 30 L98 22',c:'red'}],
  pulley:()=>[{d:'M50 4 V16'},{d:circ(50,34,18)+' '+circ(50,34,4),fill:1},{d:'M32 34 V90 M68 34 V60'},{d:'M26 82 L32 90 L38 82',c:'red'},{d:'M56 60 H80 V86 H56 Z',c:'orange',fill:1}],
  spring:()=>[{d:'M30 6 H70'},{d:'M50 6 V16 L72 24 L28 36 L72 48 L28 60 L72 72 L50 80 V88'},{d:'M34 88 H66 V96 H34 Z',c:'orange',fill:1}],
  scale:()=>[{d:'M50 18 V86 M30 90 H70'},{d:circ(50,14,4)},{d:'M12 30 H88'},{d:'M12 30 L2 56 M12 30 L26 56 M88 30 L74 56 M88 30 L98 56'},{d:'M2 56 Q14 68 26 56 Z M74 56 Q86 68 98 56 Z',fill:1,c:'orange'}],
  syringe:()=>[{d:'M24 36 H78 V56 H24 Z',fill:1},{d:'M24 46 H10 M10 34 V58'},{d:'M78 46 H96'},{d:'M38 36 V43 M50 36 V43 M62 36 V43'},{d:'M30 42 H50 V50 H30 Z',c:'blue',fill:1}],
  lungs:()=>[{d:'M50 8 V40 M50 40 L36 52 M50 40 L64 52'},{d:'M36 26 C20 28 8 54 10 80 C12 92 30 92 36 80 Z',c:'red',fill:1},{d:'M64 26 C80 28 92 54 90 80 C88 92 70 92 64 80 Z',c:'red',fill:1}],
  neuron:()=>[{d:circ(30,50,12),c:'purple',fill:1},{d:circ(30,50,4)},{d:'M20 42 L8 30 M18 54 L6 62 M30 38 L26 22 M24 60 L22 76'},{d:'M42 50 H88 M88 50 L96 40 M88 50 L96 60'},{d:'M50 44 H60 V56 H50 Z M66 44 H76 V56 H66 Z',fill:1}],
  bone:()=>[{d:'M30 40 H70 C70 28 86 22 92 32 C96 40 90 46 84 46 C90 48 96 56 92 64 C86 76 70 72 70 60 H30 C30 72 14 76 8 64 C4 56 10 48 16 46 C10 46 4 40 8 32 C14 22 30 28 30 40 Z',fill:1}],
  molecule:()=>[{d:'M41 47 L28 68 M59 47 L72 68'},{d:circ(50,34,16),c:'red',fill:1},{d:circ(22,76,10),c:'blue',fill:1},{d:circ(78,76,10),c:'blue',fill:1}],
  bank:()=>[{d:'M8 36 L50 10 L92 36 Z',fill:1},{d:'M10 42 H90 M20 46 V78 M38 46 V78 M62 46 V78 M80 46 V78'},{d:'M10 84 H90 M4 92 H96'}],
  gavel:()=>[{d:rotc([['M',24,16],['L',76,16],['L',76,36],['L',24,36],['Z']],40),fill:1,c:'orange'},{d:rotc([['M',44,36],['L',56,36],['L',56,90],['L',44,90],['Z']],40)},{d:'M60 88 H96 V96 H60 Z',fill:1}],
  ballot:()=>[{d:'M16 50 H84 V92 H16 Z',fill:1},{d:'M32 58 H68'},{d:'M30 10 H70 V50 M30 10 V50'},{d:'M38 30 L46 38 L62 20',c:'green'}],
  factory:()=>[{d:'M8 92 V50 L32 36 V50 L56 36 V50 L80 36 V92 Z',fill:1},{d:'M60 40 V18 H76 V40'},{d:circ(68,10,4)+' '+circ(78,4,3)},{d:'M16 66 H28 V78 H16 Z M40 66 H52 V78 H40 Z M64 66 H76 V78 H64 Z',c:'blue'}],
  bridge:()=>[{d:'M26 20 V56 M74 20 V56 M2 56 H98'},{d:'M2 50 Q14 22 26 20 Q50 70 74 20 Q86 22 98 50',c:'red'},{d:'M38 39 V56 M50 45 V56 M62 39 V56'},{d:'M26 56 V92 M74 56 V92'},{d:'M0 92 Q12 86 24 92 T48 92 T72 92 T96 92',c:'blue'}],
  dam:()=>[{d:'M44 14 H62 L74 88 H38 Z',fill:1},{d:'M6 30 H40 M10 44 H40 M6 58 H40 M10 72 H40',c:'blue'},{d:'M74 88 H96 M70 70 Q82 78 92 88',c:'blue'}],
  compass:()=>[{d:circ(50,50,42),fill:1},{d:'M50 8 V14 M50 86 V92 M8 50 H14 M86 50 H92'},{d:'M50 18 L58 50 H42 Z',c:'red',fill:1},{d:'M50 82 L58 50 H42 Z',c:'blue',fill:1}],
  hourglass:()=>[{d:'M24 8 H76 M24 92 H76'},{d:'M30 8 C30 34 48 42 50 50 C48 58 30 66 30 92 M70 8 C70 34 52 42 50 50 C52 58 70 66 70 92'},{d:'M36 14 H64 C62 26 54 32 50 36 C46 32 38 26 36 14 Z M38 92 Q50 74 62 92 Z',c:'orange',fill:1},{d:'M50 40 V76',c:'orange'}],
  envelope:()=>[{d:'M8 24 H92 V78 H8 Z',fill:1},{d:'M8 24 L50 56 L92 24'},{d:'M8 78 L36 50 M92 78 L64 50'}],
  megaphone:()=>[{d:'M12 38 H34 L82 14 V86 L34 62 H12 Z',fill:1},{d:'M26 62 L32 88 H42 L38 66'},{d:'M90 36 Q96 50 90 64',c:'red'}],
  trophy:()=>[{d:'M28 12 H72 V40 C72 58 62 66 50 66 C38 66 28 58 28 40 Z',fill:1,c:'orange'},{d:'M28 20 H14 C12 38 20 46 30 48 M72 20 H86 C88 38 80 46 70 48'},{d:'M50 66 V80 M34 80 H66 V92 H34 Z'}],
  calendar:()=>[{d:'M12 20 H88 V90 H12 Z',fill:1},{d:'M12 38 H88 M30 10 V28 M70 10 V28'},{d:'M12 56 H88 M12 72 H88 M38 38 V90 M62 38 V90'},{d:'M38 56 H62 V72 H38 Z',c:'orange',fill:1}],
  anchor:()=>[{d:circ(50,16,8)},{d:'M34 32 H66 M50 24 V90'},{d:'M16 62 C20 84 36 90 50 90 C64 90 80 84 84 62'},{d:'M10 70 L16 60 L24 68 M90 70 L84 60 L76 68'}],
  tornado:()=>[{d:'M10 14 H86 M22 28 H82 M30 42 H72 M38 56 H64 M42 70 H58 M46 84 H54'},{d:circ(90,66,3)+' '+circ(14,60,3)+' '+circ(80,90,2)}],
  pendulum:()=>[{d:'M30 8 H70'},{d:'M50 8 L26 68'},{d:circ(26,76,8),c:'orange',fill:1},{d:'M30 88 Q50 98 70 88',c:'blue'}],
  ramp:()=>[{d:'M8 88 L92 88 L92 28 Z',fill:1},{d:'M40 65.4 L53 56.1 L46 46.3 L33 55.6 Z',c:'orange',fill:1},{d:'M28 88 A20 20 0 0 0 24 80',c:'red'}]
});
Object.assign(ICON_ANCHORS,{
  volcano:{crater:[50,34],vent:[50,62],lava:[50,16]},telescope:{lens:[10,64],eyepiece:[80,30],tripod:[38,84]},beaker:{liquid:[50,80],rim:[50,10]},testtube:{liquid:[50,68],mouth:[50,8]},
  satellite:{panel:[20,50],body:[50,50],dish:[50,22]},turbine:{blades:[50,16],tower:[50,70],hub:[50,40]},solarpanel:{panel:[50,42],stand:[44,80],sun:[12,10]},
  lever:{fulcrum:[50,76],beam:[50,52],load:[17,50],effort:[92,18]},pulley:{wheel:[50,34],rope:[32,64],weight:[68,74]},spring:{coil:[50,50],mass:[50,92]},
  scale:{left:[14,60],right:[86,60],beam:[50,30]},syringe:{needle:[94,46],plunger:[10,46],barrel:[52,46]},lungs:{trachea:[50,22],left:[24,62],right:[76,62]},
  neuron:{soma:[30,50],dendrite:[10,32],axon:[56,50],terminal:[94,50]},bone:{shaft:[50,50],end:[90,48]},molecule:{oxygen:[50,34],hydrogen1:[22,76],hydrogen2:[78,76]},
  bank:{pediment:[50,26],columns:[50,62],steps:[50,88]},gavel:{head:[70,26],handle:[30,70],block:[78,92]},ballot:{slot:[50,58],paper:[50,28],box:[50,76]},
  factory:{chimney:[68,28],roof:[44,42],windows:[46,72]},bridge:{tower:[26,38],cable:[50,45],deck:[50,56],pier:[26,76]},dam:{wall:[54,50],reservoir:[22,50],outflow:[86,86]},
  compass:{north:[50,34],south:[50,66],dial:[50,50]},hourglass:{top:[50,22],bottom:[50,84],neck:[50,50]},envelope:{flap:[50,40],body:[50,66]},
  megaphone:{mouth:[82,50],handle:[34,78],sound:[93,50]},trophy:{cup:[50,38],handle:[16,34],base:[50,86]},calendar:{header:[50,29],cell:[50,64]},
  anchor:{ring:[50,16],shank:[50,56],fluke:[16,66]},tornado:{funnel:[50,50],top:[50,14]},pendulum:{bob:[26,76],string:[38,38],pivot:[50,8]},ramp:{slope:[50,58],block:[43,56],angle:[24,84]}
});
/* The prompt lists the original icons always, and the newer ones only for topics where they belong (prompt length costs latency). Every icon
 * still draws whenever its name is used: ICONS is complete, and an unknown name goes to the icon picker (src/smart.js). */
const ICON_GROUPS={
  earth:{re:/volcan|earthquake|tectonic|plate|weather|tornado|storm|planet|space|orbit|satellite|gravity|astronom|galaxy|telescope|climate|geolog/i,names:['volcano','tornado','telescope','satellite','compass','hourglass']},
  lab:{re:/chem|reaction|molecul|acid|experiment|laborator|element|solution|bond|water|dissol|matter/i,names:['beaker','testtube','molecule','syringe','scale']},
  machines:{re:/force|motion|energy|lever|pulley|spring|pendulum|incline|ramp|machine|physics|wind|turbine|dam\b|bridge|engineer|electric|solar|renewable|friction|oscillat/i,names:['lever','pulley','spring','pendulum','ramp','scale','turbine','solarpanel','dam','bridge','factory']},
  body:{re:/heart|lung|breath|brain|neuron|nerve|bone|skeleton|vaccin|immun|medic|body|health|blood|disease|anatom|syringe/i,names:['lungs','neuron','bone','syringe','molecule']},
  society:{re:/\blaw|government|bill|vote|election|democra|bank|econom|money|trade|histor|revolution|war\b|business|market|supply|demand|court|justice|union|invest|inflation|interest|empire/i,names:['bank','gavel','ballot','scale','megaphone','trophy','calendar','envelope','anchor','hourglass','factory']}};
const ICON_EXTRA=new Set(Object.values(ICON_GROUPS).flatMap(g=>g.names));
const iconLabel=n=>n+(ICON_ANCHORS[n]?'('+Object.keys(ICON_ANCHORS[n]).join(',')+')':'');
const ICON_NAMES=Object.keys(ICONS).filter(n=>!ICON_EXTRA.has(n)).map(iconLabel).join(', ');
function iconExtras(q){const out=new Set();for(const g of Object.values(ICON_GROUPS))if(g.re.test(String(q||'')))g.names.forEach(n=>out.add(n));return[...out].map(iconLabel).join(', ')}

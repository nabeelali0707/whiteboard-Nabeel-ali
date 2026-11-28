/* ---------- shared state ---------- */
const S={scenes:[],title:'',lang:'en',idx:-1,playing:false,paused:false,muted:false,speed:1,token:0,boardIdx:-2,
  streaming:false,genBusy:false,fBusy:false,fCtl:null,genCtl:null,ins:null,sp:null,voice:null,voices:[],tier:'default',curated:false,
  llm:'demo',tts:'browser',ttsVoice:'',ttsList:[],audio:null,ttsWarned:false,ids:new Map(),hl:-1,els:[],drawScene:-1,reduce:false,focus:null,plan:null,renderStats:{dropped:0,layoutFailures:0,erased:0}};
let board=$('board'),layer=$('layer'),defs=$('defs'),pen=$('pen'),penBody=$('penBody');
function bindBoard(refs){
  if(!refs)return;
  board=refs.board||$('board');
  layer=refs.layer||$('layer');
  defs=refs.defs||$('defs');
  pen=refs.pen||$('pen');
  penBody=refs.penBody||$('penBody');
}
const frame=()=>new Promise(r=>requestAnimationFrame(r));
const sleepRaw=ms=>new Promise(r=>setTimeout(r,ms));
let fontsOk=false;
async function fontsReady(){if(fontsOk)return;try{await Promise.race([document.fonts.load('700 34px Caveat'),sleepRaw(1500)])}catch(e){}fontsOk=true}

/* ---------- time: tween honours pause, speed and cancellation ---------- */
function tween(ms,fn,tok){return new Promise(res=>{let el=0,last=null;
  function step(t){if(tok!==S.token){res(false);return}
    if(last==null)last=t;const dt=t-last;last=t;if(!S.paused)el+=dt*S.speed;
    const p=ms<=0?1:Math.min(1,el/ms);fn(p);if(p>=1)res(true);else requestAnimationFrame(step)}
  requestAnimationFrame(step)})}
async function until(cond,tok){while(tok===S.token&&!cond())await frame()}

/* ---------- pen ---------- */
function penShow(){if(pen)pen.setAttribute('visibility','visible')}
function penHide(){if(pen)pen.setAttribute('visibility','hidden')}
function penMove(pt,color){if(!pen)return;pen.setAttribute('transform',`translate(${f1(pt[0])} ${f1(pt[1])})`);if(penBody&&color&&penBody.getAttribute('fill')!==color)penBody.setAttribute('fill',color)}

/* ---------- wobbly geometry ---------- */
function wob(p,q,r,amp=1.8){const dx=q[0]-p[0],dy=q[1]-p[1],len=Math.hypot(dx,dy)||1,nx=-dy/len,ny=dx/len;
  const k=Math.min(amp,len/30)*(r()*2-1);return`Q${PT([(p[0]+q[0])/2+nx*k*2,(p[1]+q[1])/2+ny*k*2])} ${PT(q)}`}
function smooth(pts){let d='M'+PT(pts[0]);for(let i=0;i<pts.length-1;i++){
  const p0=pts[Math.max(0,i-1)],p1=pts[i],p2=pts[i+1],p3=pts[Math.min(pts.length-1,i+2)];
  d+=` C${PT([p1[0]+(p2[0]-p0[0])/6,p1[1]+(p2[1]-p0[1])/6])} ${PT([p2[0]-(p3[0]-p1[0])/6,p2[1]-(p3[1]-p1[1])/6])} ${PT(p2)}`}return d}
const px=(a,def)=>(Array.isArray(a)&&a.length>=2&&isFinite(a[0])&&isFinite(a[1]))?[clamp(+a[0],.2,11.8)*CELL,clamp(+a[1],.2,6.8)*CELL]:def;
const colorOf=n=>COLORS[n]||COLORS.ink;
/* References are resolved from the rendered board, never from model geometry. */
function renderIssue(kind,el,reason){if(S.dry)return;S.renderStats[kind]=(S.renderStats[kind]||0)+1;console.warn('[layout] '+kind,el&&el.id||el&&el.t||'',reason)}
function refInfo(ref){
  if(typeof ref!=='string')return null;
  const direct=S.ids.get(ref);if(direct)return{E:direct};
  const m=/^(.+)@((?:0|1)(?:\.\d+)?|\.\d+)$/.exec(ref);
  if(m){const E=S.ids.get(m[1]),u=+m[2];return E&&E.graph&&u>=0&&u<=1?{E,u}:null}
  const dot=ref.lastIndexOf('.');if(dot<1)return null;
  const E=S.ids.get(ref.slice(0,dot)),part=ref.slice(dot+1);return E&&E.anchors&&Object.hasOwn(E.anchors,part)?{E,part}:null;
}
function elPoint(E,p){const k=E.scale||1;return[E.center[0]+(p[0]-E.center[0])*k+(E.dx||0),E.center[1]+(p[1]-E.center[1])*k+(E.dy||0)]}
function refPt(ref,fallback=null){
  if(Array.isArray(ref))return px(ref,fallback);
  const a=refInfo(ref);if(!a)return fallback;const p=a.part?a.E.anchors[a.part]:a.u!=null?a.E.graph.point(a.u):a.E.center;
  return p&&p.every(Number.isFinite)?elPoint(a.E,p):fallback;
}
function refBounds(ref){const a=refInfo(ref);if(!a)return null;
  if(a.part){const r=a.E.partBounds&&a.E.partBounds[a.part];if(r){const p=elPoint(a.E,r.slice(0,2)),q=elPoint(a.E,r.slice(2));return[p[0],p[1],q[0],q[1]]}const p=refPt(ref);return p&&[p[0]-12,p[1]-12,p[0]+12,p[1]+12]}
  return a.E.bbox||null;
}
function refEdge(ref,toward,side){const a=refInfo(ref),p=refPt(ref),b=refBounds(ref);if(!p||!a||!b||a.part||a.u!=null)return p;
  const cx=(b[0]+b[2])/2,cy=(b[1]+b[3])/2,rx=(b[2]-b[0])/2,ry=(b[3]-b[1])/2;
  if(!(rx&&ry))return p;
  let dx=toward[0]-cx,dy=toward[1]-cy;
  if(['left','right','top','bottom'].includes(side)){dx=side==='left'?-1:side==='right'?1:0;dy=side==='top'?-1:side==='bottom'?1:0}
  const len=Math.hypot(dx,dy)||1,k=a.E.src&&['circle','ellipse'].includes(a.E.src.t)?1/Math.sqrt(dx*dx/(rx*rx)+dy*dy/(ry*ry)):Math.min(rx/(Math.abs(dx)||1e-9),ry/(Math.abs(dy)||1e-9));
  return[cx+dx*k+dx/len*12,cy+dy*k+dy/len*12];
}
function connected(E){return S.els.filter(x=>x!==E&&x.endpointRefs&&Object.values(x.endpointRefs).some(ref=>{const a=refInfo(ref);return a&&a.E===E}))}
async function refreshLinks(E,tok){if(S.dry)return;const links=connected(E).map(x=>({x,src:x.src,scene:x.scene})),scene=S.drawScene;
  for(const l of links){wipe(l.x);S.drawScene=l.scene;await drawEl(l.src,tok,true)}S.drawScene=scene;
}
/* ---------- board map: what is where. Model coordinates are only a first guess and models routinely stack things,
 * so everything is checked against the board at draw time. Same draw order gives the same layout, so rebuilds match.
 * ponytail: rectangles only (circle corners count as solid), linear scan, fine for the ~30 items a board holds. */
let rings=[];   // hand-drawn highlight rings currently on the board
let items=[];   // {E,kind:'shape'|'text'|'line',box,orig,graph,pts}
const hit=(a,b,p=0)=>a[0]<b[2]+p&&a[2]>b[0]-p&&a[1]<b[3]+p&&a[3]>b[1]-p;
const within=(a,b)=>a[0]>=b[0]&&a[1]>=b[1]&&a[2]<=b[2]&&a[3]<=b[3];
const inRect=(p,s,g=0)=>p[0]>s[0]-g&&p[0]<s[2]+g&&p[1]>s[1]-g&&p[1]<s[3]+g;
const shift=(r,dx,dy)=>[r[0]+dx,r[1]+dy,r[2]+dx,r[3]+dy];
const rectOf=n=>{const b=n.getBBox();return[b.x,b.y,b.x+b.width,b.y+b.height]};
const textRect=n=>{const r=rectOf(n),h=(r[3]-r[1])*.12;return[r[0],r[1]+h,r[2],r[3]-h]};   // the font box is taller than the ink
const BOARD=[6,6,W-6,H-6];
const quadPts=(a,m,b)=>Array.from({length:41},(_,i)=>{const u=i/40,v=1-u;return[v*v*a[0]+2*v*u*m[0]+u*u*b[0],v*v*a[1]+2*v*u*m[1]+u*u*b[1]]});
function ctrl(a,b,cv){const L=Math.hypot(b[0]-a[0],b[1]-a[1])||1;return[(a[0]+b[0])/2-(b[1]-a[1])/L*cv*L*.5,(a[1]+b[1])/2+(b[0]-a[0])/L*cv*L*.5]}
function wipe(E,keepLinks=false){if(!keepLinks)for(const link of connected(E))wipe(link);if(!S.dry)E.o.remove();items=items.filter(i=>i.E!==E);   // a dry run (src/verify.js) only forgets it, the picture stays
  S.els=S.els.filter(x=>x!==E);for(const[k,v]of S.ids)if(v===E)S.ids.delete(k)}
// a shape got moved? arrows aimed at where it was must follow it
function follow(p){const m=items.find(i=>i.orig&&(i.E.dx||i.E.dy)&&inRect(p,i.orig,14));return m?[p[0]+m.E.dx,p[1]+m.E.dy]:p}
function trimEnd(p,q,skip){const L=Math.hypot(q[0]-p[0],q[1]-p[1])||1,at=k=>[p[0]+(q[0]-p[0])*k/L,p[1]+(q[1]-p[1])*k/L];
  const inside=pt=>items.some(i=>(i.kind==='shape'&&!i.graph||i.kind==='text')&&!skip.includes(i)&&inRect(pt,i.box));let k=0;   // an arrow ends at the edge of a shape or a text, never inside it
  while(k<L*.9&&inside(at(k)))k+=4;return k?at(Math.min(k+8,L*.9)):p}
// smallest bend that misses everything except what the arrow connects; graphs are excluded because arrows annotate them
function routeCurve(a,b,cv,owners){const clear=c=>{const pts=quadPts(a,ctrl(a,b,c),b);
    return pts.every(p=>inRect(p,BOARD))&&!items.some(i=>i.kind!=='line'&&!i.graph&&!owners.includes(i.E)&&pts.some(p=>inRect(p,i.box,5)))};
  for(const c of[cv,.4,-.4,.8,-.8,1.2,-1.2,1.8,-1.8,2.4,-2.4,3.2,-3.2])if(clear(c))return c;return null}
// no bend clears it (a shape right beside the start): go around with right angles, entering the target from the side
function elbow(a,b,owners,target){const vert=Math.abs(b[1]-a[1])>=Math.abs(b[0]-a[0]),A=vert?0:1,B=1-A;
  const solid=items.filter(i=>i.kind!=='line'&&!i.graph&&!owners.includes(i.E)),line=quadPts(a,[(a[0]+b[0])/2,(a[1]+b[1])/2],b),block=solid.filter(i=>line.some(p=>inRect(p,i.box,5)));
  if(!block.length)return null;
  let shapesOnly=false;
  const clearOf=w=>{const pts=[];for(let k=0;k<3;k++)pts.push(...quadPts(w[k],[(w[k][0]+w[k+1][0])/2,(w[k][1]+w[k+1][1])/2],w[k+1]));
    return pts.every(p=>inRect(p,BOARD))&&!solid.some(i=>(i.kind==='shape'||!shapesOnly)&&pts.some(p=>inRect(p,i.box,5)))};
  // crossing a label beats crossing a box, so a second pass only avoids shapes
  for(const only of[false,true]){shapesOnly=only;for(const s of[Math.min(...block.map(i=>i.box[A]))-16,Math.max(...block.map(i=>i.box[A+2]))+16]){
    let end=b;if(target&&(s<target[A]||s>target[A+2])){end=[0,0];end[A]=s<target[A]?target[A]-6:target[A+2]+6;end[B]=(target[B]+target[B+2])/2}
    const p1=[0,0],p2=[0,0];p1[A]=s;p1[B]=a[B];p2[A]=s;p2[B]=end[B];const w=[a,p1,p2,end];if(clearOf(w))return w}}
  return null}
function labelFree(r,own,skip){return within(r,BOARD)&&!own.some(p=>inRect(p,r))&&!items.some(i=>!skip.includes(i)&&(i.kind==='line'?i.pts.some(p=>inRect(p,r)):hit(r,i.box)))}
// what stops E sitting here: text never on text or lines; shapes may only overlap by fully containing or sitting inside
// only open shapes hold things: a pill inside a table's or chart's box sits on its cells
const CONTAINERS=new Set(['box','circle','ellipse','group']);   // same list as isContainer in layout.js
function blockers(E,dx,dy){const out=[],U=shift(E.u,dx,dy),T=E.t.map(r=>shift(r,dx,dy));
  for(const i of items){let bad=T.some(r=>i.kind==='line'?(!E.shape&&i.pts.some(p=>inRect(p,r))):i.kind==='text'&&hit(r,i.box,2));
    if(!bad&&i.kind==='shape')bad=hit(U,i.box,3)&&(E.ds||i.ds||(!(within(U,i.box)&&CONTAINERS.has(i.E.src&&i.E.src.t))&&!(E.shape&&within(i.box,U))));   // nesting is fine for boxes, never for a data structure (its box is not a container)
    // a label that merely sits inside a box is fine, but tags (annotations of the drawing) and their leader lines never end up under a new shape
    const isTag=i.E.src&&i.E.src.t==='tag'&&i.E!==E;
    if(!bad&&i.kind==='text'&&E.shape)bad=hit(U,i.box,2)&&(!within(i.box,U)||isTag);
    if(!bad&&i.kind==='line'&&E.shape&&isTag)bad=i.pts.some(p=>inRect(p,U));
    // a shape must not swallow the head of an arrow already drawn (8 px inside, as the checker); arrows passing through, like field lines, are fine
    if(!bad&&i.kind==='line'&&E.shape&&!E.graph&&i.E.src&&i.E.src.t==='arrow'&&i.pts.length){const In=[U[0]+8,U[1]+8,U[2]-8,U[3]-8];bad=inRect(i.pts[i.pts.length-1],In)&&!inRect(i.pts[0],In)}
    if(bad)out.push(i)}return out}
function settle(E,el){E.shape=el.t!=='text';E.ds=DS_KINDS.has(el.t)||el.t==='mascot'||el.t==='bubble';E.u=rectOf(E.g);E.t=E.parts.filter(p=>p.k==='t').map(p=>textRect(p.node));
  const u=E.u,bx=Math.max(BOARD[0]-u[0],0)+Math.min(BOARD[2]-u[2],0),by=Math.max(BOARD[1]-u[1],0)+Math.min(BOARD[3]-u[3],0);
  // a new headline replaces the old one, it does not dodge it
  if(el.t==='text'&&(el.size==='xl'||el.size==='l'||el.underline)&&(u[1]+u[3])/2<=1.7*CELL)for(const i of blockers(E,bx,by))if(i.kind==='text')wipe(i.E);
  let dx=bx,dy=by,found=false;
  for(let r=0;r<=640&&!found;r+=16)for(let k=0;k<(r?24:1)&&!found;k++){const a=k*Math.PI/12,x=bx+r*Math.cos(a),y=by+r*Math.sin(a);
    if(within(shift(u,x,y),BOARD)&&!blockers(E,x,y).length){dx=x;dy=y;found=true}}
  if(!found){const c=E.center,old=E.u,oldT=E.t;
    // no free spot at full size: shrink step by step and look again, instead of stacking on top of something
    for(const k of[.9,.8,.7,.6]){if(found)break;
      const scaled=rr=>[c[0]+(rr[0]-c[0])*k,c[1]+(rr[1]-c[1])*k,c[0]+(rr[2]-c[0])*k,c[1]+(rr[3]-c[1])*k];E.u=scaled(old);E.t=oldT.map(scaled);
      const sx=Math.max(BOARD[0]-E.u[0],0)+Math.min(BOARD[2]-E.u[2],0),sy=Math.max(BOARD[1]-E.u[1],0)+Math.min(BOARD[3]-E.u[3],0);
      for(let r=0;r<=640&&!found;r+=16)for(let j=0;j<(r?24:1)&&!found;j++){const a=j*Math.PI/12,x=sx+r*Math.cos(a),y=sy+r*Math.sin(a);if(within(shift(E.u,x,y),BOARD)&&!blockers(E,x,y).length){dx=x;dy=y;found=true}}
      if(found){const g=svgEl('g',{transform:`translate(${c[0]} ${c[1]}) scale(${k}) translate(${-c[0]} ${-c[1]})`});while(E.g.firstChild)g.appendChild(E.g.firstChild);E.g.appendChild(g);E.scale=k;u.splice(0,4,...E.u)}}
    if(!found){E.u=old;E.t=oldT}
  }
  // no room left anywhere: wipe what is in the way, like a teacher making space
  // (a mascot or bubble is decoration: it never wipes the lesson, it is left out instead)
  if(!found){renderIssue('layoutFailures',el,'no free placement');if(el.t==='mascot'||el.t==='bubble'){E.drop=true;renderIssue('dropped',el,'crowded decoration');return}new Set(blockers(E,bx,by).map(i=>i.E)).forEach(x=>{renderIssue('erased',x.src,'collision fallback');wipe(x)})}
  E.dx=dx;E.dy=dy;if(dx||dy)E.o.setAttribute('transform','translate('+f1(dx)+' '+f1(dy)+')');
  if(E.shape)unhideLabels(shift(u,dx,dy),E);
  if((el.t==='box'||el.t==='circle')&&E.t.length){const U=shift(u,dx,dy),L=shift(E.t[0],dx,dy),inner=items.filter(i=>i.kind!=='line'&&i.E!==E&&within(i.box,U)&&hit(i.box,L,2));   // drawn AROUND something: its own label must not land on it
    const d=inner.length&&bandShift(L,U,unionR(inner.map(i=>i.box)));const node=d&&(E.parts.find(p=>p.k==='t')||{}).node;
    if(node){node.style.transform='translate(0px,'+f1(d)+'px)';E.t[0]=shift(E.t[0],0,d)}}
  for(const r of E.t)items.push({E,kind:'text',box:shift(r,dx,dy)});
  if(E.shape)items.push({E,kind:'shape',box:shift(u,dx,dy),orig:u,graph:el.t==='graph',ds:E.ds})}
/* Something drawn INSIDE a labelled box or circle (a globe in the "ocean" circle) would sit on the container's label.
 * The label moves to the larger free band above or below the new thing, still inside the container. */
// how far to move label L so it sits in the larger free band of container C above or below the inner thing U; null if neither band fits it
function bandShift(L,C,U){const h=L[3]-L[1],below=C[3]-U[3],above=U[1]-C[1];if(Math.max(below,above)<h+8)return null;   // ponytail: no room either side, the label stays (the checker will report it)
  return(below>=above?(U[3]+C[3]-h*.6)/2:(C[1]+h*.6+U[1])/2)-(L[1]+L[3])/2}
function unhideLabels(U,E){for(let k=0;k<items.length;k++){const i=items[k];if(i.kind!=='text'||i.E===E||!i.E.src||(i.E.src.t!=='box'&&i.E.src.t!=='circle')||!hit(U,i.box,2))continue;
    const C=items.find(j=>j.E===i.E&&j.kind==='shape');if(!C)continue;
    const dy=bandShift(i.box,C.box,U);if(dy===null)continue;
    const node=(i.E.parts.find(p=>p.k==='t')||{}).node;if(!node)continue;
    if(!S.dry||i.E.o.style.visibility==='hidden'){node.style.transform='translate(0px,'+f1(dy)+'px)'}   // a dry run never touches what is already showing
    items[k]={...i,box:shift(i.box,0,dy)}}}

/* ---------- part builders (a part is one stroke or one text run that gets revealed) ---------- */
function newEl(el){const o=svgEl('g'),g=svgEl('g');o.appendChild(g);if(S.dry)o.style.visibility='hidden';layer.appendChild(o);return{o,g,dx:0,dy:0,parts:[],fills:[],anim:el.anim||null,animNode:g,center:[480,280],id:el.id!=null?String(el.id):null,anchors:{},partBounds:{},partNodes:{},flows:[]}}
function addPath(E,d,color,o={}){const sc=o.scale||1,tx=o.tx||0,ty=o.ty||0,parent=o.parent||E.g;
  const node=svgEl('path',{d,fill:'none',stroke:color,'stroke-width':(o.w||4.5)/sc,'stroke-linecap':'round','stroke-linejoin':'round'});
  parent.appendChild(node);const len=node.getTotalLength()||1;
  node.style.strokeDasharray=len+' '+(len+10);node.style.strokeDashoffset=len;
  const part={k:'p',node,len,w:len,color,
    set(f){if(f>=1){node.style.strokeDasharray='none';node.style.strokeDashoffset=0}else{node.style.strokeDasharray=len+' '+(len+10);node.style.strokeDashoffset=len*(1-f)}},
    at(f){const p=node.getPointAtLength(len*f);return[tx+sc*p.x,ty+sc*p.y]}};
  E.parts.push(part);
  if(o.fill){const fn=svgEl('path',{d,fill:color,stroke:'none','fill-opacity':0});parent.insertBefore(fn,node);E.fills.push(fn)}
  return part}
function addDashed(E,d,color,flow){const id='m'+(++uid);
  const mask=svgEl('mask',{id,maskUnits:'userSpaceOnUse',x:0,y:0,width:W,height:H});
  const mp=svgEl('path',{d,fill:'none',stroke:'#fff','stroke-width':22});mask.appendChild(mp);defs.appendChild(mask);
  const node=svgEl('path',{d,fill:'none',stroke:color,'stroke-width':4.5,'stroke-dasharray':'12 12',mask:`url(#${id})`});E.g.appendChild(node);
  const len=node.getTotalLength()||1;mp.style.strokeDasharray=len+' '+(len+10);mp.style.strokeDashoffset=len;
  const part={k:'m',node,len,w:len,color,
    set(f){if(f>=1){node.removeAttribute('mask');mp.style.strokeDashoffset=0}else mp.style.strokeDashoffset=len*(1-f)},
    at(f){const p=node.getPointAtLength(len*f);return[p.x,p.y]}};
  E.parts.push(part);if(flow)E.flows.push(node);return part}
/* Scripts. Caveat covers Latin only, so every script gets its own font stack. Complex scripts (Arabic, Urdu, Hindi) are never split per
 * letter (that breaks joining), and right-to-left text is anchored and revealed from the right. */
const RTL_RE=/[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/;
function scriptOf(s){if(/[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/.test(s))return/^ur/.test(S.lang||'')?'urdu':'arabic';
  if(/[\u0590-\u05FF\uFB1D-\uFB4F]/.test(s))return'hebrew';if(/[\u0900-\u097F]/.test(s))return'deva';if(/[\u3040-\u30FF\u3400-\u9FFF\uAC00-\uD7AF]/.test(s))return'cjk';return'latin'}
const FONT_STACKS={mono:'"Cascadia Mono",Consolas,"SF Mono","DejaVu Sans Mono","Liberation Mono",monospace',latin:'var(--font-hand)',arabic:'"Noto Naskh Arabic","Segoe UI",Tahoma,serif',urdu:'"Noto Nastaliq Urdu","Noto Naskh Arabic","Segoe UI",serif',
  hebrew:'"Segoe UI","Arial Hebrew",Arial,sans-serif',deva:'Kalam,"Nirmala UI",Mangal,var(--font-hand)',cjk:'"Noto Sans CJK SC","Microsoft YaHei","PingFang SC","Hiragino Sans","Yu Gothic",sans-serif'};
const FONT_LOAD={arabic:'Noto Naskh Arabic',urdu:'Noto Nastaliq Urdu',deva:'Kalam'};   // web fonts loaded on demand, the rest are system fonts
async function fontsFor(el){const need=new Map();
  for(const s of[el.text,el.label,el.xlabel,el.ylabel,el.name,el.say])if(typeof s==='string'){const f=FONT_LOAD[scriptOf(s)];if(f&&!need.has(f))need.set(f,s)}
  if(need.size)await Promise.race([Promise.all([...need].map(([f,t])=>document.fonts.load('700 34px "'+f+'"',t).catch(()=>0))),sleepRaw(2500)])}
function addText(E,str,xc,y,size,color,o={}){
  const sc=o.mono?'mono':scriptOf(str),rtl=sc!=='mono'&&RTL_RE.test(str),node=svgEl('text',{'font-size':size,fill:color,'text-anchor':'start'});
  node.style.fontFamily=FONT_STACKS[sc];node.style.fontWeight=sc==='mono'?'600':'700';if(sc==='mono')node.style.whiteSpace='pre';   // code keeps its indentation
  const jr=rng(hashStr(str+size)),ch=Array.from(str);let pj=0;   // per-letter tilt and baseline wobble, seeded so rebuilds look identical
  if(sc==='latin'){node.setAttribute('rotate',ch.map(()=>f1((jr()-.5)*6)).join(' '));
    node.setAttribute('dy',ch.map(()=>{const j=(jr()-.5)*size*.07,d=j-pj;pj=j;return f1(d)}).join(' '))}
  if(rtl){node.setAttribute('direction','rtl');node.style.unicodeBidi='plaintext'}
  node.textContent=str;(o.parent||E.g).appendChild(node);
  let w=node.getComputedTextLength?node.getComputedTextLength():0;if(!w||!isFinite(w))w=measureFallback(str,size,FONT_STACKS[sc]);
  let x0=o.align==='left'?xc:o.align==='right'?xc-w:xc-w/2;if(!o.free)x0=clamp(x0,8,W-8-w);
  node.setAttribute('x',f1(rtl?x0+w:x0));node.setAttribute('y',f1(y));   // rtl: the start of the text is its right edge
  const cid='c'+(++uid),cp=svgEl('clipPath',{id:cid}),r=svgEl('rect',{x:f1(rtl?x0+w+6:x0-6),y:f1(y-size*1.1),width:0,height:f1(size*1.6)});
  cp.appendChild(r);defs.appendChild(cp);node.setAttribute('clip-path',`url(#${cid})`);
  const cx=x0+w/2,cy=y-size*.3;if(o.rot)node.setAttribute('transform',`rotate(${o.rot} ${f1(cx)} ${f1(cy)})`);
  const part={k:'t',node,len:w*.9,w:w*.9,color,x0,wd:w,size,
    set(f){const ww=(w+12)*f;if(rtl)r.setAttribute('x',f1(x0+w+6-Math.max(0,ww)));r.setAttribute('width',f<=0?0:f1(ww));if(f>=1)node.removeAttribute('clip-path');else node.setAttribute('clip-path',`url(#${cid})`)},
    at(f){let p=[x0+w*(rtl?1-f:f),y-size*.18];if(o.rot){const a=o.rot*Math.PI/180,dx=p[0]-cx,dy=p[1]-cy;p=[cx+dx*Math.cos(a)-dy*Math.sin(a),cy+dx*Math.sin(a)+dy*Math.cos(a)]}return p}};
  E.parts.push(part);return part}
function label(E,str,cx,cy,size,color){if(str)addText(E,String(str).slice(0,40),cx,cy+size*.32,size,color)}
// width a string will take, measured with the real font before anything is drawn
function textW(str,size){const n=svgEl('text',{'font-size':size});n.style.fontFamily=FONT_STACKS[scriptOf(str)];n.style.fontWeight='700';n.textContent=str;layer.appendChild(n);
  const w=n.getComputedTextLength();n.remove();return w&&isFinite(w)?w:measureFallback(str,size,FONT_STACKS[scriptOf(str)])}
// getComputedTextLength is 0 when the board is hidden or not laid out yet; a canvas measures the same font (0.42 em per letter was far too narrow)
let _mc;function measureFallback(str,size,stack){try{_mc=_mc||document.createElement('canvas').getContext('2d');const fam=stack.replace(/var\((--[\w-]+)\)/g,(_,v)=>getComputedStyle(document.documentElement).getPropertyValue(v)||'sans-serif');_mc.font=`700 ${size}px ${fam}`;const m=_mc.measureText(str).width;if(m&&isFinite(m))return m}catch(e){}return str.length*size*.56}
// a label must fit its shape: shrink the text down to 22px, and report the width it still needs (the shape grows to it)
function fitLabel(str,size,maxW){const w=textW(str,size);if(w<=maxW)return{size,w};const s=Math.max(22,Math.floor(size*maxW/w));return{size:s,w:w*s/size}}
/* a long label in a shape reads better on two balanced lines than shrunk to fit one */
function shapeLines(str,size,maxW,room){const words=str.split(' ');if(words.length<2||room<size*2.4||textW(str,size)<=maxW)return[str];
  let best=null;for(let i=1;i<words.length;i++){const lines=[words.slice(0,i).join(' '),words.slice(i).join(' ')],w=Math.max(...lines.map(l=>textW(l,size)));if(!best||w<best.w)best={lines,w}}return best.lines}
const widest=(lines,size)=>lines.reduce((a,b)=>textW(b,size)>textW(a,size)?b:a);
const wrapWords=(s,max=20,n=3)=>{const out=[];let cur='';for(const x of String(s).split(/\s+/).filter(Boolean)){if(cur&&(cur+' '+x).length>max){out.push(cur);cur=x}else cur=cur?cur+' '+x:x}if(cur)out.push(cur);return out.slice(0,n)};
/* comic speech bubble centred at c, its tail pointing at tip (a kids'-show staple: the mascot or a thing "talks") */
function bubbleSize(lines,size=28){return[Math.max(...lines.map(l=>textW(l,size)))+40,lines.length*34+24]}
function addBubble(E,lines,c,tip,color){const[bw,bh]=bubbleSize(lines),x0=c[0]-bw/2,y0=c[1]-bh/2,x1=x0+bw,y1=y0+bh,rd=16,
    tx=clamp(tip[0],x0+rd+14,x1-rd-14),ty=clamp(tip[1],y0+rd+12,y1-rd-12),side=tip[1]>y1?'b':tip[1]<y0?'t':tip[0]<x0?'l':tip[0]>x1?'r':'b',T=PT(tip);
  let d=`M${f1(x0+rd)} ${f1(y0)}`+(side==='t'?` L${f1(tx-12)} ${f1(y0)} L${T} L${f1(tx+12)} ${f1(y0)}`:'')+` L${f1(x1-rd)} ${f1(y0)} Q${f1(x1)} ${f1(y0)} ${f1(x1)} ${f1(y0+rd)}`
    +(side==='r'?` L${f1(x1)} ${f1(ty-12)} L${T} L${f1(x1)} ${f1(ty+12)}`:'')+` L${f1(x1)} ${f1(y1-rd)} Q${f1(x1)} ${f1(y1)} ${f1(x1-rd)} ${f1(y1)}`
    +(side==='b'?` L${f1(tx+12)} ${f1(y1)} L${T} L${f1(tx-12)} ${f1(y1)}`:'')+` L${f1(x0+rd)} ${f1(y1)} Q${f1(x0)} ${f1(y1)} ${f1(x0)} ${f1(y1-rd)}`
    +(side==='l'?` L${f1(x0)} ${f1(ty+12)} L${T} L${f1(x0)} ${f1(ty-12)}`:'')+` L${f1(x0)} ${f1(y0+rd)} Q${f1(x0)} ${f1(y0)} ${f1(x0+rd)} ${f1(y0)} Z`;
  addPath(E,d,color,{fill:1,w:3.5});lines.forEach((l,i)=>label(E,l,c[0],y0+12+34*(i+.5),28,COLORS.ink))}
function arrowHead(b,dir,len=20){const n=Math.hypot(dir[0],dir[1])||1,bx=-dir[0]/n,by=-dir[1]/n,ang=28*Math.PI/180;
  const rot=a=>[b[0]+(bx*Math.cos(a)-by*Math.sin(a))*len,b[1]+(bx*Math.sin(a)+by*Math.cos(a))*len];
  return`M${PT(rot(ang))} L${PT(b)} L${PT(rot(-ang))}`}

/* ---------- data structures and algorithms: array, list, tree, stack, queue, net (a graph), code ----------
 * Each is one element made of ordinary parts, so reveal, pen, layout settle and bounding boxes work like for any other element. */
const DS_KINDS=new Set(['array','list','tree','stack','queue','net','code']);
const rectD=(r,x0,y0,x1,y1,j=1.8)=>{const jj=()=>(r()*2-1)*j,q=[[x0+jj(),y0+jj()],[x1+jj(),y0+jj()],[x1+jj(),y1+jj()],[x0+jj(),y1+jj()]];let d='M'+PT(q[0]);for(let i=1;i<=4;i++)d+=' '+wob(q[i-1],q[i%4],r,1.6);return d};
const ringD=(r,cx,cy,rad)=>{const a0=r()*6.28,pts=[];for(let i=0;i<=10;i++){const a=a0+i*2*Math.PI*1.05/10,k=1+(r()-.5)*.05;pts.push([cx+rad*k*Math.cos(a),cy+rad*k*Math.sin(a)])}return smooth(pts)};
function pointerLabel(E,x,yTop,text,col){addPath(E,`M${PT([x,yTop+26])} L${PT([x,yTop])}`,col,{w:3.5});addPath(E,arrowHead([x,yTop],[0,-1],12),col,{w:3.5});addText(E,text,x,yTop+52,26,col)}
function buildDS(el,E,r,color){const t=el.t,c=refPt(el.at,[480,280]);E.center=c;
  const hl=new Set((Array.isArray(el.hl)?el.hl:[]).map(x=>typeof x==='number'?x:String(x))),HL=COLORS.orange,val=v=>String(v==null?'':v).slice(0,7);
  const ptrs=()=>{const o=el.ptr&&typeof el.ptr==='object'&&!Array.isArray(el.ptr)?el.ptr:{},by={};for(const k of Object.keys(o).slice(0,8)){const i=Math.round(+o[k]);if(i>=0)(by[i]||(by[i]=[])).push(String(k).slice(0,6))}return by};
  if(t==='array'){const items=(Array.isArray(el.items)?el.items:[]).slice(0,12);if(!items.length){E.g.remove();return null}
    const n=items.length,longest=Math.max(1,...items.map(v=>val(v).length)),cw=Math.min(10.4*CELL/n,Math.max(Math.min(1,10.4/n)*CELL,longest*.62*22+16)),ch=Math.min(.95*CELL,Math.max(cw,.7*CELL)),x0=c[0]-n*cw/2,y0=c[1]-ch/2,afs=Math.max(14,Math.min(34,cw*.42,(cw-14)/(longest*.62)));
    E.array={n,cw,ch,x0,y0,range:[0,n-1],probe:null};for(let i=0;i<n;i++){E.anchors[i]=[x0+(i+.5)*cw,c[1]];E.partBounds[i]=[x0+i*cw,y0,x0+(i+1)*cw,y0+ch]}
    items.forEach((v,i)=>{const on=hl.has(i),col=on?HL:color;addPath(E,rectD(r,x0+i*cw+2,y0,x0+(i+1)*cw-2,y0+ch),col,{fill:on?1:0,w:4});addText(E,val(v),x0+(i+.5)*cw,y0+ch/2+afs*.33,afs,col)});
    if(el.indices!==false)items.forEach((_,i)=>addText(E,String(i),x0+(i+.5)*cw,y0+ch+26,24,COLORS.ink));
    const by=ptrs();for(const i in by)if(+i<n)pointerLabel(E,x0+(+i+.5)*cw,y0+ch+(el.indices===false?10:36),by[i].join(','),COLORS.red);
    return E}
  if(t==='list'){const items=(Array.isArray(el.items)?el.items:[]).slice(0,7);if(!items.length){E.g.remove();return null}
    const n=items.length,gap=44,end=el.null===false?0:84,nw=Math.min(92,(860-end-(n-1)*gap)/n),nh=.85*CELL,tot=n*nw+(n-1)*gap+end,x0=c[0]-tot/2,y0=c[1]-nh/2,dbl=!!el.double;
    items.forEach((v,i)=>{const on=hl.has(i),col=on?HL:color,xa=x0+i*(nw+gap);addPath(E,rectD(r,xa,y0,xa+nw,y0+nh),col,{fill:on?1:0,w:4});addText(E,val(v),xa+nw/2,y0+nh/2+11,30,col);
      if(i<n-1||end){const x1=xa+nw,x2=x1+gap+(i===n-1?end-34:0),yy=c[1]-(dbl?8:0);addPath(E,`M${PT([x1,yy])} L${PT([x2,yy])}`,COLORS.ink,{w:3.5});addPath(E,arrowHead([x2,yy],[1,0],13),COLORS.ink,{w:3.5});
        if(dbl&&i<n-1){addPath(E,`M${PT([x2,c[1]+10])} L${PT([x1,c[1]+10])}`,COLORS.ink,{w:3.5});addPath(E,arrowHead([x1,c[1]+10],[-1,0],13),COLORS.ink,{w:3.5})}}});
    if(end)addText(E,'null',x0+tot-26,c[1]+10,26,COLORS.ink);
    const by=ptrs();for(const i in by)if(+i<n){const xa=x0+(+i)*(nw+gap)+nw/2,yTop=y0-70;addText(E,by[i].join(','),xa,yTop,26,COLORS.red);addPath(E,`M${PT([xa,yTop+8])} L${PT([xa,y0-6])}`,COLORS.red,{w:3.5});addPath(E,arrowHead([xa,y0-6],[0,1],12),COLORS.red,{w:3.5})}
    return E}
  if(t==='tree'){const arr=(Array.isArray(el.nodes)?el.nodes:[]).slice(0,15);if(!arr.length||arr[0]==null){E.g.remove();return null}
    const pos={};let k=0;const walk=(i,d)=>{if(i>=arr.length||arr[i]==null)return;walk(2*i+1,d+1);pos[i]={x:k++,d};walk(2*i+2,d+1)};walk(0,0);   // in-order index gives x, depth gives y
    const n=k,maxD=Math.max(...Object.values(pos).map(p=>p.d)),dx=clamp(9.6/n,.7,1.25)*CELL,dy=clamp(4.2/Math.max(maxD,1),.95,1.3)*CELL,rad=Math.min(.4*CELL,dx*.42),x0=c[0]-(n-1)*dx/2,y0=c[1]-maxD*dy/2;
    const at=i=>[x0+pos[i].x*dx,y0+pos[i].d*dy];for(const i in pos){E.anchors[i]=at(i);const [x,y]=at(i);E.partBounds[i]=[x-rad,y-rad,x+rad,y+rad]}
    for(const i in pos)for(const j of[2*i+1,2*i+2])if(pos[j]){const a=at(i),b=at(j),L=Math.hypot(b[0]-a[0],b[1]-a[1])||1,u=[(b[0]-a[0])/L,(b[1]-a[1])/L];
      addPath(E,`M${PT([a[0]+u[0]*rad,a[1]+u[1]*rad])} L${PT([b[0]-u[0]*rad,b[1]-u[1]*rad])}`,COLORS.ink,{w:3.5})}
    for(const i in pos){const p=at(i),on=hl.has(+i),col=on?HL:color;addPath(E,ringD(r,p[0],p[1],rad),col,{fill:on?1:0,w:4});addText(E,val(arr[i]),p[0],p[1]+rad*.36,Math.min(30,rad*1.05),col)}
    return E}
  if(t==='stack'||t==='queue'){const items=(Array.isArray(el.items)?el.items:[]).slice(0,8);if(!items.length){E.g.remove();return null}const n=items.length;
    if(t==='stack'){const cw=1.7*CELL,ch=Math.min(.8*CELL,4.8*CELL/n),y0=c[1]+n*ch/2,x0=c[0]-cw/2;
      items.forEach((v,i)=>{const on=hl.has(i),col=on?HL:color,ya=y0-(i+1)*ch;addPath(E,rectD(r,x0,ya+2,x0+cw,ya+ch-2),col,{fill:on?1:0,w:4});addText(E,val(v),c[0],ya+ch/2+11,32,col)});
      const ty=y0-n*ch+ch/2;addText(E,'top',x0+cw+62,ty+9,28,COLORS.red);addPath(E,`M${PT([x0+cw+30,ty])} L${PT([x0+cw+6,ty])}`,COLORS.red,{w:3.5});addPath(E,arrowHead([x0+cw+6,ty],[-1,0],12),COLORS.red,{w:3.5});
      return E}
    const cw=Math.min(1.2*CELL,9.6*CELL/n),ch=.85*CELL,x0=c[0]-n*cw/2,y0=c[1]-ch/2;
    items.forEach((v,i)=>{const on=hl.has(i),col=on?HL:color;addPath(E,rectD(r,x0+i*cw+2,y0,x0+(i+1)*cw-2,y0+ch),col,{fill:on?1:0,w:4});addText(E,val(v),x0+(i+.5)*cw,y0+ch/2+11,32,col)});
    pointerLabel(E,x0+cw/2,y0+ch+8,'front',COLORS.red);pointerLabel(E,x0+(n-.5)*cw,y0+ch+8,n===1?'front, rear':'rear',COLORS.red);return E}
  if(t==='net'){const nodes=(Array.isArray(el.nodes)?el.nodes:[]).slice(0,10).map(v=>String(v).slice(0,4));if(!nodes.length){E.g.remove();return null}
    const edges=(Array.isArray(el.edges)?el.edges:[]).slice(0,22).filter(x=>Array.isArray(x)&&nodes.includes(String(x[0]))&&nodes.includes(String(x[1])));
    const n=nodes.length,R=clamp(+el.r||2.1,1,2.8)*CELL,nr=.36*CELL,P={};
    nodes.forEach((v,i)=>{const a=-Math.PI/2+i*2*Math.PI/n;P[v]=n===1?c:n===2?[c[0]+(i?1:-1)*R*.8,c[1]]:[c[0]+R*1.45*Math.cos(a),c[1]+R*.92*Math.sin(a)]});
    for(const name of nodes){E.anchors[name]=P[name];const [x,y]=P[name];E.partBounds[name]=[x-nr,y-nr,x+nr,y+nr]}
    for(const x of edges){const a=P[String(x[0])],b=P[String(x[1])],L=Math.hypot(b[0]-a[0],b[1]-a[1])||1,u=[(b[0]-a[0])/L,(b[1]-a[1])/L],s=[a[0]+u[0]*nr,a[1]+u[1]*nr],f=[b[0]-u[0]*(nr+(el.directed?3:0)),b[1]-u[1]*(nr+(el.directed?3:0))];
      addPath(E,`M${PT(s)} L${PT(f)}`,COLORS.ink,{w:3.5});if(el.directed)addPath(E,arrowHead(f,u,15),COLORS.ink,{w:3.5});
      if(x[2]!=null)addText(E,val(x[2]),(a[0]+b[0])/2-u[1]*20,(a[1]+b[1])/2+u[0]*20+9,26,COLORS.purple)}
    nodes.forEach(v=>{const p=P[v],on=hl.has(v),col=on?HL:color;addPath(E,ringD(r,p[0],p[1],nr),col,{fill:on?1:0,w:4});addText(E,v,p[0],p[1]+10,v.length>2?22:28,col)});
    return E}
  if(t==='code'){const lines=(Array.isArray(el.lines)?el.lines:[]).slice(0,9).map(s=>String(s).slice(0,34));if(!lines.length){E.g.remove();return null}
    const size=26,lh=36,w=Math.max(...lines.map(s=>s.length))*size*.6+36,h=lines.length*lh+22,x0=c[0]-w/2,y0=c[1]-h/2,mark=Number.isInteger(+el.mark)&&el.mark!==null?+el.mark:-1;
    addPath(E,rectD(r,x0,y0,x0+w,y0+h,2.4),COLORS.ink,{fill:1,w:3});   // the card
    if(mark>=0&&mark<lines.length)addPath(E,rectD(r,x0+8,y0+11+mark*lh,x0+w-8,y0+11+(mark+1)*lh,1),HL,{fill:1,w:3});
    lines.forEach((s,i)=>addText(E,s,x0+18,y0+11+i*lh+lh*.72,size,COLORS.ink,{align:'left',mono:1,free:1}));
    return E}
  E.g.remove();return null}

/* ---------- element builders ---------- */
const CURVES={line:t=>t,square:t=>t*t,sine:t=>.5+.42*Math.sin(4*Math.PI*t),parabola:t=>(2*t-1)**2,exp:t=>(Math.exp(3*t)-1)/(Math.exp(3)-1),
  decay:t=>Math.exp(-3*t),step:t=>1/(1+Math.exp(-40*(t-.5))),bell:t=>Math.exp(-(((t-.5)/.17)**2)/2),sigmoid:t=>1/(1+Math.exp(-10*(t-.5)))};
const PATH_OK=/^[MmLlHhVvCcSsQqTtAaZz0-9eE.,\s-]+$/;
function buildEl(el){
  const seed=hashStr(JSON.stringify(el)),r=rng(seed),E=newEl(el),color=colorOf(el.color),t=el.t;
  const cell=n=>n*CELL;
  if(DS_KINDS.has(t))return buildDS(el,E,r,color);
  if(typeof Figures!=='undefined'&&Figures.kinds.has(t)){
    const fig=Figures.compile(el);if(!fig||!fig.parts.length){E.o.remove();return null}
    if(fig.dropped)for(let i=0;i<fig.dropped;i++)renderIssue('dropped',el,'invalid figure part');
    const defSz=(t==='flowchart'||t==='sequence')?4.4:(t==='formula'||t==='chemistry'||t==='organic')?3.8:3.2;
    const c=refPt(el.at,[480,280]),b=fig.bounds||[0,0,100,100],bw=Math.max(1,b[2]-b[0]),bh=Math.max(1,b[3]-b[1]),size=clamp(+el.size||defSz,.5,10)*CELL;
    const capW=el.w?clamp(+el.w,.4,11)*CELL/bw:Infinity,capH=el.h?clamp(+el.h,.4,6.5)*CELL/bh:Infinity,
      tsz=fig.parts.filter(q=>q.s==='text').map(q=>q.size||8),minT=tsz.length?Math.min(...tsz):0,
      sc0=Math.min(size/Math.max(bw,bh),capW,capH),
      // text must stay readable: grow the figure until its smallest text is 20px, but never past the board or an explicit w/h
      sb=Array.isArray(el.slotBounds)&&el.slotBounds.length===4?el.slotBounds:null,
      slotW=sb?(sb[2]-sb[0])*CELL/bw:0,slotH=sb?(sb[3]-sb[1])*CELL/bh:0,   // the layout slot is the room the element may really use
      sc=minT&&minT*sc0<20?Math.min(20/minT,Math.max(capW,slotW),Math.max(capH,slotH),(11*CELL)/bw,(6.2*CELL)/bh):sc0,tx=c[0]-(b[0]+b[2])*sc/2,ty=c[1]-(b[1]+b[3])*sc/2;
    E.center=c;E.figure=true;const shape=svgEl('g',{transform:`translate(${f1(tx)} ${f1(ty)}) scale(${sc})`});E.g.appendChild(shape);
    for(const part of fig.parts){const before=E.parts.length;
      if(part.s==='text')addText(E,part.text,part.at[0],part.at[1],part.size||8,colorOf(part.c||el.color),{parent:shape,free:1});
      else addPath(E,part.d,colorOf(part.c||el.color),{parent:shape,scale:sc,tx,ty,fill:part.fill,w:4.2});
      if(part.s==='text'){const p=E.parts[E.parts.length-1],at=p.at;p.at=f=>{const q=at(f);return[tx+q[0]*sc,ty+q[1]*sc]};p.size*=sc}
      if(part.n){E.partNodes[part.n]=E.parts.slice(before).map(p=>p.node);const r=part.bbox;if(r)E.partBounds[part.n]=[tx+r[0]*sc,ty+r[1]*sc,tx+r[2]*sc,ty+r[3]*sc]}
    }
    for(const [name,p] of Object.entries(fig.anchors||{}))E.anchors[name]=[tx+p[0]*sc,ty+p[1]*sc];
    if(el.label&&t!=='pill'&&t!=='equation'&&t!=='formula')label(E,el.label,c[0],ty+b[3]*sc+26,28,color);return E
  }

  if(t==='text'){const c=refPt(el.at,[480,280]);let size=SIZES[el.size]||SIZES.m;const str=String(el.text||'').slice(0,240);if(!str){E.g.remove();return null}
    E.center=c;
    // a long headline shrinks to one line first (down to size m); only then does it wrap
    if(size>SIZES.m&&textW(str,size)>W-28){for(const z of Object.values(SIZES).filter(v=>v<size&&v>=SIZES.m).sort((a,b)=>b-a)){size=z;if(textW(str,z)<=W-28)break}}
    // too wide: shrink to ONE line first (down to size m); only below that, wrap
    let one=size;if(textW(str,size)>W-28){one=0;for(const z of [...new Set([size,...Object.values(SIZES).filter(v=>v<size&&v>=SIZES.m)])].sort((a,b)=>b-a))if(textW(str,z)<=W-28){one=z;break}}
    if(one&&one<size){const p=addText(E,str,c[0],c[1]+one*.32,one,color,{align:el.align==='left'?'left':'center'});
      if(el.underline)addPath(E,`M${PT([p.x0,c[1]+one*.32+12])} ${wob([p.x0,c[1]+one*.32+12],[p.x0+p.wd,c[1]+one*.32+9],r,3)}`,color,{w:4});return E}
    if(!one){let fs=size,lines=[];for(const z of [...new Set(Object.values(SIZES).filter(v=>v<=SIZES.m))].sort((a,b)=>b-a)){fs=z;lines=wrapWords(str,Math.max(4,Math.floor(str.length*(W-28)/textW(str,z))),40);if(lines.every(l=>textW(l,z)<=W-28)&&lines.length*z*1.25<H-24)break}
      if(lines.some(l=>textW(l,fs)>W-28)){renderIssue('dropped',el,'word exceeds board width');E.o.remove();return null}
      lines.forEach((line,i)=>addText(E,line,c[0],c[1]+(i-(lines.length-1)/2)*fs*1.25+fs*.32,fs,color,{align:el.align==='left'?'left':'center'}));return E}
    const p=addText(E,str,c[0],c[1]+size*.32,size,color,{align:el.align==='left'?'left':'center'});
    if(el.underline)addPath(E,`M${PT([p.x0,c[1]+size*.32+12])} ${wob([p.x0,c[1]+size*.32+12],[p.x0+p.wd,c[1]+size*.32+9],r,3)}`,color,{w:4});
    return E}
  if(t==='box'||t==='circle'){const c=refPt(el.at,[480,280]);E.center=c;let d,lbl=el.label!=null&&el.label!==''?String(el.label).slice(0,40):'',ls,lines=[lbl];
    if(t==='box'){let w=clamp(+el.w||2,.4,11)*CELL;const h=clamp(+el.h||1.2,.4,6.5)*CELL;ls=lbl.length<=2?46:w<150?30:34;
      if(lbl){lines=shapeLines(lbl,ls,w-24,h);const f=fitLabel(widest(lines,ls),ls,w-24);ls=f.size;w=Math.min(11*CELL,Math.max(w,f.w+28))}   // the label always fits inside
      const x0=c[0]-w/2,y0=c[1]-h/2,x1=c[0]+w/2,y1=c[1]+h/2;
      if(el.round){const rd=Math.min(18,w*.2,h*.25);
        d=`M${f1(x0+rd)} ${f1(y0)} L${f1(x1-rd)} ${f1(y0)} Q${f1(x1)} ${f1(y0)} ${f1(x1)} ${f1(y0+rd)} L${f1(x1)} ${f1(y1-rd)} Q${f1(x1)} ${f1(y1)} ${f1(x1-rd)} ${f1(y1)} L${f1(x0+rd)} ${f1(y1)} Q${f1(x0)} ${f1(y1)} ${f1(x0)} ${f1(y1-rd)} L${f1(x0)} ${f1(y0+rd)} Q${f1(x0)} ${f1(y0)} ${f1(x0+rd)} ${f1(y0)} Z`;
      }else{const j=()=>(r()*2-1)*2.2,q=[[x0+j(),y0+j()],[x1+j(),y0+j()],[x1+j(),y1+j()],[x0+j(),y1+j()]];d='M'+PT(q[0]);
        for(let i=1;i<=4;i++)d+=' '+wob(q[i-1],q[i%4],r,2.2);d+=' L'+PT([q[0][0]+(q[1][0]-q[0][0])*.05,q[0][1]])}}
    else{let rr=clamp(+el.r||1,.3,3.5)*CELL;ls=lbl.length<=2?46:rr<70?28:34;const a0=r()*6.28,n=10,pts=[];
      if(lbl){lines=shapeLines(lbl,ls,rr*1.7-10,rr*1.6);const f=fitLabel(widest(lines,ls),ls,rr*1.7-10);ls=f.size;rr=Math.min(3.5*CELL,Math.max(rr,(f.w+14)/1.7))}   // a chord near the middle is about 1.7 r wide
      for(let i=0;i<=n;i++){const a=a0+i*(2*Math.PI*1.06/n),k=1+(r()-.5)*.06;pts.push([c[0]+rr*k*Math.cos(a),c[1]+rr*k*Math.sin(a)])}
      d=smooth(pts)}
    addPath(E,d,color,{fill:1});if(lbl)lines.forEach((ln,i)=>label(E,ln,c[0],c[1]+(i-(lines.length-1)/2)*ls*1.15,ls,color));return E}
  if(t==='bubble'){const lines=wrapWords(String(el.text||el.label||'').slice(0,70));if(!lines.length){E.g.remove();return null}
    const c=refPt(el.at,[700,140]),to=refPt(el.to,null),[bw,bh]=bubbleSize(lines);E.center=c;
    let tip=[c[0]-bw*.25,c[1]+bh/2+34];   // no target: the tail points down-left
    if(to){const v=[to[0]-c[0],to[1]-c[1]],L=Math.hypot(v[0],v[1])||1,k=Math.min((bw/2)/(Math.abs(v[0])||1e-6),(bh/2)/(Math.abs(v[1])||1e-6)),edge=k*L;
      tip=L<=edge+8?to:[c[0]+v[0]/L*Math.min(L,edge+38),c[1]+v[1]/L*Math.min(L,edge+38)]}
    addBubble(E,lines,c,tip,color);return E}
  if(t==='mascot'){const c=refPt(el.at,[110,450]),size=clamp(+el.size||2,1.2,3)*CELL,sc=size/100,tx=c[0]-size/2,ty=c[1]-size/2;E.center=c;
    const a=svgEl('g'),shape=svgEl('g',{transform:`translate(${f1(tx)} ${f1(ty)}) scale(${f1(sc*1000)/1000})`});E.g.appendChild(a);a.appendChild(shape);E.animNode=a;
    MASCOT(String(el.mood||'happy')).forEach(s=>addPath(E,s.d,colorOf(s.c),{parent:shape,scale:sc,tx,ty,fill:s.fill,w:4.2}));
    const lines=el.say?wrapWords(String(el.say).slice(0,60),18,2):[];
    if(lines.length){const[bw,bh]=bubbleSize(lines),right=c[0]+size*.45+bw<W-10,bc=[right?c[0]+size*.45+bw/2:c[0]-size*.45-bw/2,Math.max(bh/2+10,c[1]-size*.55-bh/2+20)];
      addBubble(E,lines,bc,[c[0]+(right?1:-1)*size*.28,c[1]-size*.3],color)}
    if(!el.anim)E.anim='bob';return E}
  if(t==='tag'){let T=refPt(el.to,null)||refPt(el.at,[480,280]);const str=String(el.text||el.label||'').slice(0,24);if(!str){E.g.remove();return null}
    // a label with a leader line to one part of a drawing; the text goes in the first free spot near where it was asked for
    const hh=20,want=refPt(el.at,null)||[T[0]+2.2*CELL,T[1]-1.2*CELL];
    let size=28,tw=textW(str,size),P=null,best=null;
    // the leader line must not cut through other text (sampled along T..label, skipping the end sitting on the part)
    const lineClear=(p,w)=>{for(let u=.12;u<=1;u+=.08){const q=[T[0]+(p[0]-T[0])*u,T[1]+(p[1]-T[1])*u];
      if(items.some(i=>i.kind==='text'&&inRect(q,i.box,3)&&!(q[0]>p[0]-w/2-8&&q[0]<p[0]+w/2+8&&q[1]>p[1]-hh-6&&q[1]<p[1]+hh+6)))return false}return true};
    for(const fs of[28,24,20]){size=fs;tw=textW(str,size);
      const box=p=>[p[0]-tw/2-6,p[1]-hh,p[0]+tw/2+6,p[1]+hh];
      // 8 anchors (N..NW) around the target, cheapest first: overlap area with placed boxes + lines crossed + leader crossings + off-board area; explicit coordinates win when free
      const cost=p=>{const b=box(p),ar=(b[2]-b[0])*(b[3]-b[1]);let c=ar-Math.max(0,Math.min(b[2],BOARD[2])-Math.max(b[0],BOARD[0]))*Math.max(0,Math.min(b[3],BOARD[3])-Math.max(b[1],BOARD[1]));
        for(const i of items){if(i.kind==='line')c+=60*i.pts.filter(q=>inRect(q,b)).length;else c+=Math.max(0,Math.min(b[2],i.box[2])-Math.max(b[0],i.box[0]))*Math.max(0,Math.min(b[3],i.box[3])-Math.max(b[1],i.box[1]))}
        for(let u=.12;u<=1;u+=.08){const q=[T[0]+(p[0]-T[0])*u,T[1]+(p[1]-T[1])*u];if(!inRect(q,b)&&items.some(i=>i.kind==='line'&&i.pts.some(m=>Math.hypot(m[0]-q[0],m[1]-q[1])<4)))c+=300}
        return c};
      const ring8=[[0,-1],[1,-1],[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1]].map(d=>[T[0]+d[0]*(tw/2+6+14),T[1]+d[1]*(hh+14)]).sort((m,n)=>cost(m)-cost(n)),cands=el.at&&refPt(el.at,null)?[want]:[];cands.push(...ring8);if(fs===20)best=ring8[0];
      for(const d of[1.2,1.6,2.1,2.8,3.6,4.5])for(let k=0;k<12;k++){const ang=-Math.PI/2+k*Math.PI/6;cands.push([T[0]+Math.cos(ang)*d*CELL,T[1]+Math.sin(ang)*d*CELL*.75])}
      const grid=[];for(let y=36;y<H-30;y+=28)for(let x=tw/2+16;x<W-tw/2-16;x+=40)grid.push([x,y]);
      grid.sort((m,n)=>Math.hypot(m[0]-T[0],m[1]-T[1])-Math.hypot(n[0]-T[0],n[1]-T[1]));cands.push(...grid);
      P=cands.find(p=>labelFree(box(p),[],[])&&lineClear(p,tw)&&!inRect(T,box(p),4));
      if(P)break}
    if(!P){size=20;tw=textW(str,size);P=best||want}
    P=[clamp(P[0],tw/2+14,W-tw/2-14),clamp(P[1],28,H-22)];
    const ri=refInfo(el.to);   // a labelled box/circle: point at its edge, not through its label to the centre
    if(ri&&!ri.part&&ri.u==null&&ri.E.src&&['circle','box'].includes(ri.E.src.t)&&ri.E.src.label){const e=refEdge(el.to,P);if(e&&e.every(Number.isFinite))T=[e[0],e[1]]}
    const v=[T[0]-P[0],T[1]-P[1]],k=Math.min((tw/2+8)/(Math.abs(v[0])||1e-6),(hh+4)/(Math.abs(v[1])||1e-6)),st=[P[0]+v[0]*Math.min(k,1),P[1]+v[1]*Math.min(k,1)];E.center=P;
    addPath(E,`M${PT(T)} l0.1 0`,color,{w:10});   // the dot on the part
    if(Math.hypot(st[0]-T[0],st[1]-T[1])>10){addPath(E,`M${PT(T)} ${wob(T,st,r,1.5)}`,color,{w:3});E.lpts=quadPts(T,[(T[0]+st[0])/2,(T[1]+st[1])/2],st).slice(4)}   // the first points sit on the part itself
    label(E,str,P[0],P[1],size,color);
    for(const p of E.parts)if(p.k==='t')items.push({E,kind:'text',box:textRect(p.node)});if(E.lpts)items.push({E,kind:'line',pts:E.lpts});
    return E}
  if(t==='arrow'||t==='line'){let a=refPt(el.from,typeof el.from==='string'?px(el.fromAt,null):[320,280]),b=refPt(el.to,typeof el.to==='string'?px(el.toAt,null):[640,280]),cv=clamp(+el.curve||0,-1.2,1.2),skip=[],way=null;
    if(!a||!b){renderIssue('dropped',el,'unknown endpoint');E.o.remove();return null}
    const linked=typeof el.from==='string'||typeof el.to==='string';
    if(linked){E.endpointRefs={from:el.from,to:el.to};const a0=a,b0=b;a=typeof el.from==='string'?refEdge(el.from,b0,el.fromSide)||a:a;b=typeof el.to==='string'?refEdge(el.to,a0,el.toSide)||b:b}
    if(t==='arrow'&&!linked){a=follow(a);b=follow(b);const a0=a,b0=b;   // "line" is left alone: diameters and radii start inside shapes on purpose
      skip=items.filter(i=>i.kind==='shape'&&inRect(a0,i.box)&&inRect(b0,i.box));   // both ends inside one box: it is a container
      a=trimEnd(a0,b0,skip);b=trimEnd(b0,a,skip);
      if(Math.hypot(b[0]-a[0],b[1]-a[1])>=8){const owners=items.filter(i=>i.box&&(inRect(a0,i.box,14)||inRect(b0,i.box,14))).map(i=>i.E),c=routeCurve(a,b,cv,owners);
        if(c!==null)cv=c;else{const tg=items.find(i=>i.kind==='shape'&&!i.graph&&inRect(b0,i.box,14));way=elbow(a,b,owners,tg&&tg.box);if(way){cv=0;b=way[3]}}}}
    if(linked){const owners=[refInfo(el.from),refInfo(el.to)].filter(Boolean).map(x=>x.E),routed=routeCurve(a,b,cv,owners);if(routed!==null)cv=routed}
    const len=Math.hypot(b[0]-a[0],b[1]-a[1])||1;
    if(len<8){E.g.remove();return null}
    let nx=-(b[1]-a[1])/len,ny=(b[0]-a[0])/len;const m=[(a[0]+b[0])/2+nx*cv*len*.5,(a[1]+b[1])/2+ny*cv*len*.5];
    const roundedElbowD=wpts=>{let s='M'+PT(wpts[0]);for(let k=1;k<wpts.length-1;k++){const p0=wpts[k-1],p1=wpts[k],p2=wpts[k+1],v1=[p1[0]-p0[0],p1[1]-p0[1]],v2=[p2[0]-p1[0],p2[1]-p1[1]],l1=Math.hypot(...v1)||1,l2=Math.hypot(...v2)||1,rd=Math.min(18,l1*.35,l2*.35);s+=` L${PT([p1[0]-v1[0]/l1*rd,p1[1]-v1[1]/l1*rd])} Q${PT(p1)} ${PT([p1[0]+v2[0]/l2*rd,p1[1]+v2[1]/l2*rd])}`}return s+' L'+PT(wpts[wpts.length-1])};
    const d=way?roundedElbowD(way):cv?`M${PT(a)} Q${PT(m)} ${PT(b)}`:`M${PT(a)} ${wob(a,b,r,2)}`;E.center=[(a[0]+b[0])/2,(a[1]+b[1])/2];E.pts=quadPts(a,cv?m:E.center,b);
    if(way){E.center=[(way[1][0]+way[2][0])/2,(way[1][1]+way[2][1])/2];E.pts=[];for(let k=0;k<3;k++)E.pts.push(...quadPts(way[k],[(way[k][0]+way[k+1][0])/2,(way[k][1]+way[k+1][1])/2],way[k+1]))}
    if(el.dash||el.flow)addDashed(E,d,color,!!el.flow);else addPath(E,d,color);
    if(t==='arrow')addPath(E,arrowHead(b,way?[b[0]-way[2][0],b[1]-way[2][1]]:cv?[b[0]-m[0],b[1]-m[1]]:[b[0]-a[0],b[1]-a[1]]),color);
    if(el.label){if(ny>0.15){nx=-nx;ny=-ny}if(Math.abs(ny)<=.15&&nx<0){nx=-nx}
      if(Math.abs(nx)>.5){if(el.side==='left'&&nx>0)nx=-nx;else if(el.side==='right'&&nx<0)nx=-nx}
      const mid=cv?[.25*a[0]+.5*m[0]+.25*b[0],.25*a[1]+.5*m[1]+.25*b[1]]:E.center;
      const lw=textW(String(el.label).slice(0,40),28)+10,tx=(b[0]-a[0])/len,ty=(b[1]-a[1])/len;let lx=mid[0]+nx*44,ly=mid[1]+ny*34;
      // usual spot, other side, farther out, then slid along the arrow; first one that touches nothing wins
      search:for(const along of[0,.25,-.25,.4,-.4,.5,-.5])for(const[s,d]of[[1,1],[-1,1],[1,1.8],[-1,1.8],[1,2.6],[-1,2.6]]){
        const x=mid[0]+tx*along*len+nx*44*s*d,y=mid[1]+ty*along*len+ny*34*s*d;if(labelFree([x-lw/2,y-16,x+lw/2,y+16],E.pts,skip)){lx=x;ly=y;break search}}
      label(E,el.label,lx,ly,28,color);for(const p of E.parts)if(p.k==='t')items.push({E,kind:'text',box:textRect(p.node)})}
    items.push({E,kind:'line',pts:E.pts});
    return E}
  /* a wave with a chosen number of cycles: short blue light vs long red light, high vs low pitch. A graph's sine has one fixed shape. */
  if(t==='wave'){const c=refPt(el.at,[480,280]),w=clamp(+el.w||4,1,10)*CELL,amp=clamp(+el.amp||.5,.15,1.5)*CELL,cyc=clamp(+el.cycles||3,.5,14),x0=c[0]-w/2,n=Math.max(48,Math.round(cyc*28));E.center=c;
    let d='';for(let i=0;i<=n;i++){const u=i/n;d+=(i?'L':'M')+PT([x0+w*u,c[1]-amp*Math.sin(2*Math.PI*cyc*u)])+' '}
    addPath(E,d,color,{w:5});if(el.arrow)addPath(E,arrowHead([x0+w+16,c[1]],[1,0],16),color,{w:4.5});   // arrow: the wave travels to the right
    if(el.label)label(E,el.label,c[0],c[1]+amp+30,28,color);return E}
  if(t==='graph'&&(el.fn!=null||el.points!=null||el.curves!=null||el.vectors!=null)){
    const graph=typeof Figures!=='undefined'&&Figures.graph(el);if(!graph){E.o.remove();return null}
    const [xmin,xmax]=graph.xrange,[ymin,ymax]=graph.yrange,c=refPt(el.at,[480,280]);
    let w=clamp(+el.w||5,1.5,10)*CELL,h=clamp(+el.h||(graph.equal?4:3),1.2,5.5)*CELL;
    if(graph.equal){const k=Math.min(w/(xmax-xmin),h/(ymax-ymin));w=k*(xmax-xmin);h=k*(ymax-ymin)}   // same unit length on both axes
    const x0=c[0]-w/2,y0=c[1]+h/2;
    const point=p=>p&&p.every(Number.isFinite)?[x0+(p[0]-xmin)/(xmax-xmin)*w,y0-(p[1]-ymin)/(ymax-ymin)*h]:null;E.center=c;
    E.graph={point:u=>point(graph.point(u)),top:y0-h,bottom:y0};E.anchors.origin=point([Math.max(xmin,Math.min(xmax,0)),Math.max(ymin,Math.min(ymax,0))]);E.anchors.curve=E.graph.point(.5)||c;
    // Axes cross at 0 when the range spans it (a real coordinate plane), else sit on the low edge.
    // Scaffolding (grid, axes, ticks, numbers) is drawn first and fast; the curves get most of the pen time.
    const ax=xmin<0&&xmax>0?point([0,ymin])[0]:x0,ay=ymin<0&&ymax>0?point([xmin,0])[1]:y0,quick=part=>{part.w*=.15;return part};
    const fmt=v=>String(+v.toPrecision(4)),grid='#E4E0D6',TS=18;
    for(const v of graph.ticks.x){const x=point([v,ymin])[0];if(Math.abs(x-ax)>2)quick(addPath(E,`M${PT([x,y0-h])} V${f1(y0)}`,grid,{w:1.5}))}
    for(const v of graph.ticks.y){const y=point([xmin,v])[1];if(Math.abs(y-ay)>2)quick(addPath(E,`M${PT([x0,y])} H${f1(x0+w)}`,grid,{w:1.5}))}
    quick(addPath(E,`M${PT([x0,ay])} H${f1(x0+w+14)} M${PT([x0+w+4,ay-7])} L${PT([x0+w+14,ay])} L${PT([x0+w+4,ay+7])}`,COLORS.ink,{w:3.5}));
    quick(addPath(E,`M${PT([ax,y0])} V${f1(y0-h-14)} M${PT([ax-7,y0-h-4])} L${PT([ax,y0-h-14])} L${PT([ax+7,y0-h-4])}`,COLORS.ink,{w:3.5}));
    const crossed=ax!==x0||ay!==y0;
    // numbers too close together for their width: label every 2nd (or 3rd) tick, keeping the tick marks
    const every=(vals,px,need)=>{const gap=vals.length>1?Math.abs(px(vals[1])-px(vals[0])):1e9;return Math.max(1,Math.ceil(need/gap))};
    const nx=every(graph.ticks.x,v=>point([v,ymin])[0],Math.max(...graph.ticks.x.map(v=>fmt(v).length))*TS*.62+12),ny=every(graph.ticks.y,v=>point([xmin,v])[1],TS*1.3);
    graph.ticks.x.forEach((v,i)=>{const x=point([v,ymin])[0];if(crossed&&v===0)return;quick(addPath(E,`M${PT([x,ay-5])} v10`,COLORS.ink,{w:2}));if(i%nx===0)quick(addText(E,fmt(v),x,ay+24,TS,COLORS.ink,{mono:1}))});
    graph.ticks.y.forEach((v,i)=>{const y=point([xmin,v])[1];if(crossed&&v===0)return;quick(addPath(E,`M${PT([ax-5,y])} h10`,COLORS.ink,{w:2}));if(i%ny===0)quick(addText(E,fmt(v),ax-10,y+6,TS,COLORS.ink,{mono:1,align:'right'}))});
    if(crossed)quick(addText(E,'0',ax-10,ay+22,TS,COLORS.ink,{mono:1,align:'right'}));
    for(const series of graph.series){let d='',open=false;for(const p of series.points){const q=point(p);if(!q||q[1]<y0-h-1||q[1]>y0+1){open=false;continue}d+=(open?' L':' M')+PT(q);open=true}if(d)addPath(E,d,colorOf(series.color||el.color),{w:4.5})}
    graph.vectors.forEach((v,i)=>{const a=point(v.from),b=point(v.to);if(!a||!b)return;const col=colorOf(v.color),dir=[b[0]-a[0],b[1]-a[1]],n=Math.hypot(dir[0],dir[1])||1;
      addPath(E,`M${PT(a)} L${PT(b)}`,col,{w:4.5});addPath(E,arrowHead(b,dir,16),col,{w:4.5});E.anchors['v'+(i+1)]=b;
      if(v.label){let lx=b[0]+dir[0]/n*22,ly=b[1]+dir[1]/n*22+8;   // keep the label off the axis lines and away from the origin
        if(Math.abs(ly-8-ay)<20)ly+=ly-8<=ay?-26:34;
        if(Math.abs(lx-ax)<28)lx+=lx>=ax?26:-26;
        if(Math.hypot(lx-ax,ly-ay)<40){lx=ax+(dir[0]>=0?44:-44);ly=ay+(dir[1]>=0?34:-20)}
        addText(E,v.label,lx,ly,22,col)}});
    graph.dots.forEach((d,i)=>{const q=point(d.at);if(!q)return;const col=colorOf(d.color);
      addPath(E,`M${f1(q[0]-6)} ${f1(q[1])} a6 6 0 1 0 12 0 a6 6 0 1 0 -12 0`,col,{w:3,fill:true});E.anchors['p'+(i+1)]=q;
      if(d.label){let lx=q[0]+10,ly=q[1]-10;
        if(Math.abs(ly-ay)<18)ly=ay-22;
        if(Math.abs(q[0]-ax)<14)lx=ax+16;
        addText(E,d.label,lx,ly,20,col,{align:'left'})}});
    if(el.xlabel)addText(E,String(el.xlabel).slice(0,24),x0+w+18,ay+8,22,COLORS.ink,{align:'left'});
    if(el.ylabel)addText(E,String(el.ylabel).slice(0,24),ax,y0-h-24,22,COLORS.ink);return E
  }
  if(t==='graph'){const c=refPt(el.at,[480,280]),w=clamp(+el.w||4,1.5,10)*CELL,h=clamp(+el.h||3,1.2,5.5)*CELL,ox=c[0]-w/2,oy=c[1]+h/2;E.center=c;
    addPath(E,`M${PT([ox,oy-h])} L${PT([ox,oy])} L${PT([ox+w,oy])}`,COLORS.ink,{w:4});
    addPath(E,`M${PT([ox-7,oy-h+12])} L${PT([ox,oy-h])} L${PT([ox+7,oy-h+12])} M${PT([ox+w-12,oy-7])} L${PT([ox+w,oy])} L${PT([ox+w-12,oy+7])}`,COLORS.ink,{w:4});
    const fn=Object.hasOwn(CURVES,el.curve)?CURVES[el.curve]:CURVES.line;
    const point=u=>[ox+w*u,oy-h*clamp(fn(u),0,1)];E.graph={point,top:oy-h,bottom:oy};E.anchors.origin=[ox,oy];E.anchors.curve=point(.5);
    let d='';for(let i=0;i<=60;i++)d+=(i?'L':'M')+PT(point(i/60))+' ';
    addPath(E,d,color,{w:5});
    if(el.xlabel)addText(E,String(el.xlabel).slice(0,24),ox+w/2,oy+38,26,COLORS.ink);
    if(el.ylabel)addText(E,String(el.ylabel).slice(0,24),ox-18,oy-h/2+8,26,COLORS.ink,{rot:-90,free:1});
    return E}
  if(t==='icon'||t==='path'){const c=refPt(el.at,[480,280]),size=clamp(+el.size||2,.5,6)*CELL,sc=size/100,tx=c[0]-size/2,ty=c[1]-size/2;E.center=c;
    let specs;
    if(t==='path'){const ds=(Array.isArray(el.d)?el.d:[el.d]).map(s=>typeof s==='string'?{d:s}:s&&typeof s.d==='string'?{d:s.d,c:s.c,fill:s.fill}:null).filter(s=>s&&PATH_OK.test(s.d)).slice(0,10);
      if(!ds.length){E.g.remove();return null}specs=ds}   // model-drawn icon: up to 10 strokes, each its own colour
    else{const mk=ICONS[String(el.name)];specs=mk?mk():null}
    if(!specs){const rr=Math.max(size/2,40),pts=[];for(let i=0;i<=10;i++){const a=i*2*Math.PI*1.05/10;pts.push([c[0]+rr*Math.cos(a),c[1]+rr*Math.sin(a)])}
      addPath(E,smooth(pts),color,{fill:1});label(E,el.label||el.name,c[0],c[1],28,color);return E}
    const a=svgEl('g'),shape=svgEl('g',{transform:`translate(${f1(tx)} ${f1(ty)}) scale(${f1(sc*1000)/1000})`});E.g.appendChild(a);a.appendChild(shape);E.animNode=a;
    if(t==='icon'&&typeof ICON_ANCHORS!=='undefined')for(const [name,p] of Object.entries(ICON_ANCHORS[el.name]||{}))E.anchors[name]=[tx+p[0]*sc,ty+p[1]*sc];
    specs.forEach(s=>addPath(E,s.d,s.c?colorOf(s.c):color,{parent:shape,scale:sc,tx,ty,fill:s.fill,w:4.2}));
    if(el.label){const str=String(el.label).slice(0,40),tw=textW(str,28),candidates=[[c[0],c[1]+size/2+26],[c[0],c[1]-size/2-26],[c[0]+size/2+tw/2+20,c[1]],[c[0]-size/2-tw/2-20,c[1]]],p=candidates.find(p=>labelFree([p[0]-tw/2,p[1]-15,p[0]+tw/2,p[1]+20],[],[]))||candidates[0];label(E,str,p[0],p[1],28,color)}return E}
  E.g.remove();return null}

/* ---------- bounding boxes in board pixels, for the layout checker (src/layout.js, src/verify.js) ---------- */
function boardRect(n){const r=n.getBoundingClientRect(),m=board.getScreenCTM();if(!m||!(r.width||r.height))return null;
  return[(r.left-m.e)/m.a,(r.top-m.f)/m.d,(r.right-m.e)/m.a,(r.bottom-m.f)/m.d]}
const unionR=rs=>{rs=rs.filter(Boolean);return rs.length?[Math.min(...rs.map(r=>r[0])),Math.min(...rs.map(r=>r[1])),Math.max(...rs.map(r=>r[2])),Math.max(...rs.map(r=>r[3]))]:null};
/* E.bbox = the shape (for text: the text), E.labelBox = a label that sits outside the shape, E.fontSize = smallest text on it */
function measure(E){const el=E.src;if(!el||el.t==='highlight')return;
  const txt=E.parts.filter(p=>p.k==='t'),oth=E.parts.filter(p=>p.k!=='t'),tr=unionR(txt.map(p=>{const r=boardRect(p.node);if(!r)return r;const h=(r[3]-r[1])*.12;return[r[0],r[1]+h,r[2],r[3]-h]})),   // the font box is taller than the ink (same 12% as textRect)
   sr=unionR(oth.map(p=>boardRect(p.node)));
  E.kind=el.t==='tag'?'line':el.t;E.scene=S.drawScene;E.bbox=el.t==='text'?tr:DS_KINDS.has(el.t)||E.figure?unionR([sr,tr]):(sr||tr);E.labelBox=el.t==='text'||!sr||el.t==='box'||el.t==='circle'||el.t==='bubble'||el.t==='mascot'||DS_KINDS.has(el.t)||E.figure?null:tr;   // a tag is checked like a line: its leader may cross the drawing it points into   // a data structure's labels belong to it   // a box or circle label is inside the shape
  E.fontSize=txt.length?Math.min(...txt.map(p=>(p.size||99)*(E.scale||1))):0;
  if(E.bbox&&!S.els.includes(E))S.els.push(E)}

/* a transparent rectangle over each finished element: click it to ask about that part of the board (src/quiz.js) */
function addHit(E){if(S.dry||E.hit||!E.bbox||!E.src||E.src.t==='highlight')return;const b=unionR([E.bbox,E.labelBox]);
  E.hit=svgEl('rect',{x:f1(b[0]-E.dx-4),y:f1(b[1]-E.dy-4),width:f1(b[2]-b[0]+8),height:f1(b[3]-b[1]+8),fill:'transparent',class:'hit'});E.o.appendChild(E.hit)}

/* ---------- reveal, finish, animate ---------- */
function totalW(E){return E.parts.reduce((s,p)=>s+p.w,0)||1}
function applyEl(E,p){const tot=totalW(E);let acc=0;
  for(const part of E.parts){const a=acc/tot,b=(acc+part.w)/tot;part.set(clamp((p-a)/((b-a)||1),0,1));acc+=part.w}
  for(const fn of E.fills)fn.setAttribute('fill-opacity',f1(.2*clamp((p-.55)/.45,0,1)*100)/100)}
function penAtEl(E,p){const tot=totalW(E);let acc=0;
  for(const part of E.parts){const a=acc/tot,b=(acc+part.w)/tot;if(p<=b||part===E.parts[E.parts.length-1]){const q=part.at(clamp((p-a)/((b-a)||1),0,1));return{pt:elPoint(E,q),color:part.color}}acc+=part.w}return null}
function startAnim(E,anim){const cls={spin:'a-spin',bob:'a-bob',pulse:'a-pulse',flash:'a-flash',pop:'a-pop'}[anim];if(!cls)return;
  E.animNode.style.transformBox='view-box';E.animNode.style.transformOrigin=`${f1(E.center[0])}px ${f1(E.center[1])}px`;E.animNode.classList.add(cls)}
function finishEl(E){applyEl(E,1);measure(E);addHit(E);if(S.kid&&!S.dry&&E.src&&/^(icon|path|mascot|bubble)$/.test(E.src.t)&&!E.anim)startAnim(E,'pop');   // kids: each picture lands with a little bounce
 E.flows.forEach(n=>n.classList.add('flow'));if(E.anim)startAnim(E,E.anim);if(E.id)S.ids.set(E.id,E)}
/* hand-drawn ring around an existing element, like a teacher circling what matters */
function ringEl(el){const a=refInfo(el.target),T=a&&a.E;if(!T)return null;const raw=a.part?refBounds(el.target):null,b=raw?{x:raw[0]-T.dx,y:raw[1]-T.dy,width:raw[2]-raw[0],height:raw[3]-raw[1]}:T.g.getBBox();if(!b.width&&!b.height)return null;
  const r=rng(hashStr(JSON.stringify(el))),cx=b.x+b.width/2+T.dx,cy=b.y+b.height/2+T.dy,rx=b.width/2*1.2+16,ry=b.height/2*1.2+14,a0=r()*6.28,pts=[];
  for(let i=0;i<=10;i++){const a=a0+i*2*Math.PI*1.07/10,k=1+(r()-.5)*.08;pts.push([cx+rx*k*Math.cos(a),cy+ry*k*Math.sin(a)])}
  const E=newEl({});E.center=[cx,cy];addPath(E,smooth(pts),colorOf(el.color||'orange'),{w:5});return E}

async function animateArray(el,tok,instant){
  const E=S.ids.get(String(el.target)),a=E&&E.array;if(!a||S.dry||!Array.isArray(el.range))return;
  const [lo,hi]=el.range,valid=i=>Number.isInteger(i)&&i>=0&&i<a.n;
  if(!valid(lo)||!valid(hi)||lo>hi)return;
  const probe=valid(el.probe)&&el.probe>=lo&&el.probe<=hi?el.probe:null;
  const {cw,ch,x0,y0,range}=a;
  if(!a.band){
    a.band=svgEl('rect',{y:y0+4,height:ch-8,rx:6,fill:COLORS.blue,'fill-opacity':.14,'pointer-events':'none'});
    a.cursor=svgEl('rect',{y:y0+5,width:cw-12,height:ch-10,rx:5,fill:'none','stroke-width':5,'pointer-events':'none'});
    E.g.prepend(a.band);E.g.append(a.cursor);
  }
  a.cursor.setAttribute('visibility',probe===null?'hidden':'visible');
  a.cursor.setAttribute('stroke',el.found===true?COLORS.green:COLORS.orange);
  const show=p=>{
    const left=range[0]+(lo-range[0])*p,right=range[1]+(hi-range[1])*p;
    a.band.setAttribute('x',x0+left*cw+4);a.band.setAttribute('width',(right-left+1)*cw-8);
    if(probe!==null){
      const from=a.lastProbe??probe;
      a.cursor.setAttribute('x',x0+(from+(probe-from)*p)*cw+6);
      a.cursor.setAttribute('opacity',a.probe===null?p:1);
    }
  };
  show(0);
  if(!instant&&!S.reduce&&!await tween(1500,p=>show(p*p*(3-2*p)),tok))return;
  show(1);a.range=[lo,hi];a.probe=probe;if(probe!==null)a.lastProbe=probe;
}

async function animateSecant(el,tok,instant){
  const E=S.ids.get(String(el.target)),g=E&&E.graph;
  const {from,to}=el,valid=x=>Number.isFinite(x)&&x>=0&&x<=1;
  if(!g||S.dry||!valid(from)||!valid(to))return;
  const [x,y]=g.point(from);
  if(!g.line){
    g.line=svgEl('line',{stroke:COLORS.orange,'stroke-width':4,'pointer-events':'none'});
    g.dots=[COLORS.blue,COLORS.orange].map(fill=>svgEl('circle',{fill,r:8,stroke:'#fff','stroke-width':2,'pointer-events':'none'}));
    E.g.append(g.line,...g.dots);
  }
  const start=g.to??to;
  const show=p=>{
    const u=start+(to-start)*p,[bx,by]=g.point(u);
    const [ax,ay]=g.point(Math.max(0,from-.001)),[cx,cy]=g.point(Math.min(1,from+.001));
    const slope=Math.abs(bx-x)<.01?(cy-ay)/(cx-ax):(by-y)/(bx-x);
    const end=u=>{const [px]=g.point(u),py=y+(px-x)*slope,edge=clamp(py,g.top,g.bottom);return[py===edge?px:x+(edge-y)/slope,edge]};
    const [x1,y1]=end(Math.max(0,Math.min(from-.14,u))),[x2,y2]=end(Math.min(1,Math.max(from+.14,u)));
    for(const [name,value] of Object.entries({x1,y1,x2,y2}))g.line.setAttribute(name,value);
    g.dots.forEach((dot,i)=>{dot.setAttribute('cx',i?bx:x);dot.setAttribute('cy',i?by:y)});
    g.dots[1].setAttribute('visibility',Math.abs(u-from)<.001?'hidden':'visible');
  };
  show(0);
  if(!instant&&!S.reduce&&start!==to&&!await tween(2000,p=>show(p*p*(3-2*p)),tok))return;
  show(1);g.to=to;
}
async function drawEl(el,tok,instant,max,frac){
  if(!el||typeof el!=='object'){renderIssue('dropped',el,'invalid element');return}
  const nodes=layer.childNodes.length;
  try{return await drawElement(el,tok,instant,max,frac)}catch(error){while(layer.childNodes.length>nodes)layer.lastChild.remove();renderIssue('dropped',el,error&&error.message||'invalid geometry')}
}
async function drawElement(el,tok,instant,max,frac){
  if(tok!==S.token)return;
  if(el.t==='arrayState')return animateArray(el,tok,instant);
  if(el.t==='graphSecant')return animateSecant(el,tok,instant);
  if(el.t==='animate'){const a=refInfo(el.target),E=a&&a.E;if(E){if(a.part&&E.partNodes[a.part])for(const n of E.partNodes[a.part])startAnim({...E,animNode:n},el.anim);else startAnim(E,el.anim)}else renderIssue('dropped',el,'unknown animation target');return}
  if(el.t==='zoom'){if(S.dry||instant||S.reduce)return;const box=el.target!=null&&refBounds(el.target);await camera(box||null,clamp(+el.k||1.6,1,2.5),tok);return}
  // move (manim's Transform/MoveTo): slide an element already on the board to a new centre, eased. A dry run only updates the board map.
  if(el.t==='move'){const target=refInfo(el.target),E=target&&target.E,to=refPt(el.to,null);if(!E||!to||!E.center)return;
    const a=[E.dx||0,E.dy||0],b=[to[0]-E.center[0],to[1]-E.center[1]],ddx=b[0]-a[0],ddy=b[1]-a[1];
    items=items.map(i=>i.E!==E?i:i.box?{...i,box:shift(i.box,ddx,ddy)}:i.pts?{...i,pts:i.pts.map(p=>[p[0]+ddx,p[1]+ddy])}:i);
    if(S.dry)return;
    const set=p=>E.o.setAttribute('transform','translate('+f1(a[0]+ddx*p)+' '+f1(a[1]+ddy*p)+')');
    if(!instant&&!S.reduce&&!await tween(clamp(+el.ms||1500,600,4000),u=>set(u<.5?2*u*u:1-2*(1-u)**2),tok))return;
    E.dx=b[0];E.dy=b[1];set(1);measure(E);await refreshLinks(E,tok);return}
  if(el.t==='erase'){const a=refInfo(el.target),E=a&&a.E;if(!E){renderIssue('dropped',el,'unknown erase target');return}
    if(a.part){if(S.dry)return;const nodes=E.partNodes[a.part]||[];nodes.forEach(n=>n.remove());E.parts=E.parts.filter(p=>!nodes.includes(p.node));delete E.anchors[a.part];delete E.partBounds[a.part];delete E.partNodes[a.part];measure(E);return}
       // wipe it away
    if(!instant)await tween(450,p=>{E.g.style.opacity=1-p},tok);wipe(E);return}
  if((el.t==='tag'||el.t==='bubble')&&typeof el.to==='string'&&!refPt(el.to)){renderIssue('dropped',el,'unknown target');return}
  await fontsReady();await fontsFor(el);if(tok!==S.token)return;
  if(el.t==='icon'&&el.name&&!ICONS[String(el.name)]&&typeof pickIcon==='function')await pickIcon(el);
  if(tok!==S.token)return;
  replaceRedrawn(el);   // unknown icon name: the decider picks the nearest real one
  // only the thing being talked about is ringed: a new scene's highlight replaces the earlier scenes' rings
  if(el.t==='highlight'){for(const x of rings.filter(x=>x.scene!==S.drawScene))wipe(x);rings=rings.filter(x=>x.scene===S.drawScene)}
  const E=el.t==='highlight'?ringEl(el):buildEl(el);if(!E){renderIssue('dropped',el,'unsupported or empty element');return}E.src=el;if(el.t==='highlight'){E.scene=S.drawScene;rings.push(E)}
  if(el.t==='highlight'&&el.pulse){const a=refInfo(el.target),T=a&&a.E;if(T&&!instant)startAnim(T,'flash')}   // signaling: the thing being talked about also pulses once
  if(el.t!=='highlight'&&el.t!=='arrow'&&el.t!=='line'&&el.t!=='tag'){settle(E,el);if(E.drop){E.o.remove();return}}
  // a seek landed mid-stroke (Timeline.at): show the drawing exactly that far along, with the pen on its tip. Not registered as finished.
  if(frac!=null&&frac<1&&!S.dry){applyEl(E,Math.max(0,frac));const q=penAtEl(E,Math.max(0,frac));if(q){penShow();penMove(q.pt,q.color)}E.partial=true;return}
  if(instant||S.reduce){finishEl(E);if(E.id)await refreshLinks(E,tok);return}   // reduced motion: no pen, no stroke animation
  // max = the voice's time until the next element (a clip's duration, as in HyperFrames/manim run_time): the pen fills it, faster when short, up to 2x slower when long, so it never finishes early and sits idle
  let ms=clamp(totalW(E)/.45,850,3400);if(max)ms=clamp(max,850,Math.min(ms*2,6000));
  const penEase=u=>u<.5?4*u*u*u:1-Math.pow(-2*u+2,3)/2;
  penShow();
  const ok=await tween(ms,p=>{const ep=penEase(p);applyEl(E,ep);const q=penAtEl(E,ep);if(q)penMove(q.pt,q.color)},tok);
  if(ok){penHide();finishEl(E);if(E.id)await refreshLinks(E,tok)}}

/* Models "move" a thing by drawing it again in a later scene instead of erasing it first ("wire loop" twice, side by side).
 * A redraw with the same id, or the only earlier thing of the same kind with the same label, replaces the old one.
 * ponytail: "add a second electron" with the same label in a later scene is read as a move when only one existed; rare in practice. */
const dupKey=e=>e&&(e.t==='box'||e.t==='circle'||e.t==='icon'||e.t==='path'||e.t==='mascot')&&(e.label||e.t==='mascot')?e.t+'|'+String(e.label||'').trim().toLowerCase():null;
function replaceRedrawn(el){if(el.id!=null){const o=S.ids.get(String(el.id));if(o){wipe(o,true);return}}
  const k=dupKey(el);if(!k)return;const old=S.els.filter(E=>E.scene!==S.drawScene&&dupKey(E.src)===k);if(old.length===1)wipe(old[0])}

/* camera (Ken Burns / manim's camera frame): ease the board's viewBox in on a box, or back out to the whole board (box null or k 1).
 * Board coordinates never change, so layout, hit areas and the checker are unaffected. */
async function camera(box,k,tok){const a=S.vb||[0,0,W,H];let b=[0,0,W,H];
  if(box&&k>1.01){const w=W/k,h=H/k,cx=(box[0]+box[2])/2,cy=(box[1]+box[3])/2;b=[clamp(cx-w/2,0,W-w),clamp(cy-h/2,0,H-h),w,h]}
  const set=p=>{const v=a.map((x,i)=>x+(b[i]-x)*p);board.setAttribute('viewBox',v.map(f1).join(' '));S.vb=v};
  if(await tween(1100,u=>set(u<.5?2*u*u:1-2*(1-u)**2),tok)&&b[2]===W)S.vb=null}

/* ---------- board state ---------- */
function clearNow(){if(!board||!layer||!defs)return;S.vb=null;board.setAttribute('viewBox','0 0 '+W+' '+H);items=[];rings=[];S.els=[];if(typeof clearDebug==='function')clearDebug();layer.replaceChildren();defs.replaceChildren();S.ids.clear();layer.style.opacity=1;layer.style.transition='none'}
async function clearBoard(tok){if(!layer){return}if(layer.childNodes.length){layer.style.transition='opacity .28s';layer.style.opacity=0;await sleepRaw(300)}if(tok===S.token)clearNow()}
async function autoFrame(tok){
  if(S.dry||S.reduce||typeof Layout==='undefined'||!Layout.frameScene||S.vb)return;
  const body=S.els.filter(E=>E.bbox&&E.src).map(E=>({
    kind:E.kind||E.src.t,bbox:E.bbox,labelBox:E.labelBox,
    title:E.src.t==='text'&&(E.src.size==='xl'||E.src.size==='l')&&E.center&&E.center[1]<140
  }));
  const f=Layout.frameScene(body,{minZoom:1.28,maxZoom:1.52});
  if(!f)return;
  const cx=f.from[0],cy=f.from[1],w=W/f.s,h=H/f.s;
  await camera([cx-w/2,cy-h/2,cx+w/2,cy+h/2],f.s,tok);
}
function spotlightIds(ids){
  if(!Array.isArray(ids)||S.dry)return;
  for(const raw of ids){
    const a=refInfo(String(raw));
    if(a&&a.E)startAnim(a.E,'flash');
  }
}
window.WT_BIND_BOARD=bindBoard;
window.WT_ENGINE={S,bindBoard,clearNow,clearBoard,drawEl,fontsReady,refInfo,refPt,refBounds,penShow,penHide,camera,autoFrame,spotlightIds};

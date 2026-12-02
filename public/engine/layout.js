/* Symbolic layout check (the SGA idea): no rendering, only bounding boxes.
 * An element is {id, kind, bbox:[x0,y0,x1,y1], labelBox?:[...], fontSize?, pts?, scene?}. kind: text|box|circle|icon|path|graph|arrow|line.
 *   bbox      the shape itself (for kind text: the text)
 *   labelBox  a label that sits outside the shape (icon, graph, arrow); null when the label is inside it
 *   pts       the polyline of an arrow or line, in board pixels
 * checkScene(current, {earlier}) only reports issues that involve an element of `current`; `earlier` is context from
 * clear:false scenes. Works in the browser (global `Layout`) and in Node (require). */
const Layout=(function(){
  const CONFIG={W:960,H:560,margin:6,minFont:20,minGap:40,minOverlap:60,throughMin:2};
  const isDS=k=>k==='mascot'||k==='bubble'||k==='array'||k==='list'||k==='tree'||k==='stack'||k==='queue'||k==='net'||k==='code';   // their boxes are not containers
  const isLine=k=>k==='arrow'||k==='line',isShape=k=>k==='box'||k==='circle'||k==='icon'||k==='path'||k==='graph'||['group','ellipse','poly','diamond','cylinder','cloud','star','angle','brace','pill','circuit','equation','numberline','bars','pie','table','timeline','grid','flowchart','sequence','chemistry','geometry','formula','organic','turtle'].includes(k);
  const area=r=>Math.max(0,r[2]-r[0])*Math.max(0,r[3]-r[1]);
  const cx=r=>(r[0]+r[2])/2,cy=r=>(r[1]+r[3])/2;
  const inter=(a,b)=>[Math.max(a[0],b[0]),Math.max(a[1],b[1]),Math.min(a[2],b[2]),Math.min(a[3],b[3])];
  const inside=(a,b,p=1)=>a[0]>=b[0]-p&&a[1]>=b[1]-p&&a[2]<=b[2]+p&&a[3]<=b[3]+p;   // a is within b
  const pad=(r,p)=>[r[0]-p,r[1]-p,r[2]+p,r[3]+p];
  const inEll=(p,r)=>{const rx=(r[2]-r[0])/2,ry=(r[3]-r[1])/2;return rx>0&&ry>0&&((p[0]-cx(r))/rx)**2+((p[1]-cy(r))/ry)**2<1};   // r is the ellipse's bounding box
  const rectHitsEllipse=(rect,ell)=>{const rx=(ell[2]-ell[0])/2,ry=(ell[3]-ell[1])/2,px=Math.min(Math.max(cx(ell),rect[0]),rect[2]),py=Math.min(Math.max(cy(ell),rect[1]),rect[3]);
    return rx>0&&ry>0&&((px-cx(ell))/rx)**2+((py-cy(ell))/ry)**2<1};
  const inPt=(p,r)=>p[0]>r[0]&&p[0]<r[2]&&p[1]>r[1]&&p[1]<r[3];
  // smallest move of rect A that clears rect B (along the axis with the least overlap)
  function separate(A,B,gap=4){const ox=Math.min(A[2],B[2])-Math.max(A[0],B[0]),oy=Math.min(A[3],B[3])-Math.max(A[1],B[1]);
    return ox<oy?{dx:(cx(A)<cx(B)?-1:1)*(ox+gap),dy:0}:{dx:0,dy:(cy(A)<cy(B)?-1:1)*(oy+gap)}}
  // the rects an element occupies, each tagged text or shape or line
  function rects(e){const out=[];
    if(isLine(e.kind)){out.push({k:'line',r:e.bbox,pts:e.pts||[],e});if(e.labelBox)out.push({k:'text',r:e.labelBox,e,label:true})}
    else if(e.kind==='text')out.push({k:'text',r:e.bbox,e});
    else{out.push({k:'shape',r:e.bbox,e});if(e.labelBox)out.push({k:'text',r:e.labelBox,e,label:true})}
    return out}
  function pairIssue(x,y,C){   // x belongs to the later element (it is the one that would move)
    const a=x.r,b=y.r;
    if(x.k==='line'&&y.k==='line')return null;                       // arrows may cross each other
    if(x.k==='line'||y.k==='line'){
      const [ln,o]=x.k==='line'?[x,y]:[y,x];
      if(o.k==='text'){const hit=ln.pts.filter(p=>inPt(p,o.r));if(hit.length<2)return null;   // a line only grazing the label is not worth moving it for
        const pb=[Math.min(...hit.map(p=>p[0])),Math.min(...hit.map(p=>p[1])),Math.max(...hit.map(p=>p[0]))+1,Math.max(...hit.map(p=>p[1]))+1];
        // the line may pass through the middle of the label: the cheapest of the four ways to move the label clear of the whole span
        const A=o.r,opts=[{dx:0,dy:-(A[3]-pb[1]+2)},{dx:0,dy:pb[3]-A[1]+2},{dx:-(A[2]-pb[0]+2),dy:0},{dx:pb[2]-A[0]+2,dy:0}].sort((p,q)=>Math.abs(p.dx+p.dy)-Math.abs(q.dx+q.dy))[0];
        return{type:'overlap',area:hit.length,...opts,why:'text on a line'}}
      if(o.e.kind==='graph')return null;                              // arrows annotate graphs
      if(!ln.pts.length)return null;
      const box=pad(o.r,-8);                                          // shrunk: an arrow ending at an edge only touches
      const ends=[ln.pts[0],ln.pts[ln.pts.length-1]];
      if(ends.every(p=>inPt(p,pad(o.r,4))))return null;               // both ends in one box: it is a container arrow
      const n=ln.pts.filter(p=>o.e.kind==='circle'?inEll(p,box):inPt(p,box)).length;
      return n>=C.throughMin?{type:'overlap',area:n,...separate(ln.r,o.r),why:'arrow through a shape'}:null}
    const ov=inter(a,b),ar=area(ov);if(ar<C.minOverlap)return null;
    const circ=x.k==='shape'&&x.e.kind==='circle'?x:y.k==='shape'&&y.e.kind==='circle'?y:null;   // a rectangle only touches a circle if it reaches the curve, not the bounding box corner
    if(circ){const o=circ===x?y:x;if(!(o.k==='shape'&&o.e.kind==='circle')&&!rectHitsEllipse(o.r,circ.r))return null}
    if(x.k==='text'&&y.k==='shape'&&y.e.kind!=='graph'&&!isDS(y.e.kind)&&inside(a,b))return null;     // a label inside a box or circle
    if(y.k==='text'&&x.k==='shape'&&x.e.kind!=='graph'&&!isDS(x.e.kind)&&inside(b,a))return null;
    const isContainer=k=>k==='box'||k==='circle'||k==='ellipse'||k==='group';
    if(x.k==='shape'&&y.k==='shape'&&((isContainer(y.e.kind)&&inside(a,b)&&area(a)<area(b)*.85)||(isContainer(x.e.kind)&&inside(b,a)&&area(b)<area(a)*.85)))return null;          // a smaller shape nested inside a container
    return{type:'overlap',area:Math.round(ar),...separate(a,b),why:x.k+' on '+y.k}}
  function checkScene(cur,opts={}){const C={...CONFIG,...(opts.config||{})},earlier=opts.earlier||[],issues=[],seen=new Set();
    const ids=new Set(cur);
    for(const e of cur){
      const all=e.bbox&&e.labelBox?[e.bbox[0],e.bbox[1],e.bbox[2],e.bbox[3]]:e.bbox;if(!all)continue;
      const u=e.labelBox?[Math.min(all[0],e.labelBox[0]),Math.min(all[1],e.labelBox[1]),Math.max(all[2],e.labelBox[2]),Math.max(all[3],e.labelBox[3])]:all;
      const dx=Math.max(C.margin-u[0],0)+Math.min(C.W-C.margin-u[2],0),dy=Math.max(C.margin-u[1],0)+Math.min(C.H-C.margin-u[3],0);
      if(Math.abs(dx)>1.5||Math.abs(dy)>1.5)issues.push({type:'out-of-bounds',a:e.id,dx,dy,amount:Math.round(Math.hypot(dx,dy))});   // under 1.5 px is rounding, not a defect
      if(e.fontSize&&e.fontSize<C.minFont)issues.push({type:'small-text',a:e.id,fontSize:e.fontSize});
    }
    const pool=earlier.concat(cur);
    for(let i=0;i<cur.length;i++){const e=cur[i];if(!e.bbox)continue;
      for(const o of pool){if(o===e||!o.bbox)continue;
        const key=ids.has(o)?[cur.indexOf(e),cur.indexOf(o)].sort().join('-'):'e'+i+'-'+earlier.indexOf(o);
        if(seen.has(key))continue;
        let found=null;
        const RE=rects(e),RO=rects(o);
        overlap:for(const x of RE)for(const y of RO){found=pairIssue(x,y,C);if(found)break overlap}
        close:if(!found)for(const x of RE)for(const y of RO){
          if(x.k==='line'||y.k==='line'||x.k!==y.k||x.label||y.label)continue;
          const d=Math.hypot(cx(x.r)-cx(y.r),cy(x.r)-cy(y.r));
          if(d<C.minGap&&!inside(x.r,y.r)&&!inside(y.r,x.r)){found={type:'too-close',dist:Math.round(d),...separate(x.r,y.r,C.minGap-d)};break close}}
        if(found){seen.add(key);issues.push({a:e.id,b:o.id,...found})}}}
    return issues}
  /* Tier 1: nudge the later element of each issue along its displacement vector, clamp to the board, re-check. Pure: returns moves, does not touch the DOM. */
  function nudgeScene(cur,opts={},tries=4){const C={...CONFIG,...(opts.config||{})},moved=new Map();
    const move=(e,dx,dy)=>{const sh=r=>r&&[r[0]+dx,r[1]+dy,r[2]+dx,r[3]+dy];e.bbox=sh(e.bbox);e.labelBox=sh(e.labelBox);if(e.pts)e.pts=e.pts.map(p=>[p[0]+dx,p[1]+dy]);
      const m=moved.get(e.id)||{id:e.id,dx:0,dy:0};m.dx+=dx;m.dy+=dy;moved.set(e.id,m)};
    const work=cur.map(e=>({...e,pts:e.pts&&e.pts.map(p=>p.slice())})),byId=new Map(work.map(e=>[e.id,e]));
    let issues=[];
    for(let t=0;t<tries;t++){issues=checkScene(work,{...opts,config:C});
      const fix=issues.filter(i=>i.type!=='small-text'&&(i.dx||i.dy));if(!fix.length)break;
      const done=new Set();for(const i of fix){const e=byId.get(i.a);if(!e||done.has(i.a))continue;done.add(i.a);
        const u=e.labelBox?[Math.min(e.bbox[0],e.labelBox[0]),Math.min(e.bbox[1],e.labelBox[1]),Math.max(e.bbox[2],e.labelBox[2]),Math.max(e.bbox[3],e.labelBox[3])]:e.bbox;
        let dx=i.dx,dy=i.dy;   // keep it on the board
        dx=Math.max(C.margin-u[0],Math.min(C.W-C.margin-u[2],dx));dy=Math.max(C.margin-u[1],Math.min(C.H-C.margin-u[3],dy));
        if(dx||dy)move(e,dx,dy)}}
    return{moves:[...moved.values()],issues:checkScene(work,{...opts,config:C})}}
  /* Camera framing (manim fits the frame to the subject): a fresh board whose drawing huddles small in one spot is scaled up
   * around the free stage below the title. els carry {kind,bbox,labelBox,title}. Returns {s,from,to} in board px, or null.
   * Skipped for text-only boards (fonts do not scale) and data structures (they size themselves). */
  function frameScene(els,opts={}){const C={...CONFIG,...opts};
    const body=els.filter(e=>!e.title&&e.bbox);if(!body.some(e=>e.kind!=='text'&&!isLine(e.kind))||body.some(e=>isDS(e.kind)&&e.kind!=='mascot'&&e.kind!=='bubble'))return null;   // mascot and bubble are never containers, but they do scale
    const rs=body.flatMap(e=>[e.bbox,e.labelBox].filter(Boolean)),u=[Math.min(...rs.map(r=>r[0])),Math.min(...rs.map(r=>r[1])),Math.max(...rs.map(r=>r[2])),Math.max(...rs.map(r=>r[3]))];
    const tops=els.filter(e=>e.title&&e.bbox).map(e=>e.bbox[3]),stage=[48,tops.length?Math.max(...tops)+28:40,C.W-48,C.H-36];
    const s=Math.min((stage[2]-stage[0])*.82/Math.max(u[2]-u[0],1),(stage[3]-stage[1])*.82/Math.max(u[3]-u[1],1),C.maxZoom||1.6);
    return s<(C.minZoom||1.25)?null:{s:Math.round(s*100)/100,from:[cx(u),cy(u)],to:[cx(stage),cy(stage)]}}

  const LAYOUTS=new Set(['free','row','column','compare','cycle','hero']);
  const SLOTS={title:[.7,.15,11.3,1.35],left:[.7,1.6,4.1,6.3],center:[4.3,1.6,7.7,6.3],right:[7.9,1.6,11.3,6.3],full:[.7,1.6,11.3,6.3]};
  for(const [r,y] of [['t',1.6],['b',4.05]])for(const [c,x] of [['l',.7],['c',4.3],['r',7.9]])SLOTS[r+c]=[x,y,x+3.4,y+2.25];
  const COMMANDS=new Set(['arrow','line','highlight','erase','animate','zoom','move','arrayState','graphSecant']);
  const annotation=e=>COMMANDS.has(e.t)||e.t==='tag'||e.t==='bubble';
  // the lesson maker's private placement grid: columns A..L, rows 1..7, one 80px cell each. "D3" is one cell, "B2:E5" a span.
  function cellRect(at){const m=typeof at==='string'&&/^([A-L])([1-7])(?::([A-L])([1-7]))?$/i.exec(at.trim());if(!m)return null;
    const c=k=>k.toUpperCase().charCodeAt(0)-65,x0=c(m[1]),y0=+m[2]-1,x1=m[3]?c(m[3]):x0,y1=m[4]?+m[4]-1:y0;
    return[Math.min(x0,x1)+.1,Math.min(y0,y1)+.1,Math.max(x0,x1)+.9,Math.max(y0,y1)+.9]}
  function arrange(draw,layout='free'){
    const eligible=draw.filter(e=>!Array.isArray(e.at)&&!e.at&&!annotation(e));
    const rects=new Map(),n=eligible.length;
    eligible.forEach((e,i)=>{
      let r;
      if(layout==='row'){const cols=Math.min(n,4),rows=Math.ceil(n/4),row=Math.floor(i/4),count=Math.min(cols,n-row*4),w=10.6/count,h=4.7/rows;r=[.7+i%4*w,1.6+row*h,.7+(i%4+1)*w,1.6+(row+1)*h]}
      if(layout==='column'){const h=4.7/n;r=[.7,1.6+i*h,11.3,1.6+(i+1)*h]}
      if(layout==='compare'){const side=e.side==='b'?'b':'a',col=eligible.filter(x=>(x.side==='b'?'b':'a')===side),j=col.indexOf(e),h=4.7/col.length,x=side==='b'?6.2:.7;r=[x,1.6+j*h,x+5.1,1.6+(j+1)*h]}
      if(layout==='cycle'){const a=-Math.PI/2+i*2*Math.PI/n,x=6+3.5*Math.cos(a),y=3.95+1.55*Math.sin(a),w=Math.min(2.4,12/Math.max(n,1));r=[x-w/2,y-.8,x+w/2,y+.8]}
      if(layout==='hero')r=i===0?[.7,1.6,7.5,6.3]:[8,1.6+(i-1)*4.7/Math.max(n-1,1),11.3,1.6+i*4.7/Math.max(n-1,1)];
      if(r)rects.set(e,r);
    });
    const tags=layout==='hero'?draw.filter(e=>e.t==='tag'&&!e.at):[];
    return draw.map(e=>{
      if(Array.isArray(e.at))return e;
      const tag=tags.indexOf(e),r=SLOTS[e.at]||cellRect(e.at)||rects.get(e)||(tag>=0?[8,1.6+tag*4.7/tags.length,11.3,1.6+(tag+1)*4.7/tags.length]:null);
      if(!r)return e;
      const w=r[2]-r[0]-.2,h=r[3]-r[1]-.2,out={...e,at:[(r[0]+r[2])/2,(r[1]+r[3])/2],slotBounds:r.slice()};
      const cap=(k,v)=>{out[k]=Number.isFinite(+e[k])?Math.min(+e[k],v):v};
      const hl=h-(e.label?.4:0),fig=isShape(e.t)&&!['box','circle','icon','path','graph'].includes(e.t);   // a figure scales to fit w and h, so its size may use the long side
      if(e.t!=='text'&&e.t!=='tag'){cap('size',Math.max(.3,fig?Math.max(w,hl):Math.min(w,hl)));if(fig||e.w!==undefined||e.t==='box'||e.t==='graph')cap('w',w);if(fig||e.h!==undefined||e.t==='box'||e.t==='graph')cap('h',fig?hl:h);if(e.r!==undefined||e.t==='circle')cap('r',Math.min(w,h)/2)}
      return out;
    });
  }
  const refRoot=v=>typeof v==='string'?v.split(/[.@]/)[0]:null;
  function crowding(prefix,draw,limit=8){
    const active=new Map();let seq=0;
    const apply=e=>{if(e.t==='erase'){active.delete(refRoot(e.target));return}if(annotation(e))return;active.set(e.id==null?'#'+seq++:String(e.id),e)};
    prefix.forEach(apply);const before=new Map(active);draw.forEach(apply);if(active.size<=limit)return null;
    const created=new Set(draw.filter(e=>!annotation(e)&&e.id!=null).map(e=>String(e.id))),needed=new Set();
    function visit(id){if(!id||needed.has(id)||created.has(id)||!before.has(id))return;needed.add(id);const e=before.get(id);[e.from,e.to,e.target].forEach(v=>visit(refRoot(v)))}
    draw.forEach(e=>[e.from,e.to,e.target].forEach(v=>visit(refRoot(v))));
    const retained=prefix.filter(e=>needed.has(String(e.id))&&before.get(String(e.id))===e||['move','arrayState','graphSecant','animate'].includes(e.t)&&needed.has(refRoot(e.target)));
    return retained.concat(draw);
  }

  /* Pure geometry estimator for server-side verification & nudging (matches engine.js 80px cell grid). */
  const CELL=80,FONT_PX={s:26,m:34,l:46,xl:64},CLAMP=(v,a,b)=>Math.min(b,Math.max(a,v));
  const pxAt=(a,def=[480,280])=>Array.isArray(a)&&a.length>=2&&Number.isFinite(+a[0])&&Number.isFinite(+a[1])?[CLAMP(+a[0],.2,11.8)*CELL,CLAMP(+a[1],.2,6.8)*CELL]:def;
  /* characters on the widest line of a shape label: engine.js wraps a long one onto two balanced lines when the box is tall enough */
  function labelChars(s,w,h){const words=s.split(' ');if(words.length<2||h<82||s.length*18+36<=w)return s.length;
    let best=s.length;for(let i=1;i<words.length;i++)best=Math.min(best,Math.max(words.slice(0,i).join(' ').length,words.slice(i).join(' ').length));return best}
  function estimateSceneBoxes(draw,centersIn=new Map(),idPrefix='el'){
    const centers=new Map(centersIn),out=[];
    draw.forEach((e,idx)=>{
      if(!e||typeof e!=='object'||!e.t)return;
      if(e.t==='highlight'||e.t==='erase'||e.t==='animate'||e.t==='zoom'||e.t==='arrayState'||e.t==='graphSecant')return;
      const eid=e.id!=null?String(e.id):`${idPrefix}_${idx}`;
      if(e.t==='move'){
        const targetId=refRoot(e.target),to=Array.isArray(e.to)?pxAt(e.to,null):null;
        if(targetId&&to)centers.set(targetId,to);
        return;
      }
      if(e.t==='arrow'||e.t==='line'){
        const a=Array.isArray(e.from)?pxAt(e.from):centers.get(refRoot(e.from))||pxAt(e.fromAt,[320,280]);
        const b=Array.isArray(e.to)?pxAt(e.to):centers.get(refRoot(e.to))||pxAt(e.toAt,[640,280]);
        const pts=[0,.25,.5,.75,1].map(u=>[a[0]+(b[0]-a[0])*u,a[1]+(b[1]-a[1])*u]);
        const minX=Math.min(a[0],b[0]),maxX=Math.max(a[0],b[0]),minY=Math.min(a[1],b[1]),maxY=Math.max(a[1],b[1]);
        const lbl=e.label?String(e.label).slice(0,40):'';
        const lw=lbl?lbl.length*15+16:0,mx=(a[0]+b[0])/2,my=(a[1]+b[1])/2-26;
        out.push({idx,id:eid,kind:e.t,bbox:[minX-4,minY-4,maxX+4,maxY+4],pts,labelBox:lbl?[mx-lw/2,my-16,mx+lw/2,my+16]:null,fontSize:lbl?28:0});
        return;
      }
      if(e.t==='tag'){
        const c=Array.isArray(e.at)?pxAt(e.at):centers.get(refRoot(e.to))||[480,220];
        const str=String(e.text||e.label||'').slice(0,24),w=Math.max(60,str.length*15+16);
        out.push({idx,id:eid,kind:'line',bbox:[c[0]-w/2,c[1]-20,c[0]+w/2,c[1]+20],pts:[c],fontSize:28});
        return;
      }
      const c=Array.isArray(e.at)?pxAt(e.at):[480,280];
      if(e.id!=null)centers.set(String(e.id),c);
      let w=160,h=120,fs=0,labelBox=null,isTitle=false;
      if(e.t==='text'){
        fs=FONT_PX[e.size]||FONT_PX.m;const s=String(e.text||'').slice(0,240);
        w=Math.min(900,Math.max(60,s.length*fs*0.56));
        const lines=Math.max(1,Math.ceil((s.length*fs*0.56)/900));
        h=lines*fs*1.25;isTitle=fs>=46&&c[1]<140;
      }else if(e.t==='box'){
        w=CLAMP(+e.w||2,.4,11)*CELL;h=CLAMP(+e.h||1.2,.4,6.5)*CELL;
        if(e.label)w=Math.max(w,Math.min(11*CELL,labelChars(String(e.label),w,h)*18+36));
        fs=w<150?30:34;
      }else if(e.t==='circle'){
        const r=CLAMP(+e.r||1,.3,3.5)*CELL;w=r*2;h=r*2;fs=28;
      }else if(e.t==='graph'){
        w=CLAMP(+e.w||(e.fn||e.points||e.curves?5:4),1.5,10)*CELL+50;
        h=CLAMP(+e.h||3,1.2,5.5)*CELL+46;
      }else if(e.t==='wave'){
        w=CLAMP(+e.w||4,1,10)*CELL;h=CLAMP(+e.amp||.5,.15,1.5)*CELL*2;
        if(e.label){const lw=String(e.label).length*15+16;labelBox=[c[0]-lw/2,c[1]+h/2+10,c[0]+lw/2,c[1]+h/2+42]}
      }else if(e.t==='mascot'){
        const s=CLAMP(+e.size||2,1.2,3)*CELL;w=s;h=s;
      }else if(e.t==='bubble'){
        const s=String(e.text||e.label||'').slice(0,70);w=Math.min(360,Math.max(120,s.length*15+40));h=80;fs=28;
      }else if(e.t==='array'){
        const n=Math.min(12,(Array.isArray(e.items)?e.items.length:0)||4),cw=Math.min(1,10.4/n)*CELL,ch=Math.min(.95*CELL,cw);w=n*cw;h=ch+(e.indices===false?10:38);fs=26;
      }else if(e.t==='list'){
        const n=Math.min(7,(Array.isArray(e.items)?e.items.length:0)||3);w=Math.min(860,n*120);h=.85*CELL;fs=28;
      }else if(e.t==='tree'){
        const n=Math.min(15,(Array.isArray(e.nodes)?e.nodes.filter(v=>v!=null).length:0)||5);w=Math.min(820,n*82);h=260;fs=24;
      }else if(e.t==='stack'){
        const n=Math.min(8,(Array.isArray(e.items)?e.items.length:0)||3);w=2.3*CELL;h=Math.min(4.8*CELL,n*.8*CELL);fs=28;
      }else if(e.t==='queue'){
        const n=Math.min(8,(Array.isArray(e.items)?e.items.length:0)||3);w=Math.min(9.6*CELL,n*1.2*CELL);h=1.2*CELL;fs=28;
      }else if(e.t==='net'){
        const R=CLAMP(+e.r||2.1,1,2.8)*CELL;w=R*3.2;h=R*2.2;fs=24;
      }else if(e.t==='code'){
        const lines=(Array.isArray(e.lines)?e.lines:[]).slice(0,9);
        const maxLen=Math.max(10,...lines.map(s=>String(s).length));
        w=maxLen*26*0.6+36;h=lines.length*36+22;fs=26;
      }else{
        const defSz=e.t==='icon'?2:(e.t==='flowchart'||e.t==='sequence')?4.4:(e.t==='formula'||e.t==='chemistry'||e.t==='organic')?3.8:3.2;
        const s=CLAMP(+e.size||defSz,.5,10)*CELL;
        w=e.w?CLAMP(+e.w,.4,11)*CELL:s;
        h=e.h?CLAMP(+e.h,.4,6.5)*CELL:s;
        if(e.t==='equation'||e.t==='formula'){
          const lines=(Array.isArray(e.lines)?e.lines:Array.isArray(e.rows)?e.rows:[e.text||e.label||'']).filter(Boolean);
          h=Math.max(h*0.7,lines.length*38+36);
        }
        if(e.label&&e.t!=='equation'&&e.t!=='formula'&&e.t!=='pill'){
          const lw=String(e.label).slice(0,40).length*15+16;
          labelBox=[c[0]-lw/2,c[1]+h/2+10,c[0]+lw/2,c[1]+h/2+42];
        }
      }
      out.push({idx,id:eid,kind:e.t,bbox:[c[0]-w/2,c[1]-h/2,c[0]+w/2,c[1]+h/2],labelBox,fontSize:fs,title:isTitle});
    });
    return{boxes:out,centers};
  }
  function repairGeometry(draw,layoutName='free',priorDraws=[]){
    const arranged=arrange(draw,LAYOUTS.has(layoutName)?layoutName:'free');
    const prior=estimateSceneBoxes(priorDraws,new Map(),'prev');
    const current=estimateSceneBoxes(arranged,prior.centers,'cur');
    const res=nudgeScene(current.boxes,{earlier:prior.boxes});
    const moveMap=new Map(res.moves.map(m=>[m.id,m]));
    const updated=arranged.map((e,idx)=>{
      const eid=e&&e.id!=null?String(e.id):`cur_${idx}`;
      const m=moveMap.get(eid);
      if(!m||(!m.dx&&!m.dy))return e;
      const next={...e};
      if(Array.isArray(next.at)&&next.at.length>=2){
        next.at=[Math.round(CLAMP(+next.at[0]+m.dx/CELL,0.6,11.4)*100)/100,Math.round(CLAMP(+next.at[1]+m.dy/CELL,0.7,6.4)*100)/100];
      }
      return next;
    });
    const bad=i=>i.type==='overlap'||i.type==='out-of-bounds';
    const probs=d=>checkScene(estimateSceneBoxes(d,prior.centers,'cur').boxes,{earlier:prior.boxes}).filter(bad);
    /* Local fix before any model repair: per remaining problem, try shrinking the later element a step, then moving it to the nearest
     * free spot below the title row; keep a change only if the problem count drops. ponytail: no tag-side flip (the estimator has no side), add if tags still collide. */
    let out=updated,cur=probs(out),fixed=0;
    const idOf=(e,k)=>e&&e.id!=null?String(e.id):`cur_${k}`;
    for(const id of [...new Set(cur.map(i=>i.a))]){
      const k=out.findIndex((e,j)=>idOf(e,j)===id),e=out[k];if(k<0||!e||!Array.isArray(e.at))continue;
      const shrunk={...e};let ch=false;
      for(const [key,min] of [['size',.8],['w',1],['h',.8],['r',.5]])if(+e[key]>min){shrunk[key]=Math.max(min,Math.round(e[key]*.8*100)/100);ch=true}
      if(e.t==='text'&&e.size==='l'){shrunk.size='m';ch=true}
      const cands=ch?[shrunk]:[];
      const box=estimateSceneBoxes([e],new Map(),'x').boxes[0],hh=box?(box.bbox[3]-box.bbox[1])/2/CELL:.5;
      const spots=[];for(let x=1;x<=11;x+=.5)for(let y=1+hh+.1;y<=6.5;y+=.5)spots.push([x,y]);
      spots.sort((p,q)=>Math.hypot(p[0]-e.at[0],p[1]-e.at[1])-Math.hypot(q[0]-e.at[0],q[1]-e.at[1]));
      for(const at of spots.slice(0,60))cands.push({...(ch?shrunk:e),at});
      for(const c of cands){const t=out.slice();t[k]=c;const n=probs(t);if(n.length<cur.length){out=t;cur=n;fixed++;break}}}
    return{draw:out,nudged:res.moves.length,issues:res.issues,remainingErrors:cur,localFixed:fixed};
  }
  return{CONFIG,checkScene,nudgeScene,separate,frameScene,LAYOUTS,SLOTS,cellRect,arrange,crowding,annotation,estimateSceneBoxes,repairGeometry}})();
const checkScene=Layout.checkScene;
if(typeof module!=='undefined')module.exports=Layout;

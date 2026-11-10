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
  const isLine=k=>k==='arrow'||k==='line',isShape=k=>k==='box'||k==='circle'||k==='icon'||k==='path'||k==='graph';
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
    if(x.k==='shape'&&y.k==='shape'&&!isDS(x.e.kind)&&!isDS(y.e.kind)&&(inside(a,b)||inside(b,a)))return null;          // a shape nested in another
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
  return{CONFIG,checkScene,nudgeScene,separate,frameScene}})();
const checkScene=Layout.checkScene;
if(typeof module!=='undefined')module.exports=Layout;

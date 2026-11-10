/* Pure metrics shared by the offline browser runner and Node tests. */
const LessonMetrics=(()=>{
  const commands=new Set(['text','tag','bubble','highlight','erase','animate','zoom','move','arrow','line','arrayState','graphSecant']);
  function kind(e){if(e.t==='icon')return 'icon:'+e.name;if(e.t==='group')return 'group:'+JSON.stringify((e.parts||[]).map(({n,...p})=>p));return e.t}
  function diversity(scenes){const kinds=new Set(),main=new Map();let icons=0,groups=0;
    for(const sc of scenes){const figures=sc.draw.filter(e=>!commands.has(e.t));for(const e of figures){kinds.add(kind(e));if(e.t==='group')groups++}
      if(figures[0]){const k=kind(figures[0]);main.set(k,(main.get(k)||0)+1);if(figures[0].t==='icon')icons++}}
    return{distinctFigureKinds:kinds.size,iconMainSceneShare:scenes.length?icons/scenes.length:0,groupFigures:groups,maxScenesSharingMainKind:Math.max(0,...main.values())}}
  function edgeDistance(p,e){const r=e.bbox,cx=(r[0]+r[2])/2,cy=(r[1]+r[3])/2,rx=(r[2]-r[0])/2,ry=(r[3]-r[1])/2;
    if((e.kind==='circle'||e.kind==='ellipse')&&rx>0&&ry>0){const dx=p[0]-cx,dy=p[1]-cy,k=Math.hypot(dx/rx,dy/ry);return k?Math.hypot(dx,dy)*Math.abs(1-1/k):Math.min(rx,ry)}
    const dx=Math.max(r[0]-p[0],0,p[0]-r[2]),dy=Math.max(r[1]-p[1],0,p[1]-r[3]);return dx||dy?Math.hypot(dx,dy):Math.min(p[0]-r[0],r[2]-p[0],p[1]-r[1],r[3]-p[1])}
  function counts(all,issues,stats={}){const shapes=all.filter(e=>!commands.has(e.kind)&&e.bbox),arrows=all.filter(e=>e.kind==='arrow'&&e.pts?.length);let farArrowEnds=0;
    for(const e of arrows)for(const p of [e.pts[0],e.pts.at(-1)])if(Math.min(...shapes.map(s=>edgeDistance(p,s)))>24)farArrowEnds++;
    const outside=e=>[e.bbox,e.labelBox].filter(Boolean).some(r=>r[0]<56||r[1]<56||r[2]>904||r[3]>504);
    return{outsideSafeArea:all.filter(outside).length,outsideBoard:issues.filter(x=>x.type==='out-of-bounds').length,overlappingPairs:issues.filter(x=>x.type==='overlap').length,farArrowEnds,smallText:issues.filter(x=>x.type==='small-text').length,droppedElements:stats.dropped||0,layoutFailures:stats.layoutFailures||0,erasedForSpace:stats.erased||0}}
  return{diversity,counts,edgeDistance};
})();
if(typeof module!=='undefined')module.exports=LessonMetrics;

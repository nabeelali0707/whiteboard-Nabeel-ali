/* Layout verification at runtime (the checker itself is the pure src/layout.js).
 *   preflight(i)  clear:true scenes: draw the scene invisibly, measure, nudge (tier 1), then play from the corrected data
 *   afterScene(i) every scene, once drawn: check again, log, debug overlay, and ask the model for a patch if still broken (tier 2)
 * Tier 2 runs at most once per scene and never blocks playback: it patches the scene data, so replays and the library get the fix.
 * Not checked here: timing (cue handles narration sync). ?debug=1 draws every box and flags issues in red. */
const DEBUG=new URLSearchParams(location.search).get('debug')==='1'||new URLSearchParams(location.search).get('debug')==='layout';
let lidN=0;
const metaOf=E=>({id:E.lid||(E.lid='e'+(++lidN)),kind:E.kind,bbox:E.bbox,labelBox:E.labelBox,fontSize:E.fontSize,pts:E.pts,scene:E.scene,E});
function layoutIssues(i){const all=S.els.filter(e=>e.bbox).map(metaOf),cur=all.filter(m=>m.scene===i),earlier=all.filter(m=>m.scene!==i);
  return{cur,earlier,issues:Layout.checkScene(cur,{earlier})}}
const fmtIssue=(x,cur,earlier)=>{const name=id=>{const m=cur.concat(earlier).find(e=>e.id===id);return m?m.kind+(m.E.src&&m.E.src.label?'('+String(m.E.src.label).slice(0,10)+')':m.E.src&&m.E.src.text?'('+String(m.E.src.text).slice(0,10)+')':''):id};
  return x.type+' '+name(x.a)+(x.b?'~'+name(x.b):'')+(x.area?' '+x.area+'px²':'')+(x.dx||x.dy?' move '+Math.round(x.dx)+','+Math.round(x.dy):'')+(x.fontSize?' '+x.fontSize+'px':'')};

/* debug overlay */
function clearDebug(){const g=$('dbg');if(g)g.replaceChildren()}
function drawDebug(issues){if(!DEBUG)return;let g=$('dbg');if(!g){g=svgEl('g',{id:'dbg','pointer-events':'none'});board.appendChild(g)}g.replaceChildren();
  const rect=(r,stroke,w,dash)=>r&&g.appendChild(svgEl('rect',{x:f1(r[0]),y:f1(r[1]),width:f1(r[2]-r[0]),height:f1(r[3]-r[1]),fill:'none',stroke,'stroke-width':w,...(dash?{'stroke-dasharray':dash}:{})}));
  for(const E of S.els){rect(E.bbox,'#2f7cf6',1.5);rect(E.labelBox,'#1f9254',1.5,'5 4')}
  const bad=new Set(issues.flatMap(x=>[x.a,x.b]));
  for(const E of S.els)if(bad.has(E.lid)){rect(E.bbox,'#e0232a',4);rect(E.labelBox,'#e0232a',4,'5 4')}
  issues.forEach((x,k)=>{const E=S.els.find(e=>e.lid===x.a);if(!E||!E.bbox)return;const t=svgEl('text',{x:f1(E.bbox[0]),y:f1(Math.max(14,E.bbox[1]-4)),fill:'#e0232a','font-size':14,'font-family':'monospace','font-weight':'700'});
    t.textContent=x.type+(x.b?' vs '+x.b:'');g.appendChild(t)})}

/* tier 1 on the data: move an element's coordinates by what the checker asks, on top of where the engine already settled it */
function shiftSrc(src,dx,dy){const mv=p=>Array.isArray(p)&&p.length>=2?[f1(p[0]+dx/CELL),f1(p[1]+dy/CELL)]:p;
  if(src.at)src.at=mv(src.at);if(src.from)src.from=mv(src.from);if(src.to)src.to=mv(src.to)}
function nudgeData(sc,cur,earlier){const r=Layout.nudgeScene(cur.map(({E,...m})=>m),{earlier:(earlier||[]).map(({E,...m})=>m)});let n=0;
  for(const m of r.moves){const E=(cur.find(c=>c.id===m.id)||{}).E;if(!E||!E.src)continue;shiftSrc(E.src,(E.dx||0)+m.dx,(E.dy||0)+m.dy);n++}
  return n}

/* framing: scale a scene's coordinates and sizes about a point. Only a board that stands alone is framed: when the next scene builds on it
 * (clear:false) the empty space is not empty, it is reserved for what comes next. Saved lessons keep the scaled data; a second pass finds nothing to zoom. */
const SIZE_DEF={box:{w:2,h:1.2},circle:{r:1},icon:{size:2},path:{size:2},graph:{w:4,h:3},wave:{w:4,amp:.5},mascot:{size:2}};
function scaleScene(sc,f){const P=p=>Array.isArray(p)&&p.length>=2&&isFinite(p[0])&&isFinite(p[1])?[f1((f.to[0]+(p[0]*CELL-f.from[0])*f.s)/CELL),f1((f.to[1]+(p[1]*CELL-f.from[1])*f.s)/CELL)]:p;
  for(const el of sc.draw){if(isTitle(el))continue;if(el.at)el.at=P(el.at);if(el.from)el.from=P(el.from);if(el.to)el.to=P(el.to);
    const def=SIZE_DEF[el.t];if(def)for(const k in def)el[k]=f1((isFinite(+el[k])&&el[k]!==null&&el[k]!==''?+el[k]:def[k])*f.s)}}
function frameData(i,cur){const sc=S.scenes[i],nx=S.scenes[i+1];if(sc.framed||!sc.clear||sc.layout||sc.placed)return false;
  if(nx?(!nx.clear&&nx.inserted===sc.inserted):S.streaming)return false;   // the next scene adds to this board, or is not written yet
  sc.framed=true;const f=Layout.frameScene(cur.map(m=>({kind:m.kind,bbox:m.bbox,labelBox:m.labelBox,title:!!(m.E.src&&isTitle(m.E.src))})));
  if(!f)return false;sc.frame=f;scaleScene(sc,f);log('frame',i,'drawing scaled x'+f.s+' to fill the board');return true}

/* draw a scene invisibly on top of the board as it will be (nothing is wiped, nothing shows), measure, then put everything back */
async function dryRun(i,tok){const sc=S.scenes[i],keep={items:items.slice(),ids:new Map(S.ids),els:S.els.slice(),nodes:layer.childNodes.length,defs:defs.childNodes.length};
  S.drawScene=i;S.dry=true;
  try{for(const el of sc.draw){if(tok!==S.token)return null;await drawEl(el,tok,true)}return layoutIssues(i)}
  finally{S.dry=false;while(layer.childNodes.length>keep.nodes)layer.lastChild.remove();while(defs.childNodes.length>keep.defs)defs.lastChild.remove();
    items=keep.items;S.ids=keep.ids;S.els=keep.els}}
/* before a scene is first drawn: frame it, dry-run it, nudge what still collides (tier 1) */
async function preflight(i,tok){const sc=S.scenes[i];if(!sc||sc.checked)return;const cleared=crowdScene(i);if(cleared)clearNow();sc.checked=true;
  let r=await dryRun(i,tok);if(!r)return;
  if(frameData(i,r.cur)){r=await dryRun(i,tok);if(!r)return}
  const{issues,cur,earlier}=r;
  sc.lcheck={before:issues.length,after:issues.length,issues:issues.map(x=>fmtIssue(x,cur,earlier))};
  if(issues.some(x=>x.dx||x.dy)){const n=nudgeData(sc,cur,earlier);if(n)log('tier1',i,n+' element(s) nudged')}}
const log=(what,i,msg)=>console.info('[layout] scene '+(i+1)+' '+what+(msg?': '+msg:''));

/* after the scene is on the board */
function afterScene(i){const sc=S.scenes[i];if(!sc)return;const{issues,cur,earlier}=layoutIssues(i);
  const was=sc.lcheck&&sc.lcheck.before;sc.lcheck={before:was==null?issues.length:was,after:issues.length,issues:issues.map(x=>fmtIssue(x,cur,earlier))};
  log(issues.length?'issues':'ok',i,issues.length?sc.lcheck.issues.join(' | '):'');drawDebug(issues);
  if(issues.length&&!sc.repaired)repairScene(i,issues,cur,earlier)}

/* tier 2: ask the model to fix only the offending elements. Fire and forget; the patch lands in the scene data. */
const REPAIR_SPEC='You fix layout problems on a whiteboard lesson. Reply with ONLY JSON lines, one per element you change: {"index":N,"element":{...}} where element is the corrected version of that element, same format as before. Keep t, text, label, name, color, cue, id and animation; keep every string at/from/to/target reference unchanged; change only positions (at, from, to) and sizes (w, h, r, size). The board is 12 columns by 7 rows in cells, keep everything between 0.7 and 11.3 horizontally and 0.7 and 6.3 vertically. Do not touch elements you were not given.';
async function repairScene(i,issues,cur,earlier){const sc=S.scenes[i];if(sc.repaired||S.curated||S.llm==='demo')return;sc.repaired=true;sc.lcheck=sc.lcheck||{};
  const byId=new Map(cur.concat(earlier).map(m=>[m.id,m])),probs=[];
  for(const x of issues){const m=byId.get(x.a);if(!m||!m.E.src||m.scene!==i)continue;const idx=sc.draw.indexOf(m.E.src);if(idx<0)continue;
    const hint=x.type==='overlap'||x.type==='too-close'?'overlaps or crowds '+(byId.get(x.b)?byId.get(x.b).kind:'another element')+'; move it about '+f1(Math.abs(x.dx)/CELL)+' cells '+(x.dx<0?'left':x.dx>0?'right':'')+(x.dy<0?' up':x.dy>0?' down':''):
      x.type==='out-of-bounds'?'runs off the board; move it about '+f1(Math.hypot(x.dx,x.dy)/CELL)+' cells back in':'text is too small; use a larger size';
    probs.push({index:idx,element:sc.draw[idx],problem:hint})}
  if(!probs.length)return;
  try{const sample=await getSample();if(!sample)return;let text='';
    await sample(REPAIR_SPEC+'\n\nSCENE SAYS: "'+sc.say+'"\nELEMENTS WITH PROBLEMS:\n'+JSON.stringify(probs)+'\nOTHER ELEMENTS IN THE SCENE (do not move):\n'+JSON.stringify(sc.draw.filter((_,k)=>!probs.some(p=>p.index===k))),
      {modelTier:'quick',cache:false,onText:r=>{text=r.text}});
    let fixed=0;for(const o of makeExtractor()(text)){const k=o&&+o.index;if(Number.isInteger(k)&&sc.draw[k]&&probs.some(p=>p.index===k)&&o.element&&typeof o.element==='object'&&o.element.t===sc.draw[k].t){const old=sc.draw[k],next={...old};for(const key of ['at','from','to','w','h','r','size'])if(typeof old[key]!=='string'&&o.element[key]!==undefined)next[key]=o.element[key];sc.draw[k]=next;fixed++}}
    sc.checked=false;sc.lcheck.repairedBy=fixed;log('tier2',i,fixed+' element(s) replaced by the model, applied on the next play')
  }catch(e){log('tier2',i,'skipped ('+((e&&(e.code||e.message))||'error')+')')}}

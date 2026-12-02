/* Scene lint: every scene is checked the moment it streams in, before anything is drawn. Pure functions, no DOM, no model calls
 * (the caller decides what to do with the result), runs in the browser and in Node.
 *   lintScene(scene, known)  -> {draw, issues, removed, moved, renamed}
 *   knownAfter(draws)        -> Map of the ids (and their named parts) on the board after these elements, for the next scene's `known`
 * Cheap repairs are made on the spot and reported: ids that contain "." or "@" (they could never be referenced) are renamed, connectors and
 * tags that come before the figure they point at are moved after it. What cannot be repaired (unknown element types, figures with no valid
 * parts, graphs whose function does not parse, arrows to nothing) is removed so the rest of the scene still plays, and listed as an error,
 * so the caller can regenerate THAT scene only (regenScene in smart.js). Warnings (long labels, unknown icon names the picker will map,
 * crowded scenes) never block anything. Mirrors what buildEl/normScene accept; keep TYPES in sync with them and with CORE in generate.js. */
const Lint=(function(){
  const F=typeof Figures!=='undefined'?Figures:require('./figures.js');
  const CMD=new Set(['arrow','line','highlight','erase','animate','zoom','move','arrayState','graphSecant','tag','bubble']);   // they point at figures, they are not figures
  const BASE=['text','box','circle','icon','path','graph','wave','mascot','array','list','tree','stack','queue','net','code'];
  const TYPES=new Set([...BASE,...CMD,...F.kinds]);
  const REFS={arrow:['from','to'],line:['from','to'],tag:['to'],bubble:['to'],highlight:['target'],erase:['target'],animate:['target'],zoom:['target'],move:['target','to'],arrayState:['target'],graphSecant:['target']};
  const CURVES=new Set(['line','sine','parabola','square','exp','decay','step','bell','sigmoid']);
  const SLOT=new Set(['title','left','center','right','tl','tc','tr','bl','bc','br','full']);
  const root=r=>typeof r==='string'?r.split(/[.@]/)[0]:null;
  const words=s=>String(s||'').trim().split(/\s+/).filter(Boolean).length;
  const icons=()=>typeof ICONS!=='undefined'?ICONS:null, anchorsOf=()=>typeof ICON_ANCHORS!=='undefined'?ICON_ANCHORS:{};

  /* the named parts an element offers: a Set, or null when any part name is accepted (data structures, graphs) */
  function partsOf(e){
    if(e.t==='icon'){const a=anchorsOf()[e.name];return new Set(a?Object.keys(a):[])}
    if(e.t==='group'||(F.kinds.has(e.t))){const c=F.compile(e);return new Set(c?Object.keys(c.anchors):[])}
    if(e.t==='graph')return new Set(['origin','curve',...Array.from({length:8},(_,i)=>'v'+(i+1)),...Array.from({length:16},(_,i)=>'p'+(i+1))]);
    return /^(array|list|tree|stack|queue|net)$/.test(e.t)?null:new Set()}
  function declare(known,e){if(!e||typeof e!=='object')return;
    if(e.t==='erase'){const r=root(e.target);if(r!=null&&!String(e.target).includes('.'))known.delete(r);return}
    if(CMD.has(e.t)||e.id==null||e.id==='')return;known.set(String(e.id),partsOf(e))}
  function knownAfter(draws,start){const known=new Map(start||[]);for(const e of draws||[])declare(known,e);return known}

  /* 'ok' | 'bad' (not a string) | 'id' (no such figure) | 'part' (figure exists, part does not) */
  function resolve(ref,known){if(typeof ref!=='string'||!ref)return'bad';
    const at=/^(.+)@(?:0|1|0?\.\d+|1\.0*)$/.exec(ref);if(at)return known.has(at[1])?'ok':'id';
    const dot=ref.lastIndexOf('.');if(dot<1)return known.has(ref)?'ok':'id';
    const id=ref.slice(0,dot),part=ref.slice(dot+1);if(!known.has(id))return'id';
    const parts=known.get(id);return parts===null||parts.has(part)?'ok':'part'}

  function lintScene(sc,knownIn,termsIn){
    const issues=[],removed=[],note=(sev,code,index,msg)=>issues.push({sev,code,index,msg});
    let draw=(Array.isArray(sc&&sc.draw)?sc.draw:[]).map(e=>e&&typeof e==='object'?{...e}:e),renamed=0,moved=0;
    // 1. ids that could never be referenced: rename them everywhere (a dot splits id from part, @ is a graph position)
    const rename=new Map();
    for(const e of draw){if(e&&typeof e.id==='string'&&/[.@\s]/.test(e.id)){const n=e.id.replace(/[.@\s]+/g,'_');rename.set(e.id,n);e.id=n;renamed++}}
    if(rename.size)for(const e of draw){if(!e||typeof e!=='object')continue;for(const k of REFS[e.t]||[]){const v=e[k];if(typeof v!=='string')continue;
      for(const[from,to]of rename){if(v===from||v.startsWith(from+'.')||v.startsWith(from+'@'))e[k]=to+v.slice(from.length)}}}
    const orig=new Map(draw.map((e,i)=>[e,i]));   // issues always name the element's position as the model wrote it
    // 2. element-level validity
    const keep=[];
    draw.forEach((e,i)=>{
      if(!e||typeof e!=='object'||typeof e.t!=='string'){removed.push({index:i,el:e,why:'not an element'});note('error','not-element',i,'not an element');return}
      if(!TYPES.has(e.t)){removed.push({index:i,el:e,why:'unknown type '+e.t});note('error','unknown-type',i,'unknown element type "'+String(e.t).slice(0,20)+'"');return}
      if(F.kinds.has(e.t)&&!F.compile(e)){removed.push({index:i,el:e,why:'no valid parts'});note('error','bad-figure',i,e.t+' has no valid parts');return}
      if(e.t==='graph'&&(e.fn!=null||e.points!=null||e.curves!=null||e.vectors!=null)&&!F.graph(e)){removed.push({index:i,el:e,why:'graph does not parse'});note('error','bad-graph',i,'graph function or points are not valid');return}
      if(e.t==='graph'&&e.curve!=null&&e.fn==null&&e.points==null&&e.curves==null&&!CURVES.has(e.curve))note('warn','unknown-curve',i,'curve "'+String(e.curve).slice(0,12)+'" falls back to a line');
      if((e.t==='text'||e.t==='tag'||e.t==='bubble')&&!String(e.text||e.label||'').trim()){removed.push({index:i,el:e,why:'no text'});note('error','empty-text',i,e.t+' has no text');return}
      if(e.t==='icon'){const I=icons();if(!e.name){removed.push({index:i,el:e,why:'icon without name'});note('error','no-icon-name',i,'icon has no name');return}
        if(I&&!I[String(e.name)])note('warn','unknown-icon',i,'icon "'+String(e.name).slice(0,20)+'" does not exist; the nearest one is picked')}
      if(e.t==='path'&&!e.d){removed.push({index:i,el:e,why:'path without d'});note('error','no-path',i,'path has no d');return}
      if(typeof e.at==='string'&&!SLOT.has(e.at)&&!/^[A-Za-z0-9_-]+(\.[A-Za-z0-9_-]+)?$/.test(e.at))note('warn','bad-at',i,'at "'+e.at.slice(0,12)+'" is not a slot or coordinate');
      const label=e.label!=null?e.label:e.t==='tag'?e.text:null;
      if(label!=null&&words(label)>(e.t==='text'?8:4))note('warn','long-label',i,'"'+String(label).slice(0,24)+'" is longer than the label limit');
      keep.push(e)});
    draw=keep;
    // 3. forward references inside the scene: a connector before its figure is moved after it
    const declaredAt=()=>{const m=new Map();draw.forEach((e,i)=>{if(!CMD.has(e.t)&&e.id!=null&&e.id!=='')m.set(String(e.id),i)});return m};
    for(let pass=0;pass<draw.length+1;pass++){const at=declaredAt();let changed=false;
      for(let i=0;i<draw.length&&!changed;i++){const e=draw[i];if(!CMD.has(e.t))continue;
        let after=-1;for(const k of REFS[e.t]||[]){const r=root(e[k]);if(r&&at.has(r)&&at.get(r)>i)after=Math.max(after,at.get(r))}
        if(after>i){draw.splice(after+1,0,e);draw.splice(i,1);moved++;changed=true}}
      if(!changed)break}
    // 4. every reference must resolve against the board so far (earlier scenes of the chain, then this scene in draw order)
    const known=new Map(knownIn||[]),out=[],seen=new Set();
    draw.forEach(e=>{const i=orig.get(e);
      if(!CMD.has(e.t)&&e.id!=null&&e.id!==''){if(seen.has(String(e.id)))note('warn','duplicate-id',i,'id "'+String(e.id).slice(0,20)+'" is used twice in one scene; the later one replaces the earlier');seen.add(String(e.id))}
      let bad=null;
      for(const k of REFS[e.t]||[]){const v=e[k];if(v===undefined||Array.isArray(v)||typeof v==='number')continue;
        // a slot name is a position, not a reference (move.to, tag.at style)
        if(typeof v==='string'&&(k==='to'&&(e.t==='move'||e.t==='arrow'||e.t==='line')&&SLOT.has(v)&&!known.has(v)))continue;
        const r=resolve(v,known);
        if(r==='ok')continue;
        const coords=e.t==='arrow'||e.t==='line'?e[k==='from'?'fromAt':'toAt']:e.t==='tag'||e.t==='bubble'?e.at:null;
        if((e.t==='tag'||e.t==='bubble')&&k==='to'&&Array.isArray(coords))continue;   // the engine falls back to the coordinates
        if((e.t==='arrow'||e.t==='line')&&Array.isArray(coords))continue;
        bad={k,r,v};break}
      if(bad&&(e.t==='erase'||e.t==='animate')){note('warn','stale-target',i,e.t+' of "'+String(bad.v).slice(0,24)+'" does nothing; it is not on the board');return}   // harmless: dropped, no rewrite needed
      if(bad){removed.push({index:i,el:e,why:'dangling '+bad.k+' "'+String(bad.v).slice(0,24)+'"'});
        note('error',bad.r==='part'?'dangling-part':'dangling-ref',i,e.t+' '+bad.k+' "'+String(bad.v).slice(0,24)+'" '+(bad.r==='part'?'names a part the figure does not have':'points at nothing on the board'));return}
      declare(known,e);out.push(e)});
    if(out.length>6)note('warn','crowded-scene',-1,out.length+' elements in one scene; aim for 1 to 4');
    // 5. narration coverage: a key term spoken in `say` should show up somewhere on the board (warn only, never triggers a repair)
    const terms=Array.isArray(termsIn)?termsIn:[],say=String(sc&&sc.say||'').toLowerCase();
    if(terms.length&&say){const ink=[],grab=(v,k)=>{if(typeof v==='string'){if(!/^(id|t|at|to|from|target|d|fn|curve|name)$/.test(k))ink.push(v.toLowerCase())}else if(v&&typeof v==='object')for(const kk in v)grab(v[kk],kk)};
      grab(out,'');const board=ink.join(' ');
      for(const t of terms){const w=String(t||'').trim().toLowerCase();if(!w)continue;
        const said=new RegExp('(?<![\\p{L}\\p{N}])'+w.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(?![\\p{L}\\p{N}])','u').test(say);   // unicode-aware, so Hindi/Arabic/Urdu work too
        const head=w.split(/\s+/).find(x=>x.length>2)||w;
        if(said&&!board.includes(w)&&!board.includes(head))note('warn','uncovered_term',-1,'"'+w.slice(0,24)+'" is spoken but not on the board')}}
    const original=Array.isArray(sc&&sc.draw)?sc.draw:[];
    if(original.length&&removed.length&&!out.length)note('error','nothing-drawn',-1,'nothing valid is left in this scene');
    return{draw:out,issues,removed,moved,renamed}}

  const errors=r=>r.issues.filter(i=>i.sev==='error');
  /* a short sentence for the model when a scene is regenerated: only the facts it needs to fix */
  const describe=r=>r.issues.filter(i=>i.sev==='error').map(i=>'element '+(i.index+1)+': '+i.msg).slice(0,6);
  return{TYPES,CMD,lintScene,knownAfter,resolve,errors,describe}})();
if(typeof module!=='undefined')module.exports=Lint;

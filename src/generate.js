/* ---------- prompt: shared grammar plus topic-specific tools ---------- */
const CORE=`You teach through drawings on a whiteboard. Return ONLY JSON objects, one per line, no markdown. First line: {"title":"short title","lang":"en"}. Then scenes: {"say":"spoken explanation","clear":true,"layout":"hero","draw":[...],"pause":2}.
SCENES: 12 to 18 short beats unless a lesson plan is supplied. Hook curiosity, build one idea at a time, recap. Say 8 to 25 words per scene; define terms before using them. Use 1 to 4 elements per scene. An optional cue copies a phrase in say and starts that element when spoken. Pause 0 to 4 seconds after a key step. Labels up to 3 words, titles up to 6; use the lesson language throughout.
Keep one concrete system or worked example across several beats with clear:false; clear:true starts a new board. Keep at most 8 figures visible. Animate a meaningful change, not ornamental motion. Reuse ids to replace a figure; move changes its position; highlight signals a part being explained. Use the same words and colours for the same actors.
FIGURES: use an icon only when it is exactly the object discussed; otherwise draw a group. Never substitute a loosely related icon or an empty box for a real object. Vary the main figure and layout; avoid using one figure kind as the main figure in more than 3 scenes, except a deliberately retained worked example. Every drawing must explain the narration.
PLACEMENT: let the renderer place and size figures. at may be title, left, center, right, tl, tc, tr, bl, bc, br, full. size/w/h/r are upper bounds in cells. Or omit at and use scene layout: row (wrap after 4), column, compare (figure side:a or side:b), cycle (clockwise), hero (main figure plus tags), free. Explicit coordinates [x,y] remain supported on a 12 by 7 board in layout:free; aim within x 0.7..11.3 and y 0.7..6.3.
CONNECTIONS: give figures unique ids (no dots or @); draw them before connectors. arrow/line from and to accept ids, id.part, or coordinates. The renderer places ends on shape edges; fromSide/toSide may be left/right/top/bottom. Arrow side:left/right controls its LABEL; compare figure side:a/b chooses its COLUMN. Missing targets are skipped. Tags point into named parts. References only address figures on the current board.
ELEMENTS (optional id, color, cue; colours ink, blue, red, green, orange, purple):
{"t":"text","text":"How it works","at":"title","size":"xl"} size s|m|l|xl; align left|center; underline optional.
{"t":"box","at":"left","w":3,"h":1.5,"round":true,"label":"Stage"} and {"t":"circle","at":"right","r":1,"label":"Set"}; containers, not substitutes for objects.
{"t":"ellipse","rx":1.5,"ry":1,"label":"Region"}; poly uses pts:[[0,90],[50,10],[100,90]] in local 0..100 or sides:5,r:1. Shapes diamond, cylinder, cloud, star take size, label, fill and at too.
{"t":"icon","name":"cell","at":"center","size":3,"id":"cell1","label":"Cell"} optional anim:spin|bob|pulse. Available names and named parts: ICON_LIST
{"t":"group","id":"v","at":"center","size":3,"label":"Volcano","parts":[{"n":"cone","s":"poly","pts":[[8,92],[40,30],[60,30],[92,92]],"c":"ink","fill":true},{"n":"vent","s":"line","from":[50,78],"to":[50,30],"c":"red"}]} Custom local 0..100 drawing, at most 24 parts. Named parts become id.part targets.
Group s:path (d, uppercase M L C Q A Z H V, at most 12 segments), line(from,to), poly(pts), rect(at,w,h), circle(at,r), ellipse(at,rx,ry), text(at,text,size; 12 characters). c is a palette colour; fill:true is a light tint. All geometry stays within 0..100.
{"t":"arrow","from":"a","to":"b","label":"causes","flow":true} line is the same without a head; curve optional; dash or flow makes a dashed connection.
{"t":"tag","text":"Vent","to":"v.vent"} optional at; renderer finds room for the label.
{"t":"highlight","target":"v.vent","pulse":true} rings a figure or part. {"t":"erase","target":"v.vent"} removes it; {"t":"animate","target":"v","anim":"pulse"} starts spin|bob|pulse|flash.
{"t":"move","target":"v","to":"right","ms":1500} moves to a slot, coordinate, or another figure/part; duration 600..4000ms. {"t":"zoom","target":"v.vent","k":1.6} briefly focuses the camera.
{"t":"path","d":["M10 90 L50 10 L90 90 Z"],"size":2} is supported for simple legacy drawings; prefer group for new custom figures.
{"t":"wave","w":4,"amp":0.5,"cycles":6,"label":"Light","arrow":true} more cycles means shorter wavelength; use for physical waves, not quantitative plots.`.replace('ICON_LIST',ICON_NAMES);
const SPEC=CORE;
const DS_SPEC=`DATA STRUCTURE ELEMENTS (for computer science: draw these, do not assemble boxes by hand):
{"t":"array","at":[6,2.5],"items":[2,5,8,12,16,23,38],"hl":[3],"ptr":{"lo":0,"mid":3,"hi":6},"id":"arr"}  (a row of cells with values and index numbers; up to 12 items, 7 or fewer fit comfortably; hl = indices coloured orange; ptr = named pointers drawn under the cells, name: index; indices:false hides the index row. An array of n items is about n cells wide: centre it at x=6, and leave 2 cells of space below it for the pointers)
{"t":"arrayState","target":"arr","range":[4,6],"probe":5,"cue":"new middle"}  (on a retained array with stable values, animates the shaded inclusive range and outline at the optional probe. Use 0-based indices. Use "found":true to turn the outline green when the target matches.)
{"t":"list","at":[6,2.5],"items":["A","B","C","D"],"hl":[1],"ptr":{"head":0},"double":false}  (a linked list: nodes joined by arrows that end in null; up to 6 nodes, centred at x=6; ptr labels sit above the nodes; double:true draws two-way arrows; null:false drops the null)
{"t":"tree","at":[6,3.5],"nodes":[8,3,10,1,6,null,14],"hl":[1]}  (a binary tree from a level-order list, null = no node, up to 15 nodes and 4 levels; hl = positions in that list)
{"t":"stack","at":[3,3.5],"items":["a","b","c"],"hl":[2]}  and  {"t":"queue","at":[6,3.5],"items":[4,7,9]}  (items[0] is the bottom of the stack or the front of the queue; top, front and rear are labelled for you)
{"t":"net","at":[6,3.5],"nodes":["A","B","C","D"],"edges":[["A","B",4],["A","C"],["B","D"]],"directed":false,"hl":["A"],"r":2}  (a graph with the nodes on a circle; edges are [from,to,optional weight]; hl = node names coloured orange; r = radius in cells, 1 to 2.8)
{"t":"code","at":[6,3.5],"lines":["lo, hi = 0, n-1","while lo <= hi:","  mid = (lo+hi)//2"],"mark":2}  (up to 9 short lines of code in a code font, at most 34 characters each; mark = the line you are talking about, 0-based)
To show an algorithm running, give the structure an id. On later scenes (clear:false), animate the state while keeping the structure visible. Use arrayState for binary search or a sliding window on an unchanged array. Redraw with the same id if the values themselves change. Never put more than two data structures on one board.`;
const MATH_SPEC=`MATHS: use labelled quantities and a concrete worked example. Never use a graph as a picture of an object.
{"t":"graph","id":"g","w":5,"h":3,"fn":"x^2-2","xrange":[-3,3],"yrange":[-2,7],"xlabel":"x","ylabel":"y","ticks":true} fn allows numbers,x,+,-,*,/,^,parentheses,sin/cos/tan/exp/log/sqrt/abs; multiplication must use *. Undefined points leave gaps.
Graph also accepts points:[[x,y],...] or curves:[{fn:"x",color:"blue"},{fn:"x^2",color:"red"}]; legacy curve:line|sine|parabola|square|exp|decay|step|bell|sigmoid remains valid.
{"t":"graphSecant","target":"g","from":0.5,"to":0.75} slides the second curve point toward the fixed first; equal fractions show a tangent. {"t":"move","target":"p","to":"g@0.7"} moves p to 70% across the graph's x-range on its first series. graph.origin and graph.curve are anchors.
{"t":"numberline","min":-3,"max":3,"step":1,"marks":[{"value":2,"label":"x"}],"range":[0,2]} draws ticks, points and a shaded interval.
{"t":"angle","at":"tri.A","deg":[0,60],"label":"60°"} draws rays and an arc. {"t":"brace","from":[2,4],"to":[5,4],"label":"Length"} spans two points; target:"id",side:"bottom" brackets a figure.`;
const DATA_SPEC=`DATA: use accurate values with short labels.
{"t":"bars","labels":["A","B"],"values":[3,5],"hl":1} or t:pie shows a comparison or proportions.
{"t":"table","rows":[["Item","Value"],["A","3"]],"header":true,"hl":[1,1]} shows short cells.
{"t":"grid","rows":2,"cols":3,"values":[[1,2,3],[4,5,6]],"hl":[[0,1]]} shows a matrix.
{"t":"timeline","events":[{"date":"1789","label":"Revolution"},{"date":"1792","label":"Republic"}]} orders events left to right.`;
const KID_SPEC=`YOUNG LEARNERS: use everyday objects and short words.
{"t":"mascot","at":"bl","mood":"wow","say":"Look closely!"} is Prof. Dot; moods happy|wow|think.
{"t":"bubble","text":"What changes?","at":"tr","to":"v.vent"} points at a figure or named part; at most 8 words.`;
const EXAMPLES={
compare:{say:'The closed valve stops flow; the open valve lets it through.',clear:true,layout:'compare',draw:[{t:'group',id:'closed',side:'a',label:'Closed valve',parts:[{s:'rect',at:[50,50],w:70,h:30},{s:'line',from:[50,20],to:[50,80],c:'red'}]},{t:'group',id:'open',side:'b',label:'Open valve',parts:[{s:'rect',at:[50,50],w:70,h:30},{s:'line',from:[20,50],to:[80,50],c:'green'}]}]},
hero:{say:'Magma rises through the vent and leaves the crater at the top.',clear:true,layout:'hero',draw:[{t:'group',id:'volcano',parts:[{s:'poly',pts:[[8,92],[40,30],[60,30],[92,92]],n:'cone'},{s:'ellipse',at:[50,82],rx:16,ry:6,n:'chamber',c:'orange',fill:true},{s:'line',from:[50,78],to:[50,30],n:'vent',c:'red'},{s:'ellipse',at:[50,30],rx:10,ry:3,n:'crater'}]},{t:'tag',text:'Magma chamber',to:'volcano.chamber'},{t:'tag',text:'Vent',to:'volcano.vent'},{t:'tag',text:'Crater',to:'volcano.crater'}]},
math:{say:'As x increases, the point climbs the parabola faster.',clear:true,draw:[{t:'graph',id:'g',at:'full',fn:'x^2',xrange:[0,3],yrange:[0,9]},{t:'circle',id:'p',at:[3,5],r:.15},{t:'move',target:'p',to:'g@0.7'},{t:'highlight',target:'p'}]},
cycle:{say:'Water evaporates into vapour, then condenses back into liquid water.',clear:true,layout:'cycle',draw:[{t:'group',id:'liquid',label:'Liquid water',parts:[{s:'rect',at:[50,60],w:70,h:50,c:'blue',fill:true}]},{t:'group',id:'vapour',label:'Water vapour',parts:[{s:'circle',at:[25,30],r:5,c:'blue'},{s:'circle',at:[70,40],r:5,c:'blue'},{s:'circle',at:[40,75],r:5,c:'blue'}]},{t:'arrow',from:'liquid',to:'vapour',label:'Evaporates',curve:.4},{t:'arrow',from:'vapour',to:'liquid',label:'Condenses',curve:.4}]}
};
function promptModules(q,type){const key=typeof type==='string'?type:Object.keys(TOPIC_TYPES).find(k=>TOPIC_TYPES[k]===type),cs=key==='dsa'||!!csHeuristic(q);
  const math=key==='math'||/\b(math|derivative|integral|geometry|pythagor|equation|fraction|angle|calculus|compound interest|probability)\w*/i.test(q);
  const data=key==='history'||/\b(data|statistic|chart|economic|supply|demand|timeline|revolution|interest|probability)\w*/i.test(q);
  return{cs,math,data,key}}
function lessonSpec(q,type,kid){const m=promptModules(q,type),more=iconExtras(q),example=m.math?'math':m.key==='comparison'?'compare':m.key==='process'?'cycle':'hero';
  return CORE+(more?'\nMORE ICONS for this topic (exact object only): '+more:'')+(m.cs?'\n'+DS_SPEC:'')+(m.math?'\n'+MATH_SPEC:'')+(m.data?'\n'+DATA_SPEC:'')+(kid?'\n'+KID_SPEC:'')+'\nEXAMPLE SCENE LINE\n'+JSON.stringify(EXAMPLES[example])}
/* Plan optional visual choices once, then keep them consistent during generation. */
const PLAN_SPEC=`Plan a short whiteboard lesson. Reply with ONE JSON object on one line: {"title":"short title","lang":"en","goal":"learning goal","beats":["..."],"terms":["..."],"stage":"one concrete system or worked example retained on the board","visuals":[{"beat":1,"figure":"what to draw","layout":"hero"}]}.
Use the topic language. Choose 6 to 9 beats, each one idea in at most 14 words, hook first and recap last. Terms have at most 3 words. Visual figure descriptions have at most 8 words and describe real objects, not icon names. Vary figures and layouts (row,column,compare,cycle,hero,free), while preserving the worked example across related beats.`;
function cleanPlan(o){if(!o||typeof o!=='object'||!Array.isArray(o.beats))return null;const str=(v,n)=>typeof v==='string'?v.trim().slice(0,n):'';
  const beats=o.beats.map(b=>str(b,120)).filter(Boolean).slice(0,12),terms=(Array.isArray(o.terms)?o.terms:[]).map(t=>str(t,40)).filter(Boolean).slice(0,24);
  if(beats.length<3)return null;const p={title:str(o.title,80)||'Lesson',lang:str(o.lang,16)||'en',goal:str(o.goal,200),beats,terms};
  if(str(o.stage,160))p.stage=str(o.stage,160);
  if(Array.isArray(o.visuals)){const seen=new Set();p.visuals=o.visuals.filter(v=>v&&Number.isInteger(v.beat)&&v.beat>=1&&v.beat<=beats.length&&typeof v.figure==='string').slice(0,12).flatMap(v=>{
    const figure=str(v.figure,100).split(/\s+/).slice(0,8).join(' ');if(!figure||seen.has(v.beat))return[];seen.add(v.beat);
    return[{beat:v.beat,figure,layout:['row','column','compare','cycle','hero','free'].includes(v.layout)?v.layout:'free'}]})}return p}
async function planFor(q,sample,ctl,hint){if(S.llm==='demo')return null;let text='';
  try{await sample(PLAN_SPEC+(hint?'\n'+hint:'')+'\n\nTOPIC: '+q,{signal:ctl.signal,cache:false,modelTier:'quick',onText:r=>{text=r.text}})}
  catch(e){if(e&&e.code==='cancelled')throw e;return null}
  if(ctl.signal.aborted)throw{code:'cancelled'};
  for(const o of makeExtractor()(text)){const p=cleanPlan(o);if(p){S.plan=p;S.title=p.title;S.lang=p.lang;renderTimeline();return p}}return null}
function buildPrompt(q,plan,hint,type){let p=lessonSpec(q,type,S.kid||/AUDIENCE: a child/.test(hint||''))+'\n\nTOPIC: '+q+'\nAudience: a curious learner. Explain from first principles, keep it friendly and visual.';
  if(hint)p+='\n'+hint;
  if(plan)p+='\n\nLESSON PLAN (overrides scene count). First line: '+JSON.stringify({title:plan.title,lang:plan.lang})+'.\nGoal: '+plan.goal+(plan.stage?'\nKeep this worked example: '+plan.stage:'')+'\nWrite one scene per beat, splitting only when necessary; every scene carries beat:N.\nBeats:\n'+plan.beats.map((b,i)=>{const v=(plan.visuals||[]).find(v=>v.beat===i+1);return(i+1)+'. '+b+(v?' | Draw: '+v.figure+' | Layout: '+v.layout:'')}).join('\n')+'\nKey terms in introduction order: '+plan.terms.join(', ')+'. Define each before using it.';
  return p}
const FOLLOW_SPEC=`Answer the student's question directly with ONLY 1 or 2 JSON scene lines: {"say":"...","clear":true,"layout":"hero","draw":[...]}. Say at most 25 words in the lesson language; draw at most 3 elements. Labels at most 3 words. Redraw needed figures: the answer starts on a fresh board.
Place figures at slots left,center,right,tl,tc,tr,bl,bc,br,full or omit at with layout row,column,compare,cycle,hero. Coordinates [x,y] on 12x7 remain valid. IDs have no dots or @; draw targets before connectors. Colours ink,blue,red,green,orange,purple.
{"t":"text","text":"Answer","at":"title","size":"l"}; box(w,h,label) and circle(r,label) are containers, not substitutes for objects.
{"t":"icon","name":"cell","size":3,"id":"c"} only for the exact object. Icons and parts: ${ICON_NAMES}
{"t":"group","id":"v","size":3,"parts":[{"s":"poly","n":"cone","pts":[[10,90],[50,10],[90,90]],"c":"ink"}]} draws custom figures: local 0..100, at most 24 parts. s:path(d; M L C Q A Z H V; 12 segments),line(from,to),poly(pts),rect(at,w,h),circle(at,r),ellipse(at,rx,ry),text(at,text,size;12 chars); c palette colour, fill boolean, n named part.
{"t":"arrow","from":"a","to":"b","label":"causes"} connects ids or id.part; compare side:a/b is a figure column, arrow side:left/right is label placement.
{"t":"tag","text":"Part","to":"v.cone"} labels named parts; at optional. {"t":"highlight","target":"v.cone"} signals a part.
{"t":"array","items":[1,2,3],"hl":[1]} or tree(nodes:[8,3,10]) or code(lines:["x = 1"]) for programming answers.`;
function buildFollowPrompt(q,at,hint){const ctx=S.scenes.slice(0,at+1).map((s,i)=>(i+1)+'. '+s.say).join('\n').slice(-1200);
  return FOLLOW_SPEC+'\n\nLESSON SO FAR: "'+(S.title||'Lesson')+'"\n'+ctx+(hint?'\n'+hint:'')+(S.focus?'\nThe student is pointing at one element on the board: id "'+S.focus.id+'", a '+S.focus.kind+' labelled "'+S.focus.label+'". Answer about that element.':'')+'\n\nThe student says: "'+q+'"\nIn the last line, lead back to the lesson ("Okay, back to where we were.").'}

/* ---------- streaming JSON object extractor (works for one-per-line or pretty-printed) ---------- */
function makeExtractor(){let pos=0,depth=0,inStr=false,esc=false,start=-1;
  return function(text){const out=[];
    for(;pos<text.length;pos++){const c=text[pos];
      if(inStr){if(esc)esc=false;else if(c==='\\')esc=true;else if(c==='"')inStr=false;continue}
      if(c==='"'&&depth>0){inStr=true;continue}
      if(c==='{'){if(depth===0)start=pos;depth++}
      else if(c==='}'&&depth>0){depth--;if(depth===0&&start>=0){try{out.push(JSON.parse(text.slice(start,pos+1)))}catch(e){}start=-1}}}
    return out}}

/* ---------- AI access (provider choice lives in providers.js) ---------- */
function errorCopy(e){const c=e&&e.code,m=e&&typeof e.message==='string'?' ('+e.message.slice(0,160)+')':'';
  if(c==='sampling_disabled'||c==='capability_disabled'||(c==='not_granted'&&S.llm==='claude'))return'Claude access was not allowed for this page, so new lessons are unavailable. The sample lesson still plays.';
  if(c==='not_granted')return'That AI provider is not set up on the server. Add its key to .env and restart.'+m;
  if(c==='auth')return'The AI provider rejected the API key. Check .env and restart the server.'+m;
  if(c==='rate_limited')return'Too many requests right now. Wait a minute, or pick another provider.';
  if(c==='session_expired')return'Your session expired. Sign in again, then retry.';
  if(c==='empty_completion'||c==='refused')return'The teacher could not answer that. Try rewording the question.';
  if(c==='bad_request'||c==='upstream'||c==='network')return'The AI request failed. Try again or pick another provider.'+m;
  return'The connection dropped before the lesson finished. Try again.'}

/* ---------- new lesson ---------- */
function ingest(obj,first){
  if(typeof obj.title==='string'&&typeof obj.say!=='string'){S.title=obj.title.slice(0,80);S.lang=typeof obj.lang==='string'?obj.lang:'en';renderTimeline();return false}
  if(typeof obj.say!=='string'||!obj.say.trim())return false;
  const sc=normScene(obj,S.scenes.length===0);S.scenes.push(sc);lintScene(S.scenes.length-1);renderTimeline();   // lint: repair, drop what cannot work, rewrite only this scene if needed
  if(!S.muted&&S.tts!=='browser')fetchTTS(sc.say).catch(()=>{});   // warm the voice clip while the model is still writing (hyperframes/remotion idea: precompute assets before the timeline needs them)
  return true}
async function teach(q){q=(q||'').trim();if(!q)return;
  const request=rev,sample=await getSample();if(request!==rev)return;
  if(!sample){setStatus('Choose a lesson provider in Settings or play a sample lesson.','error');return}
  if(S.genCtl)S.genCtl.abort();if(S.fCtl)S.fCtl.abort();S.fBusy=false;stopAll();S.scenes=[];S.idx=-1;S.title='';S.lang='en';S.plan=null;S.ins=null;clearNow();renderTimeline();
  S.streaming=true;S.genBusy=true;updateButtons();showOverlay('Your teacher is preparing the lesson…');setStatus('Writing the lesson on the board. The first scene starts as soon as it is ready.','busy',true);
  $('caption').className='caption idle';$('caption').textContent='Thinking about how to explain “'+q+'”…';
  const ctl=new AbortController();S.genCtl=ctl;const ext=makeExtractor();let started=false,complete=false;
  const cs=csHeuristic(q),prep=startPrep(q,!!cs,ctl.signal),kid=loadProfile().age==='kid';S.kid=kid;
  try{const[plan,type]=await Promise.all([planFor(q,sample,ctl,[cs&&cs.planHint,kid&&'The learner is a child of about 8 to 11: plan simple beats built on everyday moments, and a fun hook.'].filter(Boolean).join(' ')),cs?Promise.resolve(cs):topicType(q).catch(()=>null)]);if(ctl.signal.aborted)throw{code:'cancelled'};   // the plan and the topic type are asked at the same time
    const profile=await prep.profile();S.kid=profile.age==='kid';if(ctl.signal.aborted)throw{code:'cancelled'};
    await sample(buildPrompt(q,plan,[type&&type.hint,profileHint(profile)].filter(Boolean).join('\n'),type),{signal:ctl.signal,cache:false,modelTier:S.tier,onText:({text})=>{
      if(ctl.signal.aborted)return;
      for(const o of ext(text))if(ingest(o)){startGate(S.scenes.length-1);if(!started){started=true;prep.hide();setStatus('Writing the remaining scenes…','busy',true);if(mode==='play'&&curView()==='learn'&&!document.hidden)run(0)}}}});
    if(!started&&!ctl.signal.aborted)throw{code:'empty_completion'};
    complete=started&&!ctl.signal.aborted;
    if(S.genCtl===ctl)clearStatus();
  }catch(e){if(S.genCtl===ctl){if(e&&e.code==='cancelled'){clearStatus()}else setStatus(started?'The lesson stopped early: '+errorCopy(e):errorCopy(e),'error')}}
  finally{prep.hide();if(S.genCtl===ctl){S.streaming=false;S.genBusy=false;S.genCtl=null;hideOverlay();renderTimeline();
      if(!started&&!$('status').classList.contains('error'))clearStatus();
      if(!started){$('caption').className='caption idle';$('caption').textContent=''}}}
  return complete}

/* ---------- follow-up questions ---------- */
// said at once, so the teacher reacts to the student while the model writes. ponytail: English only; other lessons just show the status line.
function ackQuestion(){if(S.muted||!(S.lang||'en').startsWith('en')||!('speechSynthesis' in window))return;
  try{speechSynthesis.resume();speechSynthesis.cancel();const u=new SpeechSynthesisUtterance('Good question. One second.'),v=voiceFor('en');if(v)u.voice=v;speechSynthesis.speak(u)}catch(e){}}
function replayEarlier(i,at){const src=S.scenes[i],draw=chainBefore(i).flatMap(j=>S.scenes[j].draw).concat(src.draw);
  const say=((S.lang||'en').startsWith('en')?"Let's look at that again. ":'')+src.say;
  S.scenes.splice(at+1,0,{...src,say,draw,clear:true,inserted:true,pause:0});stopAll();run(at+1)}   // a copy after the current scene, so the lesson then carries on from here
async function followUp(text,skipRouter,hint0){text=(text||'').trim();if(!text||!S.scenes.length||S.fBusy)return;
  const request=rev,sample=await getSample();if(request!==rev||S.fBusy)return;
  if(!sample){setStatus('Choose a lesson provider in Settings to ask a follow-up.','error');return}
  const at=Math.max(0,S.idx);pause();S.fBusy=true;updateButtons();
  let hint=hint0||'';   // the decider reads what the student wants (src/smart.js): replay, skip, ask back, or a hint for the answer
  if(!skipRouter&&!S.focus){const pl=await interruptPlan(text,at);if(request!==rev)return;
    if(actOnPlan(pl,at,text)){S.fBusy=false;updateButtons();renderTimeline();return}hint=pl.hint||''}
  ackQuestion();   // own flag/controller: you can ask while the lesson is still streaming in
  const ctl=new AbortController();S.fCtl=ctl;S.ins={next:at+1};let count=0,started=false;const ext=makeExtractor();
  setStatus('Your teacher is thinking about that…','busy',true);
  const fp=buildFollowPrompt(text,at,hint);if(typeof clearFocus==='function')clearFocus();   // the pointed-at element goes into this prompt only
  try{await sample(fp,{signal:ctl.signal,cache:false,modelTier:'quick',onText:({text:t})=>{
      if(ctl.signal.aborted)return;
      for(const o of ext(t)){if(!o||typeof o.say!=='string'||!o.say.trim())continue;
        const sc=normScene(o,false);sc.inserted=true;if(count===0)sc.clear=true;
        S.scenes.splice(at+1+count,0,sc);lintScene(at+1+count,{regen:false});count++;S.ins.next=at+1+count;renderTimeline();
        if(!started){started=true;clearStatus();stopAll();run(at+1)}}}});
    if(!started&&!ctl.signal.aborted)throw{code:'empty_completion'};
    if(S.fCtl===ctl)clearStatus();
  }catch(e){if(S.fCtl===ctl){if(e&&e.code==='cancelled')clearStatus();else setStatus(errorCopy(e),'error')}}
  finally{if(S.fCtl===ctl){S.ins=null;S.fBusy=false;S.fCtl=null;renderTimeline();if(!started&&S.playing)jumpTo(at)}}}

/* ---------- sample lesson (works without Claude) ---------- */
function startSample(autoplay,smp){smp=smp||SAMPLE;stopAll();if(S.genCtl)S.genCtl.abort();if(S.fCtl)S.fCtl.abort();S.streaming=false;S.genBusy=false;S.fBusy=false;S.ins=null;clearStatus();hideOverlay();
  S.curated=true;S.title=smp.title;S.lang='en';S.scenes=smp.scenes.map((o,i)=>normScene(o,i===0));S.idx=-1;renderTimeline();if(autoplay)run(0)}

/* ---------- wiring ---------- */
$('ask').addEventListener('submit',e=>{e.preventDefault();teach($('q').value)});
$('btn-sample').addEventListener('click',()=>startSample(true));
$('btn-sample-dsa').addEventListener('click',()=>startSample(true,SAMPLE_DSA));
$('btn-sample-math').addEventListener('click',()=>startSample(true,SAMPLE_MATH));
$('fq').addEventListener('focus',()=>{if(S.playing&&!S.paused)pause()});   // clicking the box freezes the lecture
{const SR=window.SpeechRecognition||window.webkitSpeechRecognition,mic=$('fmic');
  if(!SR)mic.hidden=true;else mic.addEventListener('click',()=>{if(S.playing&&!S.paused)pause();const r=new SR();r.lang=S.lang||'en';r.interimResults=false;
    mic.classList.add('on');r.onresult=e=>{const t=e.results[0][0].transcript;$('fq').value='';followUp(t)};r.onend=r.onerror=()=>mic.classList.remove('on');try{r.start()}catch(e){mic.classList.remove('on')}})}
$('follow').addEventListener('submit',e=>{e.preventDefault();const v=$('fq').value;$('fq').value='';followUp(v)});
$('follow').addEventListener('click',e=>{const b=e.target.closest('[data-f]');if(b)followUp(b.dataset.f,true)});
{const r=$('seek'),stop=()=>{scrubbing=false};   // the scrubber: any moment of the lesson (seekTo in player.js)
  r.addEventListener('pointerdown',()=>{scrubbing=true});r.addEventListener('pointerup',stop);r.addEventListener('pointercancel',stop);r.addEventListener('change',stop);r.addEventListener('blur',stop);
  r.addEventListener('input',()=>{scrubbing=true;seekTo(+r.value/1000*timelineNow().total)})}
$('play').addEventListener('click',togglePlay);
$('prev').addEventListener('click',()=>jumpTo(S.idx-1));
$('next').addEventListener('click',()=>jumpTo(S.idx+1));
$('replay').addEventListener('click',()=>jumpTo(Math.max(0,S.idx)));
$('tier').addEventListener('change',e=>{S.tier=e.target.value});
$('speed').addEventListener('change',e=>{S.speed=+e.target.value;if(S.audio)S.audio.playbackRate=S.speed});
$('mute').addEventListener('click',()=>{S.muted=!S.muted;$('mute').title=S.muted?'Unmute (M)':'Mute (M)';$('mute').setAttribute('aria-label',S.muted?'Unmute':'Mute');$('mute').setAttribute('aria-pressed',String(S.muted));
  if(S.muted){try{speechSynthesis.cancel()}catch(e){}stopAudio();if(S.sp)S.sp.timer=true}});
$('voice').addEventListener('change',e=>setVoice(e.target.value));
$('llm').addEventListener('change',e=>{S.llm=e.target.value;pref('llm',S.llm);updateProviderMode()});
$('tts').addEventListener('change',e=>{S.tts=e.target.value;pref('tts',S.tts);S.ttsWarned=false;fillVoices()});   // takes effect from the next scene
// Space plays/pauses even when a player button or the speed menu has focus: preventDefault stops that control from also firing
// (before, Space after clicking full screen pressed the full-screen button again). Arrows still leave a focused menu alone.
document.addEventListener('keydown',e=>{if(e.ctrlKey||e.metaKey||e.altKey||(e.target.closest&&e.target.closest('input,textarea,[contenteditable]')))return;
  if(mode!=='play')return;
  if(e.key===' '){e.preventDefault();togglePlay();return}
  if(e.target.closest&&e.target.closest('select,button'))return;
  if(e.key==='ArrowRight')jumpTo(S.idx+1);else if(e.key==='ArrowLeft')jumpTo(S.idx-1)});
const PROVIDERS_READY=initProviders();
if('speechSynthesis' in window){speechSynthesis.onvoiceschanged=loadVoices;loadVoices()}

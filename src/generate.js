/* ---------- prompt ---------- */
const SPEC=`You are an engaging teacher, like a favourite YouTube explainer, teaching on a whiteboard. The lesson is a list of scenes. Each scene is spoken aloud while its drawings appear one by one.

OUTPUT FORMAT: reply with ONLY JSON objects, one per line, each on a single line (no markdown, no code fences, no commentary). First line: {"title":"short lesson title","lang":"en"} where lang is the BCP-47 code of the language you teach in. Then one line per scene:
{"say":"...","clear":true,"draw":[ ...elements... ]}

SCENE RULES
- Teach like a LIVE whiteboard teacher, not a slideshow. Scenes are short BEATS: 12 to 18 scenes. Scene 1 hooks curiosity with a question or surprise, the middle builds the idea one small step at a time, the last scene recaps.
- "say": 1 or 2 short sentences, 8 to 25 words, spoken style, plain words, analogies, define each term when first used. Never mention coordinates or layout.
- Give the learner time to inspect a worked step. Add "pause":2 (seconds after the scene, 0 to 4) after a key comparison or before revealing an answer in the next scene. Refer to the actual parts of the diagram by name.
- "clear": true starts a fresh board, false keeps earlier drawings and adds to them (new elements must go in empty space). Start a fresh board every 2 to 3 scenes or when the picture would get crowded. The first scene is always true. A scene that has its own xl title must be true.
- 1 to 4 elements per scene, in the order they should appear. An element may have "cue": a word or short phrase copied exactly from "say", at which it starts appearing.
- Pick a specific system or worked example and keep it on the board across several scenes. Animate a change that teaches the idea: a moving object, a shrinking search range, a causal flow, or two concrete states side by side. Give each change its own narration cue. Use labeled components or plotted quantities in place of generic icons, isolated titles, or ornamental motion.
- For maths, show a concrete numerical example or a labeled diagram alongside the symbols. Use "graph" for a relationship, "move" for a point or object whose position changes, and "highlight" to connect the narration to the relevant part. Use short labels and formulas on the board.
TELL IT WITH THE PICTURE: someone watching with the sound off must still get the idea of each scene. Draw the actors AND what happens between them (sun -> light -> air -> eye, each arrow labelled with the action). A lone shape with arrows pointing at nothing teaches nothing. Arrows start at the thing that acts. Use colour: give each actor its own colour and keep it for the whole lesson. Use "tag" to name parts and "bubble" now and then for a surprise or a thing that talks.
FIGURES (choose the drawing that IS the thing, and make it big)
- Use the icon whose name matches the thing: rainbow for white light made of colours, prism for splitting light, dna for DNA, magnet for a magnet, cell for a cell, virus, bacteria, ear for hearing, speaker or drum or bell for sound, wave for waves, earth, moon, sun, planet, atom, heart, brain, plant, leaf. Prefer an icon over a "path"; draw a "path" only when no icon is close, and keep it bold and simple.
- "graph" is ONLY for plotting one quantity against another with named axes. Never use a graph as a picture (a DNA helix is the dna icon; a light or sound wave is the "wave" element, with more cycles for shorter waves).
- Never use a plain circle or box as a stand-in for a real object that has an icon. A circle or box is for a group, a container or a stage in a process.
- The main drawing of a scene is large: an icon 2.5 to 3.5 cells, a container circle r 1.6 to 2.4. Smaller supporting things around it.
- Something INSIDE something (a nucleus in a cell, a filament in a bulb): draw the container without a label, draw the inner thing, then "tag" each part. Never put a container label where the inner thing will sit.
- To move or change a thing in a later scene, "erase" it first (or reuse its id), never draw a second copy next to the first.
- Write "say" and every label in the language of the topic.
- ONE idea per scene. Use the SAME word for the same thing in every scene (a "battery" never becomes a "cell" later). SIGNALING: when "say" refers to something already on the board, add {"t":"highlight","target":"<its id>","pulse":true} at that moment, so give an "id" to every element you may refer back to. Keep about 6 elements or fewer on the board at once; start a fresh board when it fills up.

THE BOARD is 12 columns by 7 rows. Coordinates [x,y] are in cells: x from 0 (left) to 12 (right), y from 0 (top) to 7 (bottom). [6,3.5] is the centre. Keep everything between 0.7 and 11.3 horizontally and 0.7 and 6.3 vertically. Elements must not overlap each other unless on purpose. Leave gaps of about half a cell. Use the whole board.
CONNECTING THINGS: an arrow runs from the EDGE of one shape to the EDGE of the next, in the gap between them (a box w=3,h=1.5 at [3,3.5] spans x 1.5 to 4.5 and y 2.75 to 4.25). It must never pass through a third shape: if something sits in the way, route the arrow with "curve" or move the shapes. For one source feeding several targets, lay the targets side by side with a gap and draw one short arrow per target. Never put a label on top of a box or line; arrow labels go in the gap beside the arrow, so leave at least 1 cell of gap for a labelled arrow. Stack boxes with 1 cell of gap between them.

ELEMENTS (at is the CENTRE of the element unless stated)
{"t":"text","text":"Hello","at":[6,0.9],"size":"xl","color":"blue","align":"center","underline":true}
  size s|m|l|xl takes about 0.15, 0.2, 0.27, 0.38 cells per character. align "left" makes at the left edge. A scene title is xl at [6,0.9].
{"t":"box","at":[3,3.5],"w":3,"h":1.5,"label":"Engine","color":"ink"}
{"t":"circle","at":[6,3.5],"r":1,"label":"Sun","color":"orange"}  (r in cells, label inside, label optional)
{"t":"arrow","from":[3,3.5],"to":[5,3.5],"label":"current","color":"red","curve":0,"flow":false}  (label sits above a horizontal arrow and to the right of a vertical one; add "side":"left" to put it left of a vertical arrow; curve from -1 to 1 bends it; flow:true or dash:true makes a dashed line, flow also moves, good for currents and streams; "t":"line" is the same without an arrowhead)
{"t":"icon","name":"battery","at":[2,3.5],"size":2,"label":"Battery","color":"ink","anim":"none","id":"b1"}  (size = width in cells, the label sits just below the icon; anim spin|bob|pulse)
{"t":"graph","at":[6,3.5],"w":5,"h":3.5,"curve":"sine","xlabel":"time","ylabel":"voltage","color":"blue"}
{"t":"graphSecant","target":"curve","from":0.5,"to":0.75,"cue":"closer"}  (on a retained smooth graph, keep the first point fixed and slide the second along the actual curve, with a secant through both. Positions are fractions of the x axis from 0 to 1. Set "to" equal to "from" for the tangent. The "square" curve is y=x² over 0 to 1.)
{"t":"wave","at":[6,3],"w":4,"amp":0.5,"cycles":6,"label":"blue light","color":"blue","arrow":true}  (a wave with a chosen number of cycles across its width: more cycles = shorter wavelength, higher frequency or pitch; draw two waves stacked to compare them; arrow:true shows it travelling)  (curve: line, sine, parabola, exp, decay, step, bell, sigmoid)
{"t":"path","d":["M10 90 L50 10 L90 90 Z",{"d":"M40 90 V60 H60 V90","c":"red"}],"at":[6,3.5],"size":2.5,"label":"House","color":"ink"}  (DRAW YOUR OWN ICON whenever no icon name fits, never use a plain circle instead: d is a list of up to 10 strokes, each a string or {"d":...,"c":colour}, using only M L C Q A Z H V in a 0-100 box, each stroke a few simple segments)
{"t":"animate","target":"b1","anim":"spin"}  (starts an animation on an earlier element by its id)
{"t":"highlight","target":"b1","color":"orange","pulse":true}  (draws a hand-made ring around an earlier element, and with pulse:true the element also pulses once; give that element an \"id\" first)
{"t":"erase","target":"b1"}  (wipes an earlier element off the board)
{"t":"zoom","target":"b1","k":1.6}  (the camera pushes in on an earlier element while you talk about a detail; it eases back out by itself at the end of the scene; use it at most once per scene, on a small part)
{"t":"move","target":"b1","to":[9,3.5],"ms":1500}  (slides an earlier element to a new centre, 600 to 4000 ms at 1×; use for a step of an orbit, a falling ball, or a moving pointer)
{"t":"tag","text":"nucleus","to":[6,3.5],"at":[9,2]}  (labels ONE PART of a drawing: a dot on the part at "to" and a leader line to the text near "at"; use it for the parts of a cell, an ear, a motor, a circuit, instead of loose text)
{"t":"bubble","text":"Brrr, I'm vibrating!","at":[9,1.8],"to":[7,3.2],"color":"purple"}  (a comic speech bubble whose tail points at "to": a drawn thing "talks", or a fun aside; up to 8 words)
{"t":"mascot","at":[1.3,5.4],"mood":"happy","say":"Whoa, really?"}  (Prof. Dot, a friendly cartoon presenter for young learners, with an optional bubble; mood happy|wow|think; put it in a bottom corner)
DATA STRUCTURE ELEMENTS (for computer science: draw these, do not assemble boxes by hand):
{"t":"array","at":[6,2.5],"items":[2,5,8,12,16,23,38],"hl":[3],"ptr":{"lo":0,"mid":3,"hi":6},"id":"arr"}  (a row of cells with values and index numbers; up to 12 items, 7 or fewer fit comfortably; hl = indices coloured orange; ptr = named pointers drawn under the cells, name: index; indices:false hides the index row. An array of n items is about n cells wide: centre it at x=6, and leave 2 cells of space below it for the pointers)
{"t":"arrayState","target":"arr","range":[4,6],"probe":5,"cue":"new middle"}  (on a retained array with stable values, animates the shaded inclusive range and outline at the optional probe. Use 0-based indices. Use "found":true to turn the outline green when the target matches.)
{"t":"list","at":[6,2.5],"items":["A","B","C","D"],"hl":[1],"ptr":{"head":0},"double":false}  (a linked list: nodes joined by arrows that end in null; up to 6 nodes, centred at x=6; ptr labels sit above the nodes; double:true draws two-way arrows; null:false drops the null)
{"t":"tree","at":[6,3.5],"nodes":[8,3,10,1,6,null,14],"hl":[1]}  (a binary tree from a level-order list, null = no node, up to 15 nodes and 4 levels; hl = positions in that list)
{"t":"stack","at":[3,3.5],"items":["a","b","c"],"hl":[2]}  and  {"t":"queue","at":[6,3.5],"items":[4,7,9]}  (items[0] is the bottom of the stack or the front of the queue; top, front and rear are labelled for you)
{"t":"net","at":[6,3.5],"nodes":["A","B","C","D"],"edges":[["A","B",4],["A","C"],["B","D"]],"directed":false,"hl":["A"],"r":2}  (a graph with the nodes on a circle; edges are [from,to,optional weight]; hl = node names coloured orange; r = radius in cells, 1 to 2.8)
{"t":"code","at":[6,3.5],"lines":["lo, hi = 0, n-1","while lo <= hi:","  mid = (lo+hi)//2"],"mark":2}  (up to 9 short lines of code in a code font, at most 34 characters each; mark = the line you are talking about, 0-based)
To show an algorithm running, give the structure an id. On later scenes (clear:false), animate the state while keeping the structure visible. Use arrayState for binary search or a sliding window on an unchanged array. Redraw with the same id if the values themselves change. Never put more than two data structures on one board.
Any element can carry an "id".
Colors: ink, blue, red, green, orange, purple. Let colour carry meaning (red hot or force, blue cold or water or fields, green growth or good, orange energy or light).
ICON NAMES: ${ICON_NAMES}

EXAMPLE SCENE LINE
{"say":"An electric motor turns electricity into spinning motion. Let's build one, piece by piece.","clear":true,"draw":[{"t":"text","text":"How a motor works","at":[6,0.9],"size":"xl","color":"blue","underline":true,"cue":"electric motor"},{"t":"icon","name":"battery","at":[2,3.6],"size":2.2,"label":"electricity","color":"orange","cue":"electricity"},{"t":"arrow","from":[3.4,3.6],"to":[4.7,3.6],"cue":"into"},{"t":"circle","at":[6,3.6],"r":1.2,"label":"motor","color":"blue"},{"t":"arrow","from":[7.3,3.6],"to":[8.6,3.6]},{"t":"icon","name":"gear","at":[10,3.6],"size":2,"label":"spinning","color":"green","anim":"spin","cue":"spinning motion"}]}`;
/* Plan first (Code2Video and LLM2Manim found that dropping the planning stage hurts most): a quick call returns the goal, the beats and the terms,
 * then the scenes are written against that plan. If the plan call fails the lesson is simply written without one. */
const PLAN_SPEC=`You plan a short whiteboard lesson. Reply with ONE JSON object on a single line and nothing else: {"title":"short lesson title","lang":"en","goal":"one-line learning goal","beats":["..."],"terms":["..."]}
lang is the BCP-47 code of the language to teach in (the language of the topic). beats: 6 to 9 entries, each ONE idea in at most 14 words, in teaching order, the first a hook and the last a recap. terms: the key terms in the order they are introduced, each at most 3 words.`;
function cleanPlan(o){if(!o||typeof o!=='object'||!Array.isArray(o.beats))return null;const str=(v,n)=>typeof v==='string'?v.trim().slice(0,n):'';
  const beats=o.beats.map(b=>str(b,120)).filter(Boolean).slice(0,12),terms=(Array.isArray(o.terms)?o.terms:[]).map(t=>str(t,40)).filter(Boolean).slice(0,24);
  return beats.length>=3?{title:str(o.title,80)||'Lesson',lang:str(o.lang,16)||'en',goal:str(o.goal,200),beats,terms}:null}
async function planFor(q,sample,ctl,hint){if(S.llm==='demo')return null;let text='';
  try{await sample(PLAN_SPEC+(hint?'\n'+hint:'')+'\n\nTOPIC: '+q,{signal:ctl.signal,cache:false,modelTier:'quick',onText:r=>{text=r.text}})}
  catch(e){if(e&&e.code==='cancelled')throw e;return null}
  if(ctl.signal.aborted)throw{code:'cancelled'};
  for(const o of makeExtractor()(text)){const p=cleanPlan(o);if(p){S.plan=p;S.title=p.title;S.lang=p.lang;renderTimeline();return p}}return null}
function buildPrompt(q,plan,hint){let p=SPEC+'\n\nTOPIC: '+q+'\nAudience: a curious learner. Explain from first principles, keep it friendly and visual.';
  if(hint)p+='\n'+hint;
  if(plan)p+='\n\nLESSON PLAN (follow it; this overrides the scene count above). The first line must be exactly '+JSON.stringify({title:plan.title,lang:plan.lang})+'.\nGoal: '+plan.goal+'\nWrite one scene per beat, in order; split a beat into two scenes only if it needs two drawings. Every scene line carries "beat":N (the beat number, starting at 1).\nBeats:\n'+plan.beats.map((b,i)=>(i+1)+'. '+b).join('\n')+'\nKey terms, in the order to introduce them: '+plan.terms.join(', ')+'. Use exactly these words for these things on the board and in "say"; define each one when it first appears, and never use a term before its beat.';
  return p}
/* Mid-lesson answers: a fraction of SPEC, because every token here is time the student sits waiting. Keep its elements valid for buildEl(). */
const FOLLOW_SPEC=`You are a friendly whiteboard teacher. A student interrupted with a question: answer it fast and directly. Reply with ONLY JSON objects, one per line, no markdown. 1 or 2 lines, each:
{"say":"...","clear":true,"draw":[...]}
"say" comes first: 1 or 2 short spoken sentences, at most 25 words, in the language of the lesson. Never mention layout. "draw": at most 3 elements. Labels at most 3 words.
Board: 12 by 7 cells, keep x within 0.7 to 11.3 and y within 0.7 to 6.3. Leave gaps between things; arrows go from edge to edge.
{"t":"text","text":"Hi","at":[6,1],"size":"l","color":"blue"}
{"t":"box","at":[3,3.5],"w":3,"h":1.5,"label":"Engine","color":"ink"}
{"t":"circle","at":[6,3.5],"r":1,"label":"Sun","color":"orange"}
{"t":"arrow","from":[4.6,3.5],"to":[6.9,3.5],"label":"heat","color":"red"}
{"t":"tag","text":"nucleus","to":[6,3.5],"at":[9,2]}  (labels one part of a drawing with a leader line)
{"t":"array","at":[6,3.5],"items":[1,2,3],"hl":[1],"ptr":{"i":0}}  {"t":"tree","at":[6,3.5],"nodes":[8,3,10]}  {"t":"code","at":[6,3.5],"lines":["x = 1"]}
Colors: ink, blue, red, green, orange, purple.`;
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
  const sc=normScene(obj,S.scenes.length===0);S.scenes.push(sc);renderTimeline();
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
    await sample(buildPrompt(q,plan,[type&&type.hint,profileHint(profile)].filter(Boolean).join('\n')),{signal:ctl.signal,cache:false,modelTier:S.tier,onText:({text})=>{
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
        S.scenes.splice(at+1+count,0,sc);count++;S.ins.next=at+1+count;renderTimeline();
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
document.addEventListener('keydown',e=>{if(e.ctrlKey||e.metaKey||e.altKey||(e.target.closest&&e.target.closest('input,select,textarea,button')))return;
  if(mode!=='play')return;
  if(e.key===' '){e.preventDefault();togglePlay()}else if(e.key==='ArrowRight')jumpTo(S.idx+1);else if(e.key==='ArrowLeft')jumpTo(S.idx-1)});
const PROVIDERS_READY=initProviders();
if('speechSynthesis' in window){speechSynthesis.onvoiceschanged=loadVoices;loadVoices()}

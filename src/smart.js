/* Where the decision layer (src/decider.js) is used. Thresholds live in Decider.CONFIG.uses, one entry per use.
 *   interrupt  what a student's free-text interruption wants (clarify, simplify, example, go back to scene N, skip ahead, off topic)
 *   route      what kind of topic a question is, which picks a prompt template and a scene count
 *   icon       the closest icon when the lesson model invents a name
 *   gate       is a scene fit to play (narration mentions what is drawn, no undefined term, one idea); one regeneration if not
 * Decisions never judge whether science or maths is TRUE. That stays with the strong model. */
Decider.register('llm',async(state,questions)=>{const sample=await getSample();if(!sample||S.llm==='demo')throw new Error('no model');let text='';
  await sample(Decider.buildPrompt(state,questions),{cache:false,modelTier:'quick',onText:r=>{text=r.text}});return Decider.parseLLM(text,questions)});
Decider.register('jev',async(state,questions)=>{const r=await fetch('api/decide',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({state,questions})});
  if(!r.ok)throw new Error('decide '+r.status);return(await r.json()).answers});
window.__decisions=[];let logDev=false;
Decider.onDecision=e=>{window.__decisions.push(e);if(window.__decisions.length>500)window.__decisions.shift();
  if(logDev)fetch('api/decisionlog',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(e),keepalive:true}).catch(()=>{})};
CONFIG.then(c=>{Decider.setAvailable({jev:!!c.jev});logDev=!!c.dev});

/* ---------- interruption classifier ---------- */
const INTERRUPT={clarify:'asks what something that was just said means, or wants it explained again',simplify:'finds it too hard or too fast and wants a simpler explanation',
  example:'wants a concrete example or an analogy',go_back:'wants to see or hear an earlier scene again, and replaying it would answer them',skip_ahead:'wants to move on to the next part',
  off_topic:'is not about this lesson at all'};
const INTERRUPT_HINT={clarify:'The student did not understand something you just said: clarify exactly that, in different words.',simplify:'The student finds it too hard: explain again much more simply, with an everyday analogy.',
  example:'The student wants a concrete real-world example: show one.'};
const INTERRUPT_LABEL={clarify:'Explain that again',simplify:'Explain it more simply',example:'Show an example',go_back:'Go back to that scene',skip_ahead:'Skip ahead'};
async function interruptPlan(text,at){
  const told=S.scenes.slice(0,at+1).map((s,i)=>'Scene '+(i+1)+': '+s.say.slice(0,200)),state='Lesson: '+(S.title||'a lesson')+'\n'+told.join('\n').slice(-1800)+'\n\nThe student just said: '+text;
  const opts=Object.keys(INTERRUPT).filter(k=>at>0||k!=='go_back'),qs=[{type:'choice',options:opts,criteria:Object.fromEntries(opts.map(k=>[k,INTERRUPT[k]])),instructions:'What does the student want the teacher to do?'}];
  const from=Math.max(0,at-39);   // the 40 most recent scenes at most
  if(at>0)qs.push({type:'choice',options:told.slice(from).map((_,i)=>'scene_'+(from+i+1)),criteria:Object.fromEntries(told.slice(from).map((x,i)=>['scene_'+(from+i+1),x])),instructions:'Which scene does the student mean?'});
  const[a,s]=await Decider.decide(state,qs,{use:'interrupt'});
  if(a.verdict==='escalate'||a.answer==null)return{kind:'llm'};   // unsure: the strong model just answers
  const c=a.answer;
  if(a.verdict==='ask'){   // one short clarifying question instead of guessing: the two likeliest readings
    const ranked=Object.entries(a.probabilities||{}).filter(([k])=>INTERRUPT_LABEL[k]).sort((x,y)=>y[1]-x[1]).map(x=>x[0]);
    return{kind:'ask',options:[...new Set([c,...ranked])].filter(k=>INTERRUPT_LABEL[k]).slice(0,2),scene:s&&s.answer}}
  return interruptAction(c,s,at)}
function interruptAction(c,s,at){
  if(c==='go_back'){if(!s||s.answer==null||s.verdict==='escalate')return{kind:'ask',options:['go_back','example'],scene:s&&s.answer};
    const scene=+String(s.answer).slice(6)-1;return scene>=at?{kind:'repeat'}:{kind:'replay',scene}}
  if(c==='skip_ahead')return at+1<S.scenes.length?{kind:'skip'}:{kind:'llm'};
  if(c==='off_topic')return{kind:'offtopic'};
  return{kind:'llm',hint:INTERRUPT_HINT[c]||''}}
function overrideNote(msg,text){setStatus(msg);const b=document.createElement('button');b.type='button';b.className='btn';b.textContent='Answer my question instead';   // the classifier can be wrong: one click overrides it
  b.onclick=()=>{clearStatus();followUp(text,true)};$('status').appendChild(b);setTimeout(()=>{if(b.isConnected)clearStatus()},9000)}
/* returns true when the interruption was handled without writing a new scene */
function actOnPlan(pl,at,text){
  if(pl.kind==='replay'){replayEarlier(pl.scene,at);overrideNote('Replaying scene '+(pl.scene+1)+'.',text);return true}
  if(pl.kind==='repeat'){jumpTo(at);overrideNote('Repeating this scene.',text);return true}
  if(pl.kind==='skip'){jumpTo(at+1);overrideNote('Moving on.',text);return true}
  if(pl.kind==='offtopic'){setStatus('That does not look like it is about this lesson. Ask about what is on the board, or start a new lesson.');
    const b=document.createElement('button');b.type='button';b.className='btn';b.textContent='Answer it anyway';b.onclick=()=>{clearStatus();followUp(text,true)};$('status').appendChild(b);return true}
  if(pl.kind==='ask'){setStatus('Just to be sure, do you want me to:');
    for(const k of pl.options){const b=document.createElement('button');b.type='button';b.className='btn';b.textContent=INTERRUPT_LABEL[k];
      b.onclick=()=>{clearStatus();const p=interruptAction(k,{answer:pl.scene,verdict:'act'},at);if(!actOnPlan(p,at,text))followUp(text,true,p.hint)};$('status').appendChild(b)}
    const o=document.createElement('button');o.type='button';o.className='btn';o.textContent='Just answer';o.onclick=()=>{clearStatus();followUp(text,true)};$('status').appendChild(o);return true}
  return false}

/* ---------- topic type: which template and how many beats ---------- */
// computer science and DSA are recognised without a model call, so the plan can start at once with the right shape
const CS_STRONG=/\b(algorithms?|data structures?|dsa|leetcode|big[- ]?o|time complexity|space complexity|linked lists?|hash ?(map|table|set)s?|binary (search|tree)s?|bst|bfs|dfs|breadth[- ]first|depth[- ]first|dijkstra|quick ?sort|merge ?sort|bubble sort|insertion sort|selection sort|heap ?sort|heaps?|tries|trie|recursion|dynamic programming|memoi[sz]ation|backtracking|sliding window|two pointers?|topological sort|union[- ]find|priority queue|stacks? (and|vs.?|or) queues?|call stack)\b/i;
const CS_NEEDS=/\b(trees?|graphs?|stacks?|queues?|sort(ing)?|search(ing)?|arrays?|lists?|nodes?|pointers?)\b/i, CS_CONTEXT=/\b(data|algorithm|code|coding|program(ming)?|structure|node|traversal|complexity|binary|python|java|c\+\+|javascript|interview|computer|cs)\b/i;
const csHeuristic=q=>(CS_STRONG.test(q)||(CS_NEEDS.test(q)&&CS_CONTEXT.test(q)))?TOPIC_TYPES.dsa:null;
const TOPIC_TYPES={
  dsa:{beats:'8 to 11',planHint:'This is a DATA STRUCTURES AND ALGORITHMS topic: the beats must cover an intuition, the structure, a traced example (2 to 4 beats), the pseudo-code, time and space complexity, an edge case or common mistake, and a recap; 8 to 11 beats. List the key terms and the variable names (such as lo, mid, hi) in terms.',
    hint:'This is a COMPUTER SCIENCE / DATA STRUCTURES AND ALGORITHMS topic. Teach it like a good DSA tutor: (1) a one-line intuition with an everyday analogy; (2) draw the structure with the array, list, tree, stack, queue or net element, never with hand-made boxes; (3) trace ONE small concrete example (5 to 8 items) step by step: each step is its own scene where you erase the structure by id and redraw it with hl on the items being compared and ptr labels such as lo, mid, hi or i, j or head, curr, saying what is compared and what changes; (4) show the idea as short pseudo-code with the code element, marking the line you are talking about; (5) state time and space complexity in Big O with the reason; (6) one edge case or common mistake; (7) a recap. Use the same variable names in the drawing, the code and the narration.'},
process:{beats:'7 to 9',hint:'This is a PROCESS: show the steps in order, with arrows between them.'},
  math:{beats:'6 to 8',hint:'This is a MATHS topic: build the idea around one worked example and a graph, and define each symbol before using it.'},
  history:{beats:'6 to 8',hint:'This is a HISTORY topic: lay the events out left to right as a timeline with short dated labels.'},
  definition:{beats:'6 to 7',hint:'This is a DEFINITION: start with a concrete example, then the definition, then what it is not.'},
  comparison:{beats:'6 to 8',hint:'This is a COMPARISON: put the two things side by side with matching labels.'}};
async function topicType(q){if(S.llm==='demo')return null;
  const[r]=await Decider.decide('Question a student asked: '+q,[{type:'choice',options:Object.keys(TOPIC_TYPES),instructions:'What kind of topic is this question about?',
    criteria:{dsa:'a data structure, an algorithm, complexity or another programming concept',process:'how something works or happens, step by step',math:'a mathematical or quantitative idea',history:'events over time',definition:'what a thing is',comparison:'how two or more things differ'}}],{use:'route'});
  return r.verdict==='escalate'||r.answer==null?null:TOPIC_TYPES[r.answer]}

/* ---------- icon picker: an unknown icon name becomes the nearest real one ---------- */
const iconCache=new Map();
async function pickIcon(el){const key=String(el.name)+'|'+(el.label||'');
  if(!iconCache.has(key))iconCache.set(key,(async()=>{try{const sc=S.scenes[S.drawScene];
    const[r]=await Decider.decide('The lesson asked for an icon called "'+el.name+'"'+(el.label?', labelled "'+el.label+'"':'')+(sc?', in a scene that says: '+sc.say:''),
      [{type:'choice',options:Object.keys(ICONS),instructions:'Which icon looks most like what was asked for?'}],{use:'icon'});
    return r.verdict!=='escalate'&&ICONS[r.answer]?r.answer:null}catch(e){return null}})());
  const n=await Promise.race([iconCache.get(key),new Promise(ok=>setTimeout(()=>ok(null),2500))]);   // never stall the drawing for this
  if(n)el.name=n}

/* ---------- scene gate: checked while the earlier scenes play, so it never delays playback ---------- */
const GATE_Q=[{type:'yesno',instructions:'Does the narration mention or describe what is drawn in this scene?'},
  {type:'yesno',instructions:'Does the narration use a technical term that was not explained in this scene or an earlier one?'},
  {type:'score',levels:['teaches one idea','teaches two ideas','teaches three or more separate ideas'],instructions:'How many separate ideas does this scene teach?'}];
const gateEnabled=()=>!S.curated&&S.llm!=='demo'&&(Decider.CONFIG.gate==null?Decider.backend()==='jev':!!Decider.CONFIG.gate);   // extra calls per scene: free-ish with jev, opt-in with the llm backend
const gates=new Map();
function startGate(i){const sc=S.scenes[i];if(!gateEnabled()||i<1||!sc||sc.gated||sc.inserted||gates.has(sc))return;sc.gated=true;gates.set(sc,gateScene(i,sc).catch(()=>{}))}
async function waitGate(i){const p=gates.get(S.scenes[i]);if(p)await Promise.race([p,sleepRaw(400)])}
async function gateScene(i,sc){
  const labels=sc.draw.map(e=>e.label||e.text||e.name||'').filter(Boolean).join(', '),earlier=S.scenes.slice(Math.max(0,i-3),i).map(s=>s.say).join(' ');
  const state='Earlier narration: '+earlier+'\nThis scene narration: '+sc.say+'\nThings drawn in this scene: '+labels+(S.plan&&S.plan.terms.length?'\nKey terms of the lesson: '+S.plan.terms.join(', '):'');
  const[m,t,n]=await Decider.decide(state,GATE_Q,{use:'gate'}),why=[];
  if(m.answer===false&&m.verdict==='act')why.push('the narration does not mention what is drawn');
  if(t.answer===true&&t.verdict==='act')why.push('it uses a term before explaining it');
  if(n.answer===2&&n.verdict==='act')why.push('it teaches too many ideas at once');
  if(!why.length&&[m,t,n].some(x=>x.answer!=null&&x.verdict==='escalate'))why.push('the checker was not sure this scene works');   // low confidence also regenerates, once
  sc.gate={why};if(!why.length)return;
  console.info('[gate] scene '+(i+1)+' regenerated: '+why.join('; '));await regenScene(i,sc,why)}
const REGEN_SPEC='You rewrite ONE scene of a whiteboard lesson. Reply with ONLY one JSON line {"say":"...","clear":true|false,"draw":[...]} in the same format as the scene you are given. Fix the problems listed, keep the same idea and the same "clear" value, one idea only, 1 to 4 elements, and use the lesson\'s key terms exactly. Do not mention layout.';
async function regenScene(i,sc,why){if(sc.regenBusy)return;sc.regenBusy=true;try{await regenSceneOnce(i,sc,why)}finally{sc.regenBusy=false}}
async function regenSceneOnce(i,sc,why){const sample=await getSample();if(!sample)return;let text='';
  await sample(REGEN_SPEC+'\n\nPROBLEMS: '+why.join('; ')+'\nLESSON: '+(S.title||'')+(S.plan?'\nKEY TERMS: '+S.plan.terms.join(', '):'')+'\nPREVIOUS NARRATION: '+S.scenes.slice(Math.max(0,i-2),i).map(s=>s.say).join(' ')+'\nSCENE:\n'+JSON.stringify({say:sc.say,clear:sc.clear,draw:sc.draw}),{modelTier:'quick',cache:false,onText:r=>{text=r.text}});
  for(const o of makeExtractor()(text))if(o&&typeof o.say==='string'&&o.say.trim()&&Array.isArray(o.draw)){const n=normScene({...o,layout:sc.layout,beat:sc.beat},false);
    n.draw=n.draw.filter(drawable);if(n.draw.length<Math.min(sc.draw.filter(drawable).length,2)){console.info('[gate] scene '+(i+1)+' rewrite dropped: it draws less than the original');return}   // a rewrite never leaves the board emptier
    if(S.scenes[i]===sc){sc.say=n.say;sc.draw=n.draw;sc.checked=false;sc.framed=false;sc.repaired=false;sc.regen=true;lintScene(i,{regen:false})}return}}
// the rewrite prompt is short, so it sometimes invents fields ("path" with "pts"); keep only elements the engine can draw
const DRAWABLE=new Set(['text','box','circle','arrow','line','icon','path','graph','graphSecant','wave','move','zoom','array','arrayState','list','tree','stack','queue','net','code','tag','bubble','mascot','highlight','animate','erase',...Figures.kinds]);
const drawable=e=>e&&DRAWABLE.has(e.t)&&!(e.t==='path'&&!e.d)&&!(e.t==='icon'&&!e.name)&&!((e.t==='text'||e.t==='tag'||e.t==='bubble')&&!e.text&&!e.label);

/* ---------- scene lint (src/lint.js): every scene is checked as it streams in, before it is drawn ----------
 * Cheap repairs are made on the spot (ids renamed, connectors moved after their figures). Elements that cannot be repaired are removed so the
 * rest of the scene still plays; then THAT scene alone is rewritten once by the model (regenScene) and the rewrite is linted too. Lessons from
 * the library and the built-in samples are never touched. */
function lintScene(i,{regen=true}={}){const sc=S.scenes[i];if(!sc)return null;
  const prefix=chainBefore(i).flatMap(j=>S.scenes[j].draw),r=Lint.lintScene(sc,Lint.knownAfter(prefix)),errs=Lint.errors(r);
  sc.draw=r.draw;sc.lint={errors:errs.length,warnings:r.issues.length-errs.length,removed:r.removed.length,moved:r.moved,renamed:r.renamed,issues:r.issues.map(x=>x.code+(x.index>=0?'@'+(x.index+1):''))};
  S.renderStats.lintErrors=(S.renderStats.lintErrors||0)+errs.length;
  if(r.issues.length)console.info('[lint] scene '+(i+1)+': '+sc.lint.issues.join(', ')+(r.moved?' (moved '+r.moved+')':'')+(r.renamed?' (renamed '+r.renamed+' ids)':''));
  if(regen&&errs.length&&!S.curated&&S.llm!=='demo'&&!sc.regen){
    sc.lintRegen=regenScene(i,sc,['the scene has errors that were removed: '+Lint.describe(r).join('; ')+'. Rewrite it so every element is valid and every arrow, tag or highlight points at a figure drawn earlier in this scene or already on the board']).catch(()=>{})}
  return r}

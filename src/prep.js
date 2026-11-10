/* While a lesson is being planned (3 to 15 seconds), the student is not left staring at a spinner:
 *   - a few quick questions about them (level, how they like to learn, the language for code in CS topics). They shape the lesson, and cost no extra waiting
 *     because the answers are only needed when the scenes start being written. Answers are remembered for next time.
 *   - a "Did you know?" card: general and computer science facts, plus three facts about the topic written by the model while the plan is made.
 * The facts are only trivia to pass the time. The lesson itself is still written by the strong model. */
const GENERAL_FACTS=[
  'Reviewing something after a day, then a few days, then a week helps it stay in memory far longer than cramming.',
  'Explaining an idea out loud in your own words is one of the quickest ways to find the gaps in what you know.',
  'Sunlight takes about eight minutes to reach the Earth.',
  'A day on Venus is longer than a year on Venus.',
  'Octopuses have three hearts.',
  'Trying to recall an answer before you look it up teaches you more than re-reading it.'];
const CS_FACTS=[
  'Binary search needs only about 20 steps to find one item among a million sorted items.',
  'In 1947 engineers found a real moth stuck in a Harvard Mark II relay and taped it into the logbook as the first actual case of a bug being found.',
  'The word "algorithm" comes from the name of the ninth-century mathematician al-Khwarizmi.',
  'Tony Hoare invented quicksort in 1959, while working on a machine translation project.',
  'Dijkstra said he designed his shortest-path algorithm in about twenty minutes, without pen and paper, while out shopping.',
  'The undo button in most programs is a stack: the last thing you did is the first thing undone.',
  'A hash table looks things up in constant time on average, which is why most languages build dictionaries and sets on one.',
  'Big O ignores constants: an algorithm that takes 2n steps and one that takes 100n steps are both O(n).',
  'Git stores your project history as a graph of commits.',
  'Without a base case, recursion keeps calling itself until the call stack is full: a stack overflow.'];
const PREP_Q=[
  {id:'age',label:'Who is learning?',opts:[['kid','A kid (under 12)'],['teen','A teenager'],['adult','An adult']]},
  {id:'level',label:'How much do you already know about this?',opts:[['new','Nothing yet'],['some','A little'],['basics','The basics']]},
  {id:'style',label:'What helps you learn best?',opts:[['analogy','Everyday analogies'],['example','A worked example'],['visual','Lots of pictures']]},
  {id:'code',cs:true,label:'Which language should the code use?',opts:[['python','Python'],['cpp','C++'],['java','Java'],['js','JavaScript'],['none','No code']]}];
const loadProfile=()=>{try{return JSON.parse(pref('profile'))||{}}catch(e){return{}}};
const shuffled=a=>a.map(v=>[Math.random(),v]).sort((x,y)=>x[0]-y[0]).map(x=>x[1]);

/* what the answers mean for the scene writer */
function profileHint(p){p=p||{};const out=[];
  const ag={kid:'AUDIENCE: a child of about 8 to 11. Talk like the host of a fun science show for kids (think Dr. Binocs): words a child knows, sentences under 15 words, start from an everyday moment (a drum, a slide, a bath), a "Whoa!" surprise in most scenes, no formulas or jargon unless drawn as a picture. Use the mascot in the first and last scene, a bubble for a funny aside or a thing that talks, bright colours, big icons, tag for parts.',
    teen:'AUDIENCE: a teenager: friendly and clear, a little humour, define every term, real-life examples they care about.'}[p.age];if(ag)out.push(ag);
  const lv={new:'The student is new to this topic: assume no prior knowledge, define every term, go slowly, use simple analogies.',some:'The student knows a little: give brief definitions, then spend the time on how and why.',basics:'The student knows the basics: do not re-teach them, go deeper, and cover edge cases, trade-offs and complexity.'}[p.level];if(lv)out.push(lv);
  const st={analogy:'Lean on everyday analogies.',example:'Teach mainly through one worked example traced step by step.',visual:'Use more drawings and fewer words.'}[p.style];if(st)out.push(st);
  const cd={python:'Write any code in Python.',cpp:'Write any code in C++.',java:'Write any code in Java.',js:'Write any code in JavaScript.',none:'Do not write code; describe the steps in plain words.'}[p.code];if(cd)out.push(cd);
  return out.length?'STUDENT PROFILE (follow the plan, but tune depth and examples to this student; you may merge or skip a beat they already know): '+out.join(' '):''}

/* startPrep(): shows the panel; the returned object lets teach() wait briefly for the answers and hide the panel when scenes start */
function startPrep(q,isCS,signal){
  const none={profile:async()=>({}),hide(){}};if(S.llm==='demo')return none;
  const panel=$('prep'),profile=loadProfile(),qs=PREP_Q.filter(x=>!x.cs||isCS),st={alive:true};
  const answered=()=>qs.every(x=>profile[x.id]);
  st.ready=new Promise(r=>st.resolve=r);if(answered())st.resolve();
  const note=$('prepNote'),groups=$('prepGroups');groups.replaceChildren();
  note.textContent=answered()?'Using your answers from last time. Change any of them if you like.':'A few quick questions while I plan your lesson. They only shape the lesson, you can skip them.';
  for(const x of qs){const row=document.createElement('div'),lab=document.createElement('span'),chips=document.createElement('div');row.className='prep-row';lab.textContent=x.label;chips.className='prep-chips';
    for(const[v,t]of x.opts){const b=document.createElement('button');b.type='button';b.className='chip';b.textContent=t;b.setAttribute('aria-pressed',String(profile[x.id]===v));
      b.onclick=()=>{profile[x.id]=v;pref('profile',JSON.stringify(profile));chips.querySelectorAll('.chip').forEach(c=>c.setAttribute('aria-pressed',String(c===b)));if(answered()){note.textContent='Thanks. I will write the lesson for you.';st.resolve()}};chips.appendChild(b)}
    row.append(lab,chips);groups.appendChild(row)}
  $('prepSkip').onclick=()=>{note.textContent='';st.resolve()};
  panel.hidden=false;
  // facts: general (and CS) first, then three about the topic as soon as the model has written them
  let facts=shuffled([...(isCS?CS_FACTS:[]),...GENERAL_FACTS]),i=0;
  const show=()=>{const t=$('factText');t.textContent=facts[i++%facts.length];t.classList.remove('swap');void t.offsetWidth;t.classList.add('swap')};
  show();st.timer=setInterval(show,7000);
  (async()=>{try{const sample=await getSample();if(!sample)return;let text='';
    await sample('Give 3 short, well-established, surprising facts related to this topic: "'+q+'". Reply with ONLY a JSON array of 3 strings, each under 22 words, no markdown.',{signal,cache:false,modelTier:'quick',onText:r=>{text=r.text}});
    const a=text.indexOf('['),b=text.lastIndexOf(']'),arr=JSON.parse(text.slice(a,b+1));
    const mine=(Array.isArray(arr)?arr:[]).filter(x=>typeof x==='string'&&x.trim()).map(x=>x.trim().slice(0,200)).slice(0,3);
    if(mine.length&&st.alive){facts=mine.concat(facts);i=0;show()}}catch(e){}})();
  const hide=()=>{if(!st.alive)return;st.alive=false;st.resolve();clearInterval(st.timer);panel.hidden=true;signal.removeEventListener('abort',hide)};
  signal.addEventListener('abort',hide,{once:true});
  return{
    // the scene writer waits for the answers, but never more than 8 seconds after the plan is ready ("Start now" skips the wait)
    async profile(){if(!answered()){note.textContent='Waiting a few seconds for your answers… or press Start now.'}
      await Promise.race([st.ready,sleepRaw(8000)]);return{...profile}},
    hide}}

/* Decision layer: decide(state, questions) -> [{answer, probabilities, confidence, verdict}].
 * A question is one of
 *   {type:'choice', options:[...], instructions, criteria?:{option: description}}
 *   {type:'score',  levels:[...],  instructions}              answer = the level index (0-based)
 *   {type:'yesno',  instructions}                             answer = true | false
 * Two interchangeable backends, switched by CONFIG.backend ('llm' | 'jev' | 'auto' = jev when the server has a TypeSafe key):
 *   llm  the lesson provider, strict JSON reply with a self-reported confidence
 *   jev  TypeSafe Jev through the server (POST /api/decide -> https://api.typesafe.ai/v1/systemone); the key never reaches the browser
 * verdict(confidence): 'act' above `act`, 'ask' between `ask` and `act`, 'escalate' below `ask` (the starting values of TypeSafe's published example).
 * Never use this to judge whether a science or maths claim is TRUE: that stays with the strong model.
 * Works in the browser (global `Decider`) and in Node (require), so the thresholds can be tested with fake backends. */
const Decider=(function(){
  const CONFIG={
    backend:'auto',                      // <- the one-line switch: 'llm' | 'jev' | 'auto'
    act:.85,ask:.6,timeoutMs:6000,
    gate:null,                           // scene gate (extra calls per scene): null = on only with jev, true/false forces it
    uses:{interrupt:{act:.85,ask:.6},route:{act:.85,ask:.6},icon:{act:.85,ask:.6},gate:{act:.85,ask:.6},answer:{act:.85,ask:.6}}};   // thresholds per use
  const backends={},state={jev:false};
  const register=(name,fn)=>{backends[name]=fn};
  const setAvailable=o=>Object.assign(state,o);
  const now=()=>typeof performance!=='undefined'?performance.now():Date.now();
  const clamp01=v=>Math.min(1,Math.max(0,+v||0));
  const hash=s=>{let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}return(h>>>0).toString(16)};
  function verdict(conf,use){const t=CONFIG.uses[use]||CONFIG,c=+conf||0;return c>t.act?'act':c>=t.ask?'ask':'escalate'}
  const pickBackend=()=>CONFIG.backend==='auto'?(state.jev&&backends.jev?'jev':'llm'):CONFIG.backend;
  const withTimeout=(p,ms)=>Promise.race([p,new Promise((_,no)=>setTimeout(()=>no(new Error('timeout')),ms))]);

  /* an answer that is not one of the offered answers is worthless: confidence 0 sends it down the escalate path */
  function normalize(q,raw){const bad={answer:null,probabilities:{},confidence:0};if(!raw||typeof raw!=='object')return bad;
    let a=raw.answer;const probs=raw.probabilities&&typeof raw.probabilities==='object'?raw.probabilities:{};
    if(q.type==='choice'){if(!q.options.includes(a))return bad}
    else if(q.type==='score'){a=typeof a==='string'?+a:a;if(!Number.isInteger(a)||a<0||a>=q.levels.length)return bad}
    else if(q.type==='yesno'){if(a==='yes'||a==='true')a=true;else if(a==='no'||a==='false')a=false;if(typeof a!=='boolean')return bad}
    else return bad;
    return{answer:a,probabilities:probs,confidence:clamp01(raw.confidence)}}

  async function decide(stateText,questions,opts={}){const t0=now(),name=pickBackend(),be=backends[name];let raw=null;
    try{if(!be)throw new Error('no backend '+name);raw=await withTimeout(be(String(stateText),questions),CONFIG.timeoutMs)}catch(e){raw=null}
    const ms=Math.round(now()-t0);
    return questions.map((q,i)=>{const o=normalize(q,raw&&raw[i]);o.verdict=verdict(o.confidence,opts.use);
      if(Decider.onDecision)try{Decider.onDecision({at:new Date().toISOString(),use:opts.use||null,backend:name,stateHash:hash(String(stateText)),
        question:{type:q.type,instructions:q.instructions||'',options:q.options||q.levels||null},answer:o.answer,probabilities:o.probabilities,confidence:o.confidence,verdict:o.verdict,latencyMs:ms})}catch(e){}
      return o})}

  /* ---- llm backend: prompt and strict-JSON parser ---- */
  function buildPrompt(stateText,questions){
    const qs=questions.map((q,i)=>(i+1)+'. ['+q.type+'] '+(q.instructions||'')+(q.type==='choice'?'\n   options: '+q.options.map(o=>o+(q.criteria&&q.criteria[o]?' ('+q.criteria[o]+')':'')).join('; '):q.type==='score'?'\n   levels (0-based): '+q.levels.map((l,k)=>k+' = '+l).join('; '):'')).join('\n');
    return 'You are a fast, careful classifier. Read the STATE and answer every QUESTION. Reply with ONLY a JSON array, one object per question, in order: {"answer":...,"probabilities":{...},"confidence":0.0-1.0}.\n'
      +'choice: answer is exactly one of the options; probabilities covers every option and sums to 1. score: answer is the 0-based level number; probabilities keyed by level number. yesno: answer is true or false; probabilities {"yes":p,"no":p}.\n'
      +'confidence is how sure you honestly are (0.5 = a coin flip). Never judge whether a scientific or mathematical claim is correct; only answer what is asked about the text.\n\nSTATE:\n'+stateText+'\n\nQUESTIONS:\n'+qs}
  function parseLLM(text,questions){let t=String(text||'').replace(/```(?:json)?/g,'');const a=t.indexOf('['),b=t.lastIndexOf(']');if(a<0||b<a)return null;
    try{const arr=JSON.parse(t.slice(a,b+1));return Array.isArray(arr)?questions.map((_,i)=>arr[i]):null}catch(e){return null}}

  /* ---- jev backend: request and response mapping (https://docs.typesafe.ai/api/system-one.md; a yes/no is called "noul" there) ---- */
  function toJev(questions){const q={};
    questions.forEach((x,i)=>{const k='q'+i,ins=x.instructions||'';
      q[k]=x.type==='choice'?{type:'choice',instructions:ins,criteria:Object.fromEntries(x.options.map(o=>[o,(x.criteria&&x.criteria[o])||o]))}
        :x.type==='score'?{type:'score',instructions:ins,criteria:x.levels}:{type:'noul',instructions:ins}});
    return q}
  function fromJev(answers,questions){answers=answers||{};
    return questions.map((x,i)=>{const a=answers['q'+i];if(!a)return null;
      if(x.type==='choice')return{answer:a.choice,probabilities:a.probabilities||{},confidence:a.confidence};
      if(x.type==='score'){const p=a.probabilities||{};let best=null;for(const k in p)if(best==null||p[k]>p[best])best=k;return{answer:best==null?null:+best,probabilities:p,confidence:a.confidence}}
      const p=clamp01(a.noul);return{answer:p>=.5,probabilities:{yes:p,no:1-p},confidence:Math.max(p,1-p)}})}   // a noul has no confidence field: how far from 0.5
  return{CONFIG,register,setAvailable,backend:pickBackend,decide,verdict,normalize,buildPrompt,parseLLM,toJev,fromJev,hash,onDecision:null}})();
if(typeof module!=='undefined')module.exports=Decider;

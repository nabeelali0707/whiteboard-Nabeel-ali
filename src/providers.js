/* ---------- providers: which LLM writes the lesson, which voice reads it ----------
 * The list comes from server.js (/api/config, only providers with a key in .env).
 * Inside claude.ai there is no server, but window.claude.use('sample') gives Claude directly.
 * With no provider selected, the built-in lessons are still available. */
const CONFIG=fetch('api/config').then(r=>r.ok?r.json():null).catch(()=>null).then(c=>c||{llm:[],tts:[]});
const CLAUDE=(window.claude&&window.claude.use?window.claude.use('sample'):Promise.resolve(null)).catch(()=>null);
function pref(k,v){try{if(v===undefined)return localStorage.getItem('wt-'+k);localStorage.setItem('wt-'+k,v)}catch(e){}return null}
function fillSel(sel,items,value){sel.replaceChildren();
  for(const [v,t] of items){const o=document.createElement('option');o.value=v;o.textContent=t;sel.appendChild(o)}
  sel.value=items.some(i=>i[0]===value)?value:(items[0]||[''])[0];sel.hidden=items.length<2;return sel.value}

/* ---------- LLM ---------- */
// Same shape as claude.ai's sample(): onText gets the WHOLE text so far, errors reject with {code,message}.
const serverSample=provider=>async(prompt,opts)=>{const aborted=()=>opts.signal&&opts.signal.aborted;let r,text='';
  try{r=await fetch('api/llm',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({provider,tier:opts.modelTier,prompt}),signal:opts.signal})}
  catch(e){throw aborted()?{code:'cancelled'}:{code:'network',message:'Cannot reach the local server. Is `npm run dev` running?'}}
  if(!r.ok)throw await r.json().catch(()=>({code:'upstream',message:'HTTP '+r.status}));
  const rd=r.body.getReader(),dec=new TextDecoder();
  try{for(;;){const{done,value}=await rd.read();if(done)break;const delta=dec.decode(value,{stream:true});text+=delta;opts.onText&&opts.onText({text,delta})}}
  catch(e){throw aborted()?{code:'cancelled',text}:{code:'network',text}}
  if(!text.trim())throw{code:'empty_completion'};
  return{text,truncated:false}};
async function getSample(){await PROVIDERS_READY;
  if(S.llm==='claude')return await CLAUDE;if(S.llm==='demo')return null;return serverSample(S.llm)}
function updateProviderMode(){const samplesOnly=S.llm==='demo';
  $('go').disabled=samplesOnly;$('q').disabled=samplesOnly;$('tier').disabled=samplesOnly;
  $('sampleNote').hidden=!samplesOnly;$('follow').classList.toggle('samples-only',samplesOnly)}

/* ---------- TTS ---------- */
// ponytail: in-memory cache of the last 40 clips, so replays and the prefetched next scene cost nothing
const ttsCache=new Map();
// ElevenLabs "Auto": Hindi lessons use the Hindi voice, everything else the English one
function resolveVoice(){const p=S.ttsList.find(x=>x.id===S.tts);
  if(p&&p.langVoices&&(!S.ttsVoice||S.ttsVoice==='auto')){const l=(S.lang||'en').toLowerCase().slice(0,2);return p.langVoices[l]||p.langVoices.en}
  return S.ttsVoice}
function fetchTTS(text){const voice=resolveVoice(),key=S.tts+'|'+voice+'|'+text;
  if(!ttsCache.has(key)){if(ttsCache.size>=40)ttsCache.delete(ttsCache.keys().next().value);
    ttsCache.set(key,fetch('api/tts',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({provider:S.tts,voice,text})})
      .then(async r=>{const j=await r.json().catch(()=>({code:'upstream',message:'HTTP '+r.status}));if(!r.ok)throw j;
        if(j.fellBackFrom&&!S.ttsFellBack&&!nativeVoice(S.lang)){S.ttsFellBack=true;setStatus('Your ElevenLabs voice needs a paid ElevenLabs plan, so a free voice is being used instead.');setTimeout(()=>{if($('status').firstChild&&!$('status').classList.contains('error'))clearStatus()},9000)}
        return{url:'data:'+j.mime+';base64,'+j.audio,times:Array.isArray(j.times)?j.times:null,fellBack:!!j.fellBackFrom}})
      .catch(e=>{ttsCache.delete(key);throw e}))}
  return ttsCache.get(key)}
function fillVoices(){const p=S.ttsList.find(x=>x.id===S.tts&&x.voices);
  if(p){const items=p.langVoices?[['auto','Auto: by lesson language']].concat(p.voices):p.voices;S.ttsVoice=fillSel($('voice'),items,pref('voice-'+p.id));return}
  const v=fillSel($('voice'),S.voices.map(v=>[v.name,v.name.replace(/Microsoft |Google /,'')+' ('+v.lang+')']),S.voice&&S.voice.name);
  S.voice=S.voices.find(x=>x.name===v)||null}
function setVoice(name){if(S.tts==='browser'){const v=S.voices.find(x=>x.name===name);if(v){S.voice=v;pref('voice',v.name)}}
  else{S.ttsVoice=name;pref('voice-'+S.tts,name)}}

/* ---------- pickers ---------- */
async function initProviders(){const[cfg,claude]=await Promise.all([CONFIG,CLAUDE]);
  const llm=(claude?[['claude','Claude (this page)']]:[]).concat(cfg.llm.map(p=>[p.id,p.label]),[['demo','Sample lessons only']]);
  S.llm=fillSel($('llm'),llm,pref('llm'));$('llm').hidden=false;
  S.ttsList=[{id:'browser',label:'Browser voice'}].concat(cfg.tts);
  S.tts=fillSel($('tts'),S.ttsList.map(p=>[p.id,p.label]),pref('tts'));fillVoices();
  updateProviderMode()}

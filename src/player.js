/* ---------- scenes ---------- */
const isTitle=e=>e.t==='text'&&e.size==='xl'&&Array.isArray(e.at)&&e.at[1]<1.5;
function normScene(o,first){const layout=typeof o.layout==='string'&&Layout.LAYOUTS.has(o.layout)?o.layout:'free',raw=Array.isArray(o.draw)?o.draw.filter(e=>e&&typeof e==='object').slice(0,14):[],draw=Layout.arrange(raw,layout);
  // a new headline at the top means a new slide: never print it over the old one
  return{say:String(o.say||'').slice(0,420),clear:first||draw.some(isTitle)||!!o.clear,draw,pause:clamp(+o.pause||0,0,4),beat:clamp(Math.round(+o.beat)||0,0,99),inserted:false,...(layout!=='free'?{layout}:{}),...(o.placed||raw.some(e=>typeof e.at==='string'&&Layout.SLOTS[e.at])?{placed:true}:{})}}
function prevTrack(i){let j=i-1;while(j>=0&&S.scenes[j].inserted!==S.scenes[i].inserted)j--;return j}
function chainBefore(i){const ins=S.scenes[i].inserted,out=[];if(S.scenes[i].clear)return out;
  for(let j=i-1;j>=0;j--){if(S.scenes[j].inserted!==ins)continue;out.unshift(j);if(S.scenes[j].clear)break}
  return out}
/* Decide from the known prefix only; stored rewrites replay the same while streaming or offline. */
function crowdScene(i){const sc=S.scenes[i];if(!sc||sc.clear||sc.crowdingChecked)return false;sc.crowdingChecked=true;
  const prefix=chainBefore(i).flatMap(j=>S.scenes[j].draw),draw=Layout.crowding(prefix,sc.draw);if(!draw)return false;
  sc.clear=true;sc.draw=draw;console.info('[layout] scene '+(i+1)+' crowding: fresh board retaining referenced elements');return true}
async function rebuildBefore(i,tok=S.token){crowdScene(i);await fontsReady();if(tok!==S.token)return;clearNow();for(const j of chainBefore(i)){if(tok!==S.token)return;S.drawScene=j;for(const el of S.scenes[j].draw)await drawEl(el,tok,true)}}
async function renderThrough(i){crowdScene(i);await fontsReady();clearNow();for(const j of chainBefore(i).concat([i])){S.drawScene=j;for(const el of S.scenes[j].draw)await drawEl(el,S.token,true)}S.idx=i;setCaption(S.scenes[i].say,true);renderTimeline()}

/* ---------- UI helpers ---------- */
function setStatus(text,kind,stopBtn){const s=$('status');s.className='status'+(kind==='error'?' error':'');s.replaceChildren();
  if(kind==='busy'){const sp=document.createElement('span');sp.className='spin';s.appendChild(sp)}
  const t=document.createElement('span');t.textContent=text;s.appendChild(t);
  if(stopBtn){const b=document.createElement('button');b.type='button';b.className='btn';b.textContent='Stop';b.onclick=()=>{if(S.genCtl)S.genCtl.abort();if(S.fCtl)S.fCtl.abort()};s.appendChild(b)}
  s.hidden=false}
function clearStatus(){$('status').hidden=true}
function showOverlay(t){$('overlayText').textContent=t;$('overlay').hidden=false}
function hideOverlay(){$('overlay').hidden=true}
/* captions show one short phrase at a time (karaoke style), so they never cover half the drawing */
function setCaption(text,full){const c=$('caption');c.className='caption';c.replaceChildren();S.hl=-1;c.dir=RTL_RE.test(text)?'rtl':'ltr';
  const re=/\S+/g;let m,k=0,n=0;while((m=re.exec(text))){const w=document.createElement('span');w.className='w'+(full?' on':'');w.dataset.s=m.index;w.dataset.k=k;w.textContent=m[0];c.appendChild(w);c.appendChild(document.createTextNode(' '));
    if(++n>=9||(n>=3&&/[.,!?;:—।]$/.test(m[0]))){k++;n=0}}
  showChunk(c.querySelectorAll('.w'),0)}
const showChunk=(ws,i)=>{const k=ws[i]?ws[i].dataset.k:'0';ws.forEach(w=>{w.hidden=w.dataset.k!==k})};
function highlight(pos){const ws=$('caption').querySelectorAll('.w');let n=0;ws.forEach(w=>{if(+w.dataset.s<=pos)n++});
  if(n!==S.hl){S.hl=n;ws.forEach((w,i)=>w.classList.toggle('on',i<n));showChunk(ws,Math.min(Math.max(n-1,0),ws.length-1))}}
/* what the plan says this scene is for, shown as the progress bar tooltip */
function sceneTip(i){const sc=S.scenes[i],pl=S.plan,n=pl&&pl.beats?pl.beats.length:0;if(sc&&sc.inserted)return'Your question';let t='Scene '+(i+1);
  if(n){const b=sc&&sc.beat>0?sc.beat-1:Math.min(i,n-1);if(pl.beats[b])t+=': '+pl.beats[b]}return t}
/* Every scene has a duration, like a clip on a HyperFrames timeline: estimated from the narration (15 characters a second, plus the 1 s
 * hold and the pause) until it has played once, then measured. Seconds at 1x; shown at the current speed. */
const sceneSecs=sc=>sc.dur||sc.say.length/15+1+sc.pause;
const clock=s=>Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0');
function clockNow(){const i=Math.max(0,S.idx),before=S.scenes.slice(0,i).reduce((t,sc)=>t+sceneSecs(sc),0),
    cur=S.sp&&S.idx>=0?Math.min(S.sp.elapsed*S.speed,sceneSecs(S.scenes[i])):S.seekPos&&S.seekPos.scene===i&&!S.playing?S.seekPos.local:0,total=S.scenes.reduce((t,sc)=>t+sceneSecs(sc),0);
  return{i,before,cur,total}}
function metaText(){if(!S.scenes.length)return'';const{i,before,cur,total}=clockNow(),more=S.streaming?'+':'';
  return'Scene '+(i+1)+' of '+S.scenes.length+more+' · '+clock((before+cur)/S.speed)+' / '+clock(total/S.speed)+more}
/* the scrubber: 0..1000 over the whole lesson. Dragging seeks (seekTo); while playing it follows the clock. */
let scrubbing=false;
function syncSeek(){const r=$('seek');if(!r)return;r.disabled=!S.scenes.length;if(scrubbing||!S.scenes.length)return;const{before,cur,total}=clockNow();r.value=total>0?Math.round((before+cur)/total*1000):0}
function renderTimeline(){const tl=$('timeline');tl.replaceChildren();
  S.scenes.forEach((sc,i)=>{const b=document.createElement('button');b.type='button';b.className='seg'+(i===S.idx?' cur':i<S.idx?' past':'')+(sc.inserted?' ins':'');b.style.flexGrow=sceneSecs(sc).toFixed(1);   // segment width = scene length
    b.title=sceneTip(i);b.setAttribute('aria-label','Go to scene '+(i+1)+(S.plan?': '+sceneTip(i).replace(/^[^:]*: /,''):''));if(i===S.idx)b.setAttribute('aria-current','step');b.onclick=()=>jumpTo(i);tl.appendChild(b)});
  if(S.streaming||S.ins){const p=document.createElement('span');p.className='seg pending';p.style.flexGrow='3';tl.appendChild(p)}
  $('meta').textContent=S.metaShown=metaText();syncSeek();
  $('follow').hidden=!S.scenes.length;updateButtons()}
function updateButtons(){const has=S.scenes.length>0;$('prev').disabled=!has||S.idx<=0;$('next').disabled=!has||S.idx>=S.scenes.length-1;$('replay').disabled=!has;$('play').disabled=!has;
  const busy=S.fBusy;$('fq').disabled=busy;$('fgo').disabled=busy;document.querySelectorAll('[data-f]').forEach(b=>b.disabled=busy);
  const pl=S.playing&&!S.paused;$('playIcon').innerHTML=pl?'<path d="M6 4h4v16H6zM14 4h4v16h-4z"/>':'<path d="M7 4v16l13-8z"/>';$('play').setAttribute('aria-label',pl?'Pause':'Play')}

/* ---------- speech ---------- */
const PREF=/natural|aria|jenny|google us english|samantha|daniel|google uk english|premium|enhanced/i;
function loadVoices(){if(!('speechSynthesis' in window))return;const vs=speechSynthesis.getVoices();if(!vs.length)return;
  const sorted=vs.slice().sort((a,b)=>(b.lang.startsWith('en')-a.lang.startsWith('en'))||a.name.localeCompare(b.name));S.voices=sorted;
  const saved=pref('voice');
  S.voice=sorted.find(v=>v.name===saved)||sorted.find(v=>v.lang.startsWith('en')&&PREF.test(v.name))||sorted.find(v=>v.lang.startsWith('en'))||sorted[0];
  if(S.tts==='browser')fillVoices()}
// a good native browser voice for a non-English lesson (Edge's natural voices, Chrome's Google voices), or null
function nativeVoice(lang){const l=(lang||'en').toLowerCase().slice(0,2);if(l==='en')return null;const v=voiceFor(l);return v&&/natural|online|google/i.test(v.name)?v:null}
function voiceFor(lang){const l=(lang||'en').toLowerCase().slice(0,2);if(S.voice&&S.voice.lang.toLowerCase().startsWith(l))return S.voice;
  const c=S.voices.filter(v=>v.lang.toLowerCase().startsWith(l));return c.find(v=>PREF.test(v.name))||c[0]||null}
function startSpeech(text,tok){const sp={elapsed:0,char:0,charAt:0,done:false,timer:true,started:false,cps:15*S.speed,len:text.length,stop:false};
  if(S.muted)return sp;
  if(S.tts!=='browser'){sp.timer=false;cloudSpeak(sp,text,tok)}else browserSpeak(sp,text,tok);
  return sp}
/* Cloud voice: an <audio> clip from /api/tts. Position comes from per-character timestamps when the
 * provider sends them (ElevenLabs), else from currentTime/duration. Any failure falls back to the browser voice. */
async function cloudSpeak(sp,text,tok){let a;
  try{a=await fetchTTS(text)}catch(e){if(tok!==S.token||sp.timer)return;console.warn('[tts]',e);
    if(!S.ttsWarned){S.ttsWarned=true;setStatus('The '+S.tts+' voice failed ('+((e&&(e.message||e.code))||'error').slice(0,120)+'). Using the browser voice instead.','error')}
    browserSpeak(sp,text,tok);return}
  if(tok!==S.token||sp.timer)return;
  if(a.fellBack&&nativeVoice(S.lang)){   // the chosen cloud voice is not allowed on this plan: a native browser voice beats an English voice reading Hindi
    if(!S.ttsNative){S.ttsNative=true;setStatus('Your ElevenLabs voice for this language needs a paid ElevenLabs plan, so your browser’s '+nativeVoice(S.lang).name.replace(/Microsoft |Google | Online \(Natural\)/g,'')+' voice is reading this lesson.')}
    browserSpeak(sp,text,tok);return}
  const au=new Audio(a.url);au.playbackRate=S.speed;S.audio=au;sp.audio=au;sp.times=a.times;
  if(window.__rec){try{const src=__rec.ac.createMediaElementSource(au);src.connect(__rec.dest);src.connect(__rec.ac.destination)}catch(e){}}   // recording: the voice also goes into the video
  au.onplaying=()=>{sp.started=true};
  au.onended=()=>{if(tok===S.token&&!sp.timer)sp.done=true};
  au.onerror=()=>{if(tok===S.token)sp.timer=true};
  if(!S.paused)au.play().catch(()=>{if(tok===S.token)sp.timer=true})}
function audioChar(sp){const t=sp.audio.currentTime,T=sp.times;
  if(T&&T.length){let i=0;while(i<T.length&&T[i]<=t)i++;return i}
  const d=sp.audio.duration;return isFinite(d)&&d>0?t/d*sp.len:0}
function browserSpeak(sp,text,tok){sp.timer=true;
  if('speechSynthesis' in window&&window.SpeechSynthesisUtterance){sp.timer=false;
    try{speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(text);u.rate=clamp(S.speed,.6,2);u.lang=S.lang||'en';
      const v=voiceFor(S.lang);if(v){u.voice=v;u.lang=v.lang}
      u.onstart=()=>{sp.started=true};
      u.onboundary=e=>{if(tok!==S.token||sp.timer)return;if(e.name&&e.name!=='word')return;sp.char=e.charIndex;sp.charAt=sp.elapsed};
      u.onend=()=>{if(tok===S.token&&!sp.timer)sp.done=true};
      u.onerror=()=>{if(tok===S.token)sp.timer=true};
      setTimeout(()=>{if(tok===S.token)try{speechSynthesis.speak(u)}catch(e){sp.timer=true}},60);
      setTimeout(()=>{if(tok===S.token&&!sp.started&&!sp.timer&&!S.paused){sp.timer=true;try{speechSynthesis.cancel()}catch(e){}}},3200)
    }catch(e){sp.timer=true}}}
const spPos=sp=>sp.done?1e9:sp.char+(sp.elapsed-sp.charAt)*sp.cps;
const spFinished=sp=>sp.done||(sp.timer&&spPos(sp)>=sp.len+sp.cps*.5);
function startClock(sp,tok){let last=null;
  function step(t){if(tok!==S.token||sp.stop)return;if(last==null)last=t;const dt=(t-last)/1000;last=t;
    if(!S.paused&&(sp.timer||sp.started))sp.elapsed+=dt;
    if(sp.audio&&sp.started&&!sp.timer){sp.char=audioChar(sp);sp.charAt=sp.elapsed}
    const pos=spPos(sp);highlight(pos);const mt=metaText();if(mt!==S.metaShown){$('meta').textContent=S.metaShown=mt;syncSeek()}
    $('timeline').style.setProperty('--progress',Math.min(100,Math.floor(pos/sp.len*100))+'%');requestAnimationFrame(step)}
  requestAnimationFrame(step)}
const computeCues=sc=>Timeline.cues(sc);   // src/timeline.js: the same cue times drive playback, seeking and the offline critic

/* How long a drawing may take: until the voice reaches the next element's cue (khan-explainer: the voice sets the timing, so the pen
 * never runs ahead of or behind the words). Exact with per-character timestamps (ElevenLabs); otherwise the voice's measured pace. */
function drawBudget(sp,from,to){const T=sp.times;
  if(T&&T.length){const a=T[Math.min(from|0,T.length-1)],b=T[Math.min(to|0,T.length-1)];if(b>a)return(b-a)*1000*.9}
  const cps=sp.charAt>0.8&&sp.char>12?sp.char/sp.charAt:15*S.speed;   // browser voice: characters per second measured from its word events so far
  return(to-from)/cps*S.speed*1000*.85}
/* ---------- playback ---------- */
async function playScene(i,tok){const sc=S.scenes[i];S.idx=i;S.sp=null;$('timeline').style.setProperty('--progress','0%');renderTimeline();setCaption(sc.say);
  if(sc.clear)await clearBoard(tok);else if(S.boardIdx!==prevTrack(i))await rebuildBefore(i,tok);
  if(tok!==S.token)return;
  if(typeof waitGate==='function'){startGate(i+1);await waitGate(i);if(tok!==S.token)return}   // scene gate: checked ahead, waits at most 0.4 s
  if(sc.lintRegen){await Promise.race([sc.lintRegen,sleepRaw(1500)]);if(tok!==S.token)return}   // a scene being rewritten after lint gets a moment, never a stall
  await preflight(i,tok);if(tok!==S.token)return;S.drawScene=i;   // clear:true scenes are test-drawn invisibly and corrected first
  const sp=startSpeech(sc.say,tok);S.sp=sp;startClock(sp,tok);const cues=computeCues(sc);
  if(!S.muted&&S.tts!=='browser')for(const nx of S.scenes.slice(i+1,i+3))fetchTTS(nx.say).catch(()=>{});   // prefetch two ahead: no gap between scenes
  for(let k=0;k<sc.draw.length;k++){await until(()=>spPos(sp)>=cues[k]||spFinished(sp),tok);if(tok!==S.token)return;const gap=drawBudget(sp,Math.max(cues[k],spPos(sp)),k+1<cues.length?cues[k+1]:sp.len);   // the last drawing gets the rest of the sentence
    await drawEl(sc.draw[k],tok,false,gap);if(tok!==S.token)return}
  afterScene(i);
  await until(()=>spFinished(sp),tok);if(tok!==S.token)return;
  if(S.vb){await camera(null,1,tok);if(tok!==S.token)return}   // a zoomed camera eases back out before the next scene
  sc.dur=Math.round((sp.elapsed*S.speed+1+sc.pause)*10)/10;   // measured: replaces the estimate on the timeline
  await tween(1000+sc.pause*1000,()=>{},tok);sp.stop=true;if(tok!==S.token)return;S.boardIdx=i;highlight(1e9)}
async function run(start){const tok=++S.token;S.paused=false;S.playing=true;board.classList.remove('paused');hideOverlay();updateButtons();
  try{for(let i=start;;i++){
      if(tok!==S.token)return;
      if(i>=S.scenes.length&&S.streaming)setCaptionWait();
      while(tok===S.token&&i>=S.scenes.length&&S.streaming)await sleepRaw(80);
      while(tok===S.token&&S.ins&&i===S.ins.next)await sleepRaw(80);
      if(tok!==S.token)return;if(i>=S.scenes.length)break;
      await playScene(i,tok);if(S.scenes[i]&&S.scenes[i].stopAfter)break}   // a quiz example plays alone, then waits
    if(tok===S.token){S.playing=false;updateButtons()}
  }catch(e){console.error(e);if(tok===S.token){S.playing=false;updateButtons()}}}
function setCaptionWait(){const c=$('caption');c.className='caption idle';c.textContent='Writing the next scene…'}
function stopAudio(){if(S.audio){S.audio.pause();S.audio=null}}
function stopAll(){S.token++;try{speechSynthesis.cancel()}catch(e){}stopAudio();penHide();autoPaused=false;S.playing=S.paused=false;S.boardIdx=-2;board.classList.remove('paused')}
function pause(){if(!S.playing)return;S.paused=true;try{speechSynthesis.pause()}catch(e){}if(S.audio)S.audio.pause();board.classList.add('paused');updateButtons()}
let autoPaused=false;
function resume(){autoPaused=false;S.paused=false;try{speechSynthesis.resume()}catch(e){}if(S.audio&&!S.audio.ended)S.audio.play().catch(()=>{});board.classList.remove('paused');updateButtons()}
/* Screenshots, alt-tab, devtools: the browser freezes animation frames but the voice keeps talking, so the board drifts behind it.
 * Pause on blur and resume on return so they never separate. */
function autoPause(){if(S.playing&&!S.paused){autoPaused=true;pause()}}
addEventListener('blur',autoPause);document.addEventListener('visibilitychange',()=>{if(document.hidden)autoPause()});
addEventListener('focus',()=>{if(autoPaused)resume()});

/* ---------- seeking: the board at any instant (src/timeline.js) ----------
 * Shows exactly what the lesson looks like at second t (at 1x), paused: earlier scenes of the chain redrawn, this scene's finished drawings
 * in place, the drawing in progress part-drawn with the pen on it, the caption at the word being spoken. Play then restarts that scene
 * (a voice cannot start mid-sentence). Newer seeks cancel older ones through the same token as everything else. */
let seekSerial=0;
function timelineNow(){return Timeline.build(S.scenes)}
async function seekTo(t,opt={}){if(!S.scenes.length)return null;const tl=timelineNow(),pos=Timeline.at(tl,t);if(!pos)return null;
  const my=++seekSerial;stopAll();S.paused=true;const tok=S.token,i=pos.scene,sc=S.scenes[i];
  await fontsReady();if(tok!==S.token||my!==seekSerial)return null;
  crowdScene(i);clearNow();for(const j of chainBefore(i)){S.drawScene=j;for(const el of S.scenes[j].draw)await drawEl(el,tok,true);if(tok!==S.token||my!==seekSerial)return null}
  S.drawScene=i;penHide();const last=sc.draw.length;
  for(let k=0;k<last;k++){const done=pos.done.includes(k),now=pos.active&&pos.active.index===k;if(!done&&!now)continue;
    await drawEl(sc.draw[k],tok,true,undefined,now?pos.active.p:undefined);if(tok!==S.token||my!==seekSerial)return null}
  S.idx=i;S.boardIdx=-2;setCaption(sc.say,false);highlight(pos.char);S.seekPos=pos;
  $('timeline').style.setProperty('--progress',Math.min(100,Math.floor(pos.char/Math.max(1,sc.say.length)*100))+'%');renderTimeline();
  if(opt.keepPen!==true&&!pos.active)penHide();return pos}
function jumpTo(i){if(i<0||i>=S.scenes.length)return;stopAll();run(i)}
function togglePlay(){if(!S.scenes.length)return;
  if(S.playing){S.paused?resume():pause()}else jumpTo(S.idx>=S.scenes.length-1&&!S.streaming?0:Math.max(S.idx,0))}

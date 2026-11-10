/* App shell: hash views, library management, full screen, theme, accent, optional account sync.
 * Loaded last. Wraps teach(), startSample() and renderTimeline() from the player files. */
const VIEWS={learn:'Learn',library:'Library',settings:'Settings',help:'Help & shortcuts'};
const LIB_KEY='wt-lessons',LIB_MAX=200;   // the old localStorage key, now only read once to migrate
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/* The library lives in IndexedDB (no 5 MB cap). It is held in memory so the rest of the app stays synchronous; writes are queued behind each other. */
let LIB=[],saving=Promise.resolve(),idbOk=true;
const readLib=()=>LIB.slice();
const writeLib=a=>{LIB=a.slice(0,LIB_MAX);persistLib();renderRecent();if(!$('v-library').hidden)renderLibrary()};
const idb=(()=>{let db=null;
  const open=()=>db||(db=new Promise((ok,no)=>{const r=indexedDB.open('whiteboard-teacher',1);r.onupgradeneeded=()=>r.result.createObjectStore('lessons',{keyPath:'id'});r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)}));
  const tx=async(mode,fn)=>{const d=await open();return new Promise((ok,no)=>{const t=d.transaction('lessons',mode),req=fn(t.objectStore('lessons'));t.oncomplete=()=>ok(req&&req.result);t.onerror=()=>no(t.error);t.onabort=()=>no(t.error)})};
  return{all:()=>tx('readonly',s=>s.getAll()),replace:l=>tx('readwrite',s=>{s.clear();l.forEach(x=>s.put(x));return null})}})();
function persistLib(){const snap=LIB.slice();saving=saving.then(()=>idb.replace(snap)).catch(()=>{idbOk=false;   // IndexedDB blocked (private window): fall back to a small localStorage copy
  try{localStorage.setItem(LIB_KEY,JSON.stringify(snap.slice(0,30)))}catch(e){toast('Could not save lessons in this browser.')}})}
const libReady=(async()=>{let rows=[];
  try{rows=await idb.all()}catch(e){idbOk=false}
  let old=[];try{old=JSON.parse(localStorage.getItem(LIB_KEY))||[]}catch(e){}
  const have=new Set(rows.map(r=>r.id));rows=rows.concat(old.filter(o=>o&&o.id!==undefined&&!have.has(o.id)));
  rows=rows.map(l=>UUID.test(l.id)?l:{...l,id:crypto.randomUUID()});   // older saves used numeric ids
  LIB=LIB.concat(rows.filter(r=>!LIB.some(x=>x.id===r.id))).sort((x,y)=>y.ts-x.ts).slice(0,LIB_MAX);
  if(old.length&&idbOk){persistLib();await saving;if(idbOk)try{localStorage.removeItem(LIB_KEY)}catch(e){}}   // moved: the old copy goes once the new one is safe
  renderRecent();if(!$('v-library').hidden)renderLibrary()})();
const curView=()=>{const v=location.hash.replace(/^#\/?/,'');return v in VIEWS?v:'learn'};
let rev=0;   // bumped whenever the board is taken over (new lesson, open, sample): a lesson still being written must not be saved over it

/* ---------- toast ---------- */
let toastTimer;
/* the page checks now and then (and whenever the tab comes back) whether the app's files changed since it loaded: restarting the server does not reload an open tab */
CONFIG.then(c=>{const mine=c.build;if(!mine)return;let told=false;
  const check=()=>{if(told||document.hidden)return;fetch('api/config').then(r=>r.json()).then(n=>{if(n.build&&n.build!==mine&&!told){told=true;toast('A new version of the app is ready.','Reload',()=>location.reload(),600000)}}).catch(()=>{})};
  setInterval(check,60000);document.addEventListener('visibilitychange',check)});
function toast(msg,act,fn,ms=6000){$('toastMsg').textContent=msg;const b=$('toastAct');b.hidden=!act;if(act){b.textContent=act;b.onclick=()=>{$('toast').hidden=true;fn()}}
  $('toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>{$('toast').hidden=true},ms)}

/* ---------- Learn: ask screen -> loading -> video player ---------- */
const vp=$('player'),screen=$('screen');
let mode='ask';
function setMode(m){mode=m;$('askpane').hidden=m!=='ask';const w=$('playwrap');w.classList.toggle('holdoff',m!=='play');
  if(m==='play'){w.classList.remove('enter');void w.offsetWidth;w.classList.add('enter')}
  else{renderResume();if(document.fullscreenElement)document.exitFullscreen();if(S.playing&&!S.paused)pause()}}
function renderResume(){const has=S.scenes.length>0;$('resume').hidden=!has;
  if(has){$('resumeT').textContent=S.title||'Current lesson';$('resumeM').textContent='Scene '+Math.max(1,S.idx+1)+' of '+S.scenes.length+(S.streaming?' · still being written':'')}}
$('resumeBtn').onclick=()=>{setMode('play');if(S.playing&&S.paused)resume()};
$('back').onclick=()=>newLesson();
// Learn in the sidebar and the logo always open the question box; a running lesson waits behind a Resume card
document.querySelectorAll('.nav [data-view=learn],.brand').forEach(a=>a.addEventListener('click',e=>{e.preventDefault();if(location.hash!=='#/')location.hash='#/';showView();setMode('ask');$('q').focus()}));

screen.addEventListener('click',e=>{if(e.target.closest('#overlay'))return;
  if(S.llm!=='demo'&&e.target.classList.contains('hit')){const E=S.els.find(x=>x.hit===e.target);if(E)return pickElement(E)}
  togglePlay()});
screen.addEventListener('dblclick',e=>{if(!e.target.closest('#overlay,.hit'))toggleFs()});
$('cc').onclick=()=>{const off=vp.classList.toggle('cc-off');$('cc').setAttribute('aria-pressed',String(!off));pref('cc',off?'off':'on')};
if(pref('cc')==='off'){vp.classList.add('cc-off');$('cc').setAttribute('aria-pressed','false')}


/* ---------- views ---------- */
function setTitle(){const v=curView();document.title=(v==='learn'?(S.title?S.title+' · ':''):VIEWS[v]+' · ')+'Whiteboard Teacher'}
function showView(){const v=curView();
  for(const n in VIEWS){const el=$('v-'+n);if(n==='learn')el.classList.toggle('off',v!=='learn');else el.hidden=n!==v}   // the board stays laid out so text can be measured
  document.querySelectorAll('.nav a').forEach(a=>{if(a.dataset.view===v)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')});
  $('crumb').textContent=VIEWS[v];setTitle();
  if(v!=='learn'){if(S.playing&&!S.paused)pause();if(document.fullscreenElement)document.exitFullscreen()}
  if(v==='library')renderLibrary();
  const cur=$('v-'+v);cur.classList.remove('in');void cur.offsetWidth;cur.classList.add('in');   // page enter animation
  scrollTo(0,0)}
addEventListener('hashchange',showView);
const goLearn=()=>{if(curView()!=='learn'){location.hash='#/';showView()}};
const rtRaw=renderTimeline;renderTimeline=function(){rtRaw();setTitle();$('vTitle').textContent=S.title||'';if(mode==='ask')renderResume()};   // tab title and player title follow the lesson
const ubRaw=updateButtons;updateButtons=function(){ubRaw();vp.dataset.state=!S.scenes.length?'empty':S.playing&&!S.paused?'playing':'paused'};
addEventListener('beforeunload',e=>{if(S.genBusy){e.preventDefault();e.returnValue=''}});   // a lesson is still being written

/* ---------- full screen (board, caption, controls and the question box go together) ---------- */
const player=vp;
function toggleFs(){if(document.fullscreenElement)document.exitFullscreen();else if(player.requestFullscreen)player.requestFullscreen().catch(()=>{})}
if(!document.fullscreenEnabled)$('fs').hidden=true;
$('fs').onclick=toggleFs;
document.addEventListener('fullscreenchange',()=>{const on=document.fullscreenElement===player;$('fs').setAttribute('aria-pressed',String(on));$('fs').title=on?'Exit full screen (F)':'Full screen (F)';$('fs').setAttribute('aria-label',on?'Exit full screen':'Full screen')});

/* ---------- keyboard ---------- */
// the player's own handler (generate.js) listens on document; on other pages Space and arrows must not drive the hidden board
addEventListener('keydown',e=>{if(curView()!=='learn'&&(e.key===' '||e.key==='ArrowLeft'||e.key==='ArrowRight'))e.stopPropagation()},true);
document.addEventListener('keydown',e=>{if(e.ctrlKey||e.metaKey||e.altKey||(e.target.closest&&e.target.closest('input,select,textarea')))return;
  const k=e.key.toLowerCase();
  if(k==='/'){e.preventDefault();goLearn();setMode('ask');$('q').focus()}
  else if(curView()!=='learn'||mode!=='play')return;
  else if(k==='k'){e.preventDefault();togglePlay()}
  else if(k==='f'){e.preventDefault();toggleFs()}
  else if(k==='m')$('mute').click()
  else if(k==='c')$('cc').click()});

/* ---------- theme ---------- */
function applyTheme(t){const r=document.documentElement;if(t==='light'||t==='dark')r.dataset.theme=t;else delete r.dataset.theme;
  document.querySelectorAll('[data-theme-set]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.themeSet===t)))}
const savedTheme=()=>{const t=pref('theme');return t==='light'||t==='dark'?t:'system'};
document.querySelectorAll('[data-theme-set]').forEach(b=>b.onclick=()=>{pref('theme',b.dataset.themeSet);applyTheme(b.dataset.themeSet)});
$('themeBtn').onclick=()=>{const dark=document.documentElement.dataset.theme==='dark'||(!document.documentElement.dataset.theme&&matchMedia('(prefers-color-scheme: dark)').matches);
  const t=dark?'light':'dark';pref('theme',t);applyTheme(t)};
applyTheme(savedTheme());

/* accent: one hue drives every color token (see :root in styles.css) */
const HUES=[['Teal',175],['Blue',215],['Lavender',253],['Green',145],['Amber',38],['Rose',340]],DEFAULT_HUE=175;
const hexOf=(h,l=62)=>{const a=.75*Math.min(l/100,1-l/100),f=n=>{const k=(n+h/30)%12;return Math.round(255*(l/100-a*Math.max(-1,Math.min(k-3,9-k,1))))};return'#'+[f(0),f(8),f(4)].map(v=>v.toString(16).padStart(2,'0')).join('')};
const hueOf=hex=>{const[r,g,b]=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255),mx=Math.max(r,g,b),d=mx-Math.min(r,g,b);if(!d)return null;   // a grey has no hue
  const h=mx===r?((g-b)/d)%6:mx===g?(b-r)/d+2:(r-g)/d+4;return Math.round((h*60+360)%360)};
const savedHue=()=>{const v=pref('hue');return v===null||v===''||isNaN(+v)?DEFAULT_HUE:+v};
function applyHue(h,save){document.documentElement.style.setProperty('--h',h);if(save)pref('hue',h);
  document.querySelectorAll('.sw').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.h===h)));$('customHue').value=hexOf(h)}
for(const[name,hue]of HUES){const b=document.createElement('button');b.type='button';b.className='sw';b.dataset.h=hue;
  b.style.background='hsl('+hue+' 90% 78%)';b.title=name;b.setAttribute('aria-label',name+' accent');b.onclick=()=>applyHue(hue,true);$('swatches').insertBefore(b,$('swatches').lastElementChild)}   // swatches first, custom picker last
$('customHue').addEventListener('input',e=>{const h=hueOf(e.target.value);if(h!==null)applyHue(h,true)});
applyHue(savedHue());

/* ---------- accessibility: motion and caption size ---------- */
function applyMotion(m){const sys=matchMedia('(prefers-reduced-motion: reduce)').matches,r=document.documentElement;
  S.reduce=m==='reduce'||(m!=='full'&&sys);if(m==='system')delete r.dataset.motion;else r.dataset.motion=m;
  document.querySelectorAll('[data-motion-set]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.motionSet===m)))}
document.querySelectorAll('[data-motion-set]').forEach(b=>b.onclick=()=>{pref('motion',b.dataset.motionSet);applyMotion(b.dataset.motionSet)});
applyMotion(['reduce','full'].includes(pref('motion'))?pref('motion'):'system');
matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change',()=>applyMotion(['reduce','full'].includes(pref('motion'))?pref('motion'):'system'));
function applyCaps(k){document.documentElement.style.setProperty('--capk',k);document.querySelectorAll('[data-caps-set]').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.capsSet===+k)))}
document.querySelectorAll('[data-caps-set]').forEach(b=>b.onclick=()=>{pref('capk',b.dataset.capsSet);applyCaps(b.dataset.capsSet)});
applyCaps(+pref('capk')||1);

/* ---------- taking over the board ---------- */
const IDLE='Ask a question above and your teacher will explain it here, drawing as they talk.';
function release(){rev++;S.plan=null;S.curated=false;stopAll();if(S.genCtl)S.genCtl.abort();if(S.fCtl)S.fCtl.abort();S.genCtl=S.fCtl=null;S.streaming=S.genBusy=S.fBusy=false;S.ins=null;clearFocus();$('quizClose').click();clearStatus();hideOverlay()}
function newLesson(){const was=S.genBusy;release();S.scenes=[];S.idx=-1;S.title='';S.lang='en';clearNow();renderTimeline();
  const c=$('caption');c.className='caption idle';c.textContent=IDLE;$('meta').textContent='';
  goLearn();setMode('ask');$('q').value='';$('q').focus();if(was)toast('Stopped the lesson that was being written.')}
function openLesson(l){release();S.plan=l.plan||null;S.title=l.title;S.lang=l.lang||'en';S.scenes=l.scenes.map((o,i)=>normScene(o,i===0));S.idx=-1;renderTimeline();goLearn();setMode('play');run(0)}
const startSampleRaw=startSample;startSample=function(a,smp){release();S.plan=(smp||SAMPLE).plan||null;goLearn();setMode('play');startSampleRaw(a,smp)};
$('new').onclick=newLesson;

/* ---------- library ---------- */
let libQuery='';
const ago=ts=>{const m=Math.round((Date.now()-ts)/6e4);return m<1?'just now':m<60?m+' min ago':m<1440?Math.round(m/60)+' h ago':new Date(ts).toLocaleDateString()};
const markSynced=id=>writeLib(readLib().map(l=>l.id===id?{...l,sync:1}:l));
async function pushLesson(l){if(await cloud.push(l))markSynced(l.id)}
function removeLesson(l){const at=readLib().findIndex(x=>x.id===l.id);writeLib(readLib().filter(x=>x.id!==l.id));cloud.remove([l.id]);
  toast('Removed “'+(l.title||l.q)+'”.','Undo',()=>{const a=readLib();a.splice(Math.min(at,a.length),0,l);writeLib(a);if(l.sync)pushLesson(l)})}
function renameRow(l,h){const inp=document.createElement('input');inp.className='rename';inp.value=l.title||l.q;inp.maxLength=80;inp.setAttribute('aria-label','Lesson name');let done=false;
  const finish=ok=>{if(done)return;done=true;const v=inp.value.trim();if(ok&&v&&v!==l.title){const u={...l,title:v};writeLib(readLib().map(x=>x.id===l.id?u:x));pushLesson(u)}else renderLibrary()};
  inp.onkeydown=e=>{if(e.key==='Enter')finish(true);else if(e.key==='Escape')finish(false)};inp.onblur=()=>finish(true);h.replaceWith(inp);inp.focus();inp.select()}
function btn(txt,cls,fn,label){const b=document.createElement('button');b.type='button';b.className='btn'+(cls?' '+cls:'');b.textContent=txt;if(label)b.setAttribute('aria-label',label);b.onclick=fn;return b}
function renderLibrary(){const box=$('libList'),all=readLib(),qs=libQuery.trim().toLowerCase(),a=qs?all.filter(l=>((l.title||'')+' '+l.q).toLowerCase().includes(qs)):all;box.replaceChildren();
  $('libBar').hidden=!all.length;$('libCount').textContent=all.length?(qs?a.length+' of '+all.length:all.length)+' lesson'+(all.length===1?'':'s')+' · latest '+LIB_MAX+' are kept':'';
  if(!a.length){const p=document.createElement('div');p.className='empty';const t=document.createElement('p');
    t.textContent=all.length?'No lessons match “'+libQuery.trim()+'”.':'No saved lessons yet. Finished lessons show up here automatically.';p.appendChild(t);
    if(!all.length)p.appendChild(btn('Play the sample lesson','',()=>{goLearn();startSample(true)}));box.appendChild(p);return}
  for(const l of a){const row=document.createElement('div');row.className='lrow';
    const info=document.createElement('div'),h=document.createElement('b'),m=document.createElement('p');h.textContent=l.title||l.q;
    m.textContent=l.q+' · '+l.scenes.length+(l.scenes.length===1?' scene · ':' scenes · ')+ago(l.ts)+(l.sync?' · synced':'');info.append(h,m);
    row.append(info,btn('Open','primary',()=>openLesson(l)),btn('Rename','',()=>renameRow(l,h),'Rename '+(l.title||l.q)),btn('JSON','',()=>exportJson(l),'Export '+(l.title||l.q)+' as JSON'),btn('PDF','',()=>exportPdf(l),'Export '+(l.title||l.q)+' as PDF'),btn('Remove','',()=>removeLesson(l),'Remove '+(l.title||l.q)));box.appendChild(row)}}
function renderRecent(){const a=readLib().slice(0,4),box=$('recentList');box.replaceChildren();$('recent').hidden=!a.length;
  for(const l of a){const b=document.createElement('button');b.type='button';b.className='rbtn';b.textContent=l.title||l.q;b.title=l.q;b.onclick=()=>openLesson(l);box.appendChild(b)}}
$('libSearch').addEventListener('input',e=>{libQuery=e.target.value;renderLibrary()});

// backup: export everything as JSON, import merges it back (validated, capped)
function cleanLesson(o){if(!o||typeof o!=='object'||typeof o.q!=='string'||!Array.isArray(o.scenes))return null;
  const scenes=o.scenes.slice(0,80).filter(s=>s&&typeof s.say==='string'&&s.say.trim()).map(s=>({say:s.say.slice(0,420),clear:!!s.clear,draw:Array.isArray(s.draw)?s.draw.filter(e=>e&&typeof e==='object').slice(0,14):[],pause:+s.pause||0,beat:Math.max(0,Math.min(99,Math.round(+s.beat)||0))}));
  if(!scenes.length)return null;
  return{id:UUID.test(o.id)?o.id:crypto.randomUUID(),q:o.q.trim().slice(0,200)||'Imported lesson',title:String(o.title||'').slice(0,80),lang:String(o.lang||'en').slice(0,16),plan:typeof cleanPlan==='function'?cleanPlan(o.plan):null,scenes,ts:+o.ts>0?+o.ts:Date.now()}}
$('libExport').onclick=()=>{const a=readLib().map(({sync,...l})=>l);if(!a.length)return toast('Nothing to export yet.');
  const link=document.createElement('a');link.href=URL.createObjectURL(new Blob([JSON.stringify({app:'whiteboard-teacher',version:1,lessons:a},null,1)],{type:'application/json'}));
  link.download='whiteboard-lessons-'+new Date().toISOString().slice(0,10)+'.json';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),2000)};
$('libImport').onclick=()=>$('libFile').click();
$('libFile').addEventListener('change',async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;
  if(f.size>5e6)return toast('That file is too large to be a lesson backup.');
  try{const j=JSON.parse(await f.text()),list=(Array.isArray(j)?j:j.lessons);if(!Array.isArray(list))throw 0;
    const have=new Set(readLib().map(l=>l.id)),add=list.map(cleanLesson).filter(l=>l&&!have.has(l.id));
    if(!add.length)return toast('No new lessons found in that file.');
    writeLib(add.concat(readLib()).sort((a,b)=>b.ts-a.ts));add.forEach(pushLesson);toast('Imported '+add.length+' lesson'+(add.length===1?'':'s')+'.')}
  catch(err){toast('That file is not a Whiteboard Teacher backup.')}});

let clearArmed;
$('clearLib').onclick=()=>{const b=$('clearLib');if(!readLib().length)return;
  if(!clearArmed){clearArmed=setTimeout(()=>{clearArmed=0;b.textContent='Clear library'},4000);b.textContent='Click again to confirm';return}   // two steps instead of a modal
  clearTimeout(clearArmed);clearArmed=0;b.textContent='Clear library';writeLib([]);cloud.clear();$('dataNote').textContent='Library cleared.'};

// save a lesson once it has finished writing, unless something else took over the board or it failed halfway
const teachRaw=teach;
teach=async function(q){const t=String(q||'').trim();if(!t)return teachRaw(q);
  release();const my=rev,before=S.scenes;$('loadQ').textContent='“'+t+'”';showOverlay('Preparing your lesson…');setMode('play');
  const complete=await teachRaw(q);
  if(my===rev&&(S.scenes===before||!S.scenes.length)){hideOverlay();setMode('ask');$('q').value=t}   // nothing was written (error or Stop): back to the question box, the status line says why
  const scenes=S.scenes.filter(s=>!s.inserted).map(({say,clear,draw,pause,beat})=>({say,clear,draw,pause,beat}));
  if(my!==rev||!complete||!scenes.length)return;
  const qq=String(q).trim(),lesson={id:crypto.randomUUID(),q:qq,title:S.title,lang:S.lang,plan:S.plan,scenes,ts:Date.now()},old=readLib().filter(l=>l.q===qq).map(l=>l.id);
  writeLib([lesson].concat(readLib().filter(l=>l.q!==qq)));cloud.remove(old);pushLesson(lesson)};


/* ---------- account + sync (only when Supabase is configured) ---------- */
// `sync` marks a lesson that has reached the account. Synced but missing from the account = deleted on another device, so it goes here too.
async function syncLib(){try{await libReady;const rows=await cloud.pull(),local=readLib(),have=new Set(rows.map(r=>r.id));
    const keep=local.filter(l=>!have.has(l.id)&&!l.sync);   // made while signed out: these go up
    const fromCloud=rows.map(r=>({id:r.id,q:r.q,title:r.title,lang:r.lang,scenes:r.scenes,ts:Date.parse(r.created_at),sync:1}));
    writeLib(fromCloud.concat(keep).sort((a,b)=>b.ts-a.ts));for(const l of keep)await pushLesson(l)}
  catch(e){cloud.fail(e)}}
function renderAccount(){const on=!!cloud.db,u=cloud.user;$('g-account').hidden=!on;if(!on)return;
  $('acctOut').hidden=!!u;$('acctIn').hidden=!u;$('acctWho').textContent=u?u.email:'';
  const c=$('chip');c.hidden=false;$('chipAv').textContent=u?u.email[0]:'';$('chipAv').hidden=!u;$('chipIco').style.display=u?'none':'';$('chipTxt').textContent=u?u.email:'Sign in to sync';
  if(cloud.err)$('acctMsg').textContent='Sync problem: '+cloud.err}
$('acctOut').addEventListener('submit',async e=>{e.preventDefault();const b=$('acctGo'),m=$('acctMsg');b.disabled=true;m.textContent='Sending…';
  try{await cloud.signIn($('acctEmail').value.trim());m.textContent='Check your inbox for the sign-in link. You can close this tab.'}
  catch(err){m.textContent=/rate/i.test(err.message)?'Too many emails sent. Wait a few minutes and try again.':'Could not send the link: '+err.message}
  finally{b.disabled=false}});
$('acctSignOut').onclick=async()=>{await cloud.signOut();writeLib(readLib().filter(l=>!l.sync));   // synced lessons belong to the account, not to whoever uses this device next
  $('acctMsg').textContent='Signed out. Lessons synced to your account were removed from this device; sign in again to get them back.'};
let lastUser=null;
cloud.on(()=>{renderAccount();if(cloud.user&&(!lastUser||lastUser!==cloud.user.id)){lastUser=cloud.user.id;syncLib()}if(!cloud.user)lastUser=null});
renderAccount();renderRecent();showView();setMode('ask');

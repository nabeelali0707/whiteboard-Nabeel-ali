/* "Check my understanding" (the ladder itself is src/tutor.js) and questions about a clicked element.
 * Never innerHTML: everything the model wrote goes through textContent. */
let tutor=null,quizQs=[],quizBusy=false;
const quizEl=$('quiz'),$q=id=>$(id);
function quizSay(text,kind){$q('quizFeedback').textContent=text;$q('quizFeedback').dataset.kind=kind||''}
function showQuestion(){const q=tutor.current();if(!q){return finishQuiz()}
  const p=tutor.progress();$q('quizStep').textContent='Question '+(p.index+1)+' of '+p.total;$q('quizQ').textContent=q.q;
  $q('quizA').value='';$q('quizForm').hidden=false;$q('quizA').focus()}
function finishQuiz(){const p=tutor.progress();$q('quizForm').hidden=true;$q('quizQ').textContent='';$q('quizStep').textContent='Done';
  quizSay('You got '+p.firstTry+' of '+p.total+' on the first try. '+(p.firstTry===p.total?'Nicely done.':'Replay any scene if you want another look.'),'done')}
function insertScene(o){const at=Math.max(0,S.idx),sc=normScene(o,false);sc.inserted=true;sc.clear=true;sc.stopAfter=true;S.scenes.splice(at+1,0,sc);renderTimeline();stopAll();run(at+1)}
const waitIdle=async()=>{for(let i=0;i<150&&S.playing;i++)await sleepRaw(200)};   // the worked example finishes before the next question appears

async function startQuiz(){
  if(quizBusy||!S.scenes.length)return;
  if(S.streaming||S.genBusy){setStatus('Let the lesson finish first, then check your understanding.');setTimeout(()=>{if(!$('status').classList.contains('error'))clearStatus()},4000);return}
  const request=rev;quizBusy=true;pause();$q('quizBtn').disabled=true;setStatus('Writing a few questions…','busy',true);
  try{let qs=[];
    const smp=[SAMPLE,SAMPLE_DSA,SAMPLE_MATH].find(x=>S.title===x.title&&S.scenes[0]?.say===x.scenes[0].say);if(smp)qs=Tutor.parseQuiz(smp.quiz);
    else{const sample=await getSample();if(request!==rev)return;if(!sample)throw{code:'not_granted'};let text='';const ctl=new AbortController();S.fCtl=ctl;
      await sample(Tutor.QUIZ_SPEC+'\n'+FOLLOW_SPEC.slice(FOLLOW_SPEC.indexOf('Board:'))+'\n\nLESSON: "'+(S.title||'Lesson')+'"\n'+S.scenes.filter(s=>!s.inserted).map((s,i)=>(i+1)+'. '+s.say).join('\n').slice(-3000),
        {signal:ctl.signal,cache:false,modelTier:'quick',onText:r=>{text=r.text}});
      if(S.fCtl===ctl)S.fCtl=null;qs=Tutor.parseQuiz(makeExtractor()(text))}
    if(request!==rev)return;
    if(!qs.length)throw{code:'empty_completion'};
    clearStatus();quizQs=qs;tutor=Tutor.create(qs);quizEl.hidden=false;$q('quizTitle').textContent='Check my understanding';quizSay('Answer in your own words. I will help if you get stuck.','');showQuestion();
    quizEl.scrollIntoView({block:'nearest',behavior:'smooth'})}
  catch(e){if(request===rev){if(e&&e.code==='cancelled')clearStatus();else setStatus(e&&e.code==='not_granted'?'Questions need an AI provider. The sample lessons have their own.':errorCopy(e),'error')}}
  finally{quizBusy=false;$q('quizBtn').disabled=false}}

$q('quizForm').addEventListener('submit',async e=>{e.preventDefault();if(!tutor||quizBusy)return;const a=$q('quizA').value.trim();if(!a)return;
  const current=tutor;quizBusy=true;$q('quizGo').disabled=true;quizSay('Thinking about your answer…','');
  try{const q=current.current(),result=await Tutor.judge(Decider,q,a);if(current!==tutor)return;
    const step=current.answer(result);
    quizSay(Tutor.say(step,q),step.action);
    if(step.action==='praise'){await sleepRaw(900);if(current===tutor)showQuestion()}
    else if(step.action==='concede'){$q('quizForm').hidden=true;if(q.example){insertScene(q.example);await waitIdle()}if(current===tutor)showQuestion()}
    else{$q('quizA').value='';$q('quizA').focus()}}
  finally{quizBusy=false;$q('quizGo').disabled=false}});
$q('quizSkip').addEventListener('click',()=>{if(!tutor||quizBusy)return;const s=tutor.skip();quizSay('Skipped.','');if(s.next)showQuestion();else finishQuiz()});
$q('quizClose').addEventListener('click',()=>{quizEl.hidden=true;tutor=null});
$q('quizBtn').addEventListener('click',startQuiz);

/* ---------- click any drawn element to ask about it ---------- */
const FQ_PLACEHOLDER=$('fq').placeholder;
function elementLabel(E){const s=E.src||{};return String(s.label||s.text||s.name||s.t||'element').slice(0,40)}
function pickElement(E){if(document.fullscreenElement)document.exitFullscreen();if(S.playing&&!S.paused)pause();
  document.querySelectorAll('#layer .picked').forEach(n=>n.classList.remove('picked'));E.o.classList.add('picked');
  S.focus={id:E.id||E.lid||('scene'+(E.scene+1)+'-'+E.kind),label:elementLabel(E),kind:E.kind};
  $('focusTxt').textContent='About: '+S.focus.label;$('focusChip').hidden=false;$('fq').placeholder='Ask about “'+S.focus.label+'”…';$('fq').focus()}
function clearFocus(){document.querySelectorAll('#layer .picked').forEach(n=>n.classList.remove('picked'));S.focus=null;$('focusChip').hidden=true;$('fq').placeholder=FQ_PLACEHOLDER}
$('focusX').addEventListener('click',clearFocus);

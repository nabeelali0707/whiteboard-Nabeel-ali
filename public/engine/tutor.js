/* Tutoring behaviour for "Check my understanding". Research on AI tutors: a tutor that hands over the answer on request weakens the learner's own
 * reasoning, one that only asks questions frustrates them. So: climb a short hint ladder only while the learner is stuck, fade back to the
 * lightest help after a success, and concede after three misses so nobody is left stuck.
 *   miss 1 -> hint1   name what to think about
 *   miss 2 -> hint2   a specific hint
 *   miss 3 -> concede show a contrasting worked example on the board and explain
 *   correct -> praise, and the next question starts again at the lightest help (the fade)
 * Pure logic, no DOM: works in the browser (global `Tutor`) and in Node (require), so the ladder is tested with a fake decider. */
const Tutor=(function(){
  const MAX_MISSES=3;
  /* the state machine: feed it a verdict per answer ('correct' | 'wrong' | 'unsure'), it says what to do next */
  function create(questions){let qi=0,misses=0,unsure=0,firstTry=0,asked=0;
    return{
      current(){return questions[qi]||null},
      level(){return misses},                                  // 0 = lightest help
      progress(){return{index:Math.min(qi,questions.length),total:questions.length,firstTry}},
      answer(verdict){const q=questions[qi];if(!q)return{action:'finish'};
        if(verdict==='correct'){const hinted=misses>0;if(!hinted)firstTry++;misses=0;unsure=0;qi++;asked++;return{action:'praise',hinted,next:!!questions[qi]}}
        if(verdict==='unsure'&&unsure<1){unsure++;return{action:'rephrase'}}   // the judge could not tell: ask once for another try, not counted as a miss
        unsure=0;misses++;
        if(misses===1)return{action:'hint1'};
        if(misses<MAX_MISSES)return{action:'hint2'};
        misses=0;qi++;asked++;return{action:'concede',showExample:true,next:!!questions[qi]}},
      skip(){if(!questions[qi])return{action:'finish'};misses=0;unsure=0;qi++;return{action:'concede',showExample:false,next:!!questions[qi]}}}}

  /* did the answer address the question? Not how long it was, and not whether the science is true: the key point is given to the judge.
   * Uses the decider's score question; unsure (low confidence or no answer) is its own verdict. */
  async function judge(D,q,answer){
    const[r]=await D.decide('Question: '+q.q+'\nWhat a good answer covers: '+(q.key||'')+'\nThe student answered: '+String(answer).slice(0,500),
      [{type:'score',levels:['off target: does not address the question','partial: touches the topic but misses the key point','addresses the question: covers the key point'],
        instructions:'How well does the student\'s answer address the question? Judge only whether it addresses the question, not its length or its writing.'}],{use:'answer'});
    if(!r||r.answer==null||r.verdict==='escalate')return'unsure';
    return r.answer===2?'correct':'wrong'}

  /* what the teacher says for each step */
  function say(step,q){
    switch(step.action){
      case'praise':return step.hinted?'Yes, you got there.':'Yes, exactly.';
      case'rephrase':return'I am not sure I followed. Can you say it again in other words?';
      case'hint1':return'Not quite yet. '+q.hint1;
      case'hint2':return'Here is a closer hint: '+q.hint2;
      case'concede':return'Let us look at it together. '+q.explain;
      default:return''}}

  const QUIZ_SPEC='You write a short check of understanding for a whiteboard lesson. Reply with ONLY 2 or 3 JSON lines, one per question, each: {"q":"the question","key":"what a good answer covers, one sentence","hint1":"tell the student what to think about, without giving the answer","hint2":"a specific hint that narrows it down, still not the answer","explain":"the answer explained in one or two sentences","example":{"say":"one or two spoken sentences introducing a worked example","clear":true,"draw":[1 to 3 elements]}}. '
    +'Ask about reasoning (why, or what would happen if), answerable in one sentence, in the language of the lesson. The example must be a DIFFERENT case from the one the lesson used, drawn simply, and must contrast with it so the idea becomes clear. Never mention layout.';
  function parseQuiz(objs){return(objs||[]).filter(o=>o&&typeof o.q==='string'&&o.q.trim()&&typeof o.hint1==='string'&&typeof o.hint2==='string'&&typeof o.explain==='string')
    .slice(0,3).map(o=>({q:o.q.trim().slice(0,200),key:String(o.key||'').slice(0,300),hint1:o.hint1.slice(0,240),hint2:o.hint2.slice(0,240),explain:o.explain.slice(0,400),
      example:o.example&&typeof o.example.say==='string'&&Array.isArray(o.example.draw)?{say:o.example.say.slice(0,420),clear:true,draw:o.example.draw.filter(e=>e&&typeof e==='object').slice(0,4)}:null}))}
  return{MAX_MISSES,create,judge,say,parseQuiz,QUIZ_SPEC}})();
if(typeof module!=='undefined')module.exports=Tutor;

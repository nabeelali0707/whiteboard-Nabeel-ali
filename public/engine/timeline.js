/* Seekable timeline: the lesson as a pure function of time (the HyperFrames / Remotion / Lantern idea).
 * Nothing here touches the DOM or the clock. build(scenes) lays every scene and every drawing on one time axis, at(tl, t) says exactly
 * what the board shows at second t: which scene, which drawings are finished, which one is mid-stroke and how far along it is, and
 * how much of the narration has been spoken. The same answer every time, so a scrub, a jump, a screenshot and a frame-stepped export
 * all agree. The player uses it to seek (seekTo in player.js); the offline critic uses it to photograph scenes at chosen instants.
 * Times are seconds at 1x speed. Scenes that have played once carry a measured `dur`, which replaces the estimate. */
const Timeline=(function(){
  const CPS=15,HOLD=1;   // narration pace (characters a second) and the hold after the last word, as in the player's estimate
  /* where in the narration (a character offset) each drawing starts: its cue phrase, else spread over most of the narration */
  function cues(sc){const say=String(sc.say||'').toLowerCase(),draw=sc.draw||[],n=draw.length,out=[];
    draw.forEach((e,i)=>{let c=-1;if(e&&typeof e.cue==='string'&&e.cue.trim())c=say.indexOf(e.cue.trim().toLowerCase());
      if(c<0)c=Math.floor(i/Math.max(1,n)*say.length*.85);out.push(c)});
    for(let i=0;i<n;i++){if(i===0)out[i]=Math.min(out[i],12);else out[i]=Math.max(out[i],out[i-1])}
    return out.map((c,i)=>i===0?0:Math.max(0,c-8))}
  const speech=(sc,cps)=>Math.max(.2,String(sc.say||'').length/cps);
  function build(scenes,opt={}){const cps=opt.cps||CPS;let t=0;const out=[];
    for(const sc of scenes||[]){
      const talk0=speech(sc,cps),pause=Math.max(0,+sc.pause||0),measured=Number.isFinite(sc.dur)&&sc.dur>0,
        talk=measured?Math.max(.2,sc.dur-HOLD-pause):talk0,k=talk/talk0,   // a measured scene stretches or squeezes its cue times to the real voice
        len=String(sc.say||'').length,cs=cues(sc),items=[];let prevEnd=0;
      cs.forEach((c,i)=>{const cue=c/cps*k,next=i+1<cs.length?cs[i+1]/cps*k:talk,gap=Math.max(0,next-cue),
        start=Math.max(cue,prevEnd),dur=Math.min(6,Math.max(.85,gap*.85));   // the pen fills the time until the next cue (player: drawBudget), never less than .85 s, and drawings run one after another
        items.push({index:i,start,dur});prevEnd=start+dur});
      const dur=measured?sc.dur:talk0+HOLD+pause;   // the same figure the player shows (sceneSecs): the seek bar and the clock agree
      for(const it of items){it.start=Math.min(it.start,dur);it.dur=Math.max(0,Math.min(it.dur,dur-it.start))}
      out.push({start:t,dur,talk,len,pause,items});t+=dur}
    return{total:t,scenes:out}}
  /* the board at time t (clamped to the lesson): index of the scene, seconds into it, the narration character reached, drawings done, the one in progress */
  function at(tl,t){const n=tl.scenes.length;if(!n)return null;t=Math.min(Math.max(0,+t||0),tl.total);
    let i=n-1;for(let j=0;j<n;j++)if(t<tl.scenes[j].start+tl.scenes[j].dur){i=j;break}
    const s=tl.scenes[i],local=Math.min(Math.max(0,t-s.start),s.dur),char=Math.min(s.len,Math.floor(local/s.talk*s.len)),done=[];let active=null;
    for(const it of s.items){if(local>=it.start+it.dur)done.push(it.index);else if(local>=it.start){active={index:it.index,p:(local-it.start)/it.dur}}}
    return{scene:i,local,char,done,active,t}}
  /* the time at which a scene starts, or the end of its last drawing: for jumping a scrubber to "scene 3" or photographing a scene finished */
  const sceneStart=(tl,i)=>tl.scenes[i]?tl.scenes[i].start:0;
  const sceneDrawn=(tl,i)=>{const s=tl.scenes[i];if(!s)return 0;const last=s.items[s.items.length-1];return s.start+(last?Math.min(s.dur,last.start+last.dur):0)};
  return{CPS,cues,build,at,sceneStart,sceneDrawn}})();
if(typeof module!=='undefined')module.exports=Timeline;

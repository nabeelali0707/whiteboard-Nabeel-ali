/* Export: a lesson as importable JSON, as a PDF with the final board of every scene, and as a recorded video (WebM, via MediaRecorder).
 * No libraries. The PDF is written by hand: one JPEG page per scene (board + title + narration drawn on a canvas, so any script works).
 * Recording captures a canvas, so browser (speechSynthesis) voices are NOT recorded; cloud voices are (they play through an AudioContext). */
const download=(blob,name)=>{const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),4000)};
const fileSlug=s=>String(s||'lesson').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,'-').replace(/^-|-$/g,'').slice(0,50)||'lesson';
function exportJson(l){const {sync,...rest}=l;download(new Blob([JSON.stringify({app:'whiteboard-teacher',version:1,lessons:[rest]},null,1)],{type:'application/json'}),fileSlug(l.title||l.q)+'.json')}

/* ---------- the board as a standalone image ---------- */
const b64=buf=>{let s='';const u=new Uint8Array(buf);for(let i=0;i<u.length;i+=0x8000)s+=String.fromCharCode.apply(null,u.subarray(i,i+0x8000));return btoa(s)};
const fontCache=new Map();
function fontFace(family){if(!fontCache.has(family))fontCache.set(family,(async()=>{   // the web font, inlined, because an SVG used as an image cannot load fonts by itself
  const css=await(await fetch('https://fonts.googleapis.com/css2?family='+encodeURIComponent(family).replace(/%20/g,'+')+':wght@700&display=swap')).text(),out=[];
  for(const m of css.match(/@font-face\s*\{[^}]*\}/g)||[]){const url=(/url\((https:[^)]+)\)/.exec(m)||[])[1];if(!url)continue;
    out.push(m.replace(/url\([^)]+\)/,'url(data:font/woff2;base64,'+b64(await(await fetch(url)).arrayBuffer())+')'))}
  return out.join('\n')})().catch(()=>''));
  return fontCache.get(family)}
async function boardSvg(opt={}){const c=board.cloneNode(true);
  // Standalone SVG images cannot inherit page keyframes; freeze each animation at its current frame.
  const live=board.querySelectorAll('*'),copy=c.querySelectorAll('*');
  live.forEach((n,i)=>{if(!n.classList.contains('flow')&&!Array.from(n.classList).some(k=>k.startsWith('a-')))return;
    const s=getComputedStyle(n);for(const key of['transform','transform-origin','transform-box','opacity','stroke-dashoffset'])copy[i].style.setProperty(key,s.getPropertyValue(key));
    copy[i].style.animation='none'});
  c.querySelectorAll('.hit,#dbg').forEach(n=>n.remove());if(!opt.pen)c.querySelectorAll('#pen').forEach(n=>n.remove());
  c.removeAttribute('id');c.setAttribute('xmlns',NS);c.setAttribute('width',W);c.setAttribute('height',H);
  const fams=new Set(['Caveat']);for(const t of c.querySelectorAll('text')){const f=FONT_LOAD[scriptOf(t.textContent)];if(f)fams.add(f)}
  const style=svgEl('style');style.textContent=(await Promise.all([...fams].map(fontFace))).join('\n');
  const bg=svgEl('rect',{width:W,height:H,fill:'#fff'});c.insertBefore(style,c.firstChild);c.insertBefore(bg,style.nextSibling);
  return new XMLSerializer().serializeToString(c).replace(/var\(--font-hand\)/g,"Caveat, 'Segoe Print', cursive")}
async function svgImage(svg){const img=new Image();img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);await img.decode();return img}
function wrapText(ctx,text,maxW){const words=text.split(/\s+/),lines=[];let cur='';for(const w of words){const t=cur?cur+' '+w:w;if(ctx.measureText(t).width>maxW&&cur){lines.push(cur);cur=w}else cur=t}if(cur)lines.push(cur);return lines}

/* ---------- PDF: one page per scene ---------- */
async function scenePage(i,total,title){await rebuildBefore(i);S.drawScene=i;for(const el of S.scenes[i].draw)await drawEl(el,S.token,true);
  const img=await svgImage(await boardSvg()),say=S.scenes[i].say,rtl=RTL_RE.test(say),k=2,PW=960,pad=32;
  const meas=document.createElement('canvas').getContext('2d');meas.font='22px "Segoe UI",system-ui,sans-serif';const lines=wrapText(meas,say,PW-pad*2),head=64,cap=lines.length*32+36,PH=head+H+cap;
  const cv=document.createElement('canvas');cv.width=PW*k;cv.height=PH*k;const ctx=cv.getContext('2d');ctx.scale(k,k);ctx.fillStyle='#fff';ctx.fillRect(0,0,PW,PH);
  ctx.fillStyle='#1d2733';ctx.font='700 26px "Segoe UI",system-ui,sans-serif';ctx.textBaseline='alphabetic';ctx.fillText(String(title||'Lesson').slice(0,60),pad,40);
  ctx.fillStyle='#667480';ctx.font='15px "Segoe UI",system-ui,sans-serif';ctx.textAlign='right';ctx.fillText('Scene '+(i+1)+' of '+total,PW-pad,40);
  ctx.strokeStyle='#e3dded';ctx.strokeRect(.5,head-.5,PW-1,H+1);ctx.drawImage(img,0,head,PW,H);
  ctx.fillStyle='#1d2733';ctx.font='22px "Segoe UI",system-ui,sans-serif';ctx.direction=rtl?'rtl':'ltr';ctx.textAlign=rtl?'right':'left';
  lines.forEach((ln,n)=>ctx.fillText(ln,rtl?PW-pad:pad,head+H+36+n*32));
  const url=cv.toDataURL('image/jpeg',.92),bin=atob(url.split(',')[1]),jpg=new Uint8Array(bin.length);for(let j=0;j<bin.length;j++)jpg[j]=bin.charCodeAt(j);
  return{jpg,pxW:cv.width,pxH:cv.height,ptW:Math.round(PW*.75),ptH:Math.round(PH*.75)}}
function makePdf(pages){const enc=new TextEncoder(),parts=[],offs=[];let len=0;
  const push=b=>{const u=typeof b==='string'?enc.encode(b):b;parts.push(u);len+=u.length},obj=(n,body)=>{offs[n]=len;push(n+' 0 obj\n'+body+'\nendobj\n')};
  push('%PDF-1.4\n');push(new Uint8Array([0x25,0xE2,0xE3,0xCF,0xD3,0x0A]));
  obj(1,'<< /Type /Catalog /Pages 2 0 R >>');obj(2,'<< /Type /Pages /Kids ['+pages.map((_,i)=>(3+i*3)+' 0 R').join(' ')+'] /Count '+pages.length+' >>');
  pages.forEach((p,i)=>{const n=3+i*3,content='q '+p.ptW+' 0 0 '+p.ptH+' 0 0 cm /Im0 Do Q';
    obj(n,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+p.ptW+' '+p.ptH+'] /Resources << /XObject << /Im0 '+(n+1)+' 0 R >> >> /Contents '+(n+2)+' 0 R >>');
    offs[n+1]=len;push((n+1)+' 0 obj\n<< /Type /XObject /Subtype /Image /Width '+p.pxW+' /Height '+p.pxH+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+p.jpg.length+' >>\nstream\n');push(p.jpg);push('\nendstream\nendobj\n');
    obj(n+2,'<< /Length '+content.length+' >>\nstream\n'+content+'\nendstream')});
  const total=3+pages.length*3,xref=len;push('xref\n0 '+total+'\n0000000000 65535 f \n');for(let n=1;n<total;n++)push(String(offs[n]).padStart(10,'0')+' 00000 n \n');
  push('trailer\n<< /Size '+total+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n');return new Blob(parts,{type:'application/pdf'})}
let exporting=false;
async function exportPdf(l){if(exporting)return;exporting=true;
  try{release();S.plan=l.plan||null;S.title=l.title;S.lang=l.lang||'en';S.scenes=l.scenes.map((o,i)=>normScene(o,i===0));S.idx=-1;renderTimeline();await fontsReady();
    const pages=[];for(let i=0;i<S.scenes.length;i++){toast('Making the PDF: scene '+(i+1)+' of '+S.scenes.length+'…',null,null,60000);pages.push(await scenePage(i,S.scenes.length,l.title||l.q))}
    download(makePdf(pages),fileSlug(l.title||l.q)+'.pdf');toast('PDF saved: '+pages.length+' pages.')}
  catch(e){console.error(e);toast('Could not make the PDF: '+((e&&e.message)||'error'))}
  finally{exporting=false}}

/* ---------- video: record the lesson while it plays ---------- */
const REC_SUPPORT=!!(window.MediaRecorder&&HTMLCanvasElement.prototype.captureStream);
let recording=null;
async function recordLesson(){
  if(recording){recording.stop();return}
  if(!REC_SUPPORT)return toast('This browser cannot record video from the board.');
  if(!S.scenes.length)return;if(S.streaming||S.genBusy)return toast('Let the lesson finish first, then record it.');
  const cv=document.createElement('canvas');cv.width=W;cv.height=H;const ctx=cv.getContext('2d'),stream=cv.captureStream(15);let ac=null;
  const cloud=S.tts!=='browser'&&!S.muted;
  if(cloud){ac=new(window.AudioContext||window.webkitAudioContext)();const dest=ac.createMediaStreamDestination();window.__rec={ac,dest};dest.stream.getAudioTracks().forEach(t=>stream.addTrack(t))}   // cloud voices play through this
  const mime=['video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm','video/mp4'].find(m=>MediaRecorder.isTypeSupported(m));
  const rec=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:3e6}),chunks=[];rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
  const stopped=new Promise(r=>rec.onstop=r);let alive=true,busy=false;
  recording={stop:()=>{alive=false;if(rec.state!=='inactive')rec.stop();stopAll();updateButtons();$('rec').setAttribute('aria-pressed','false')}};$('rec').setAttribute('aria-pressed','true');
  toast(cloud?'Recording with sound. Press the record button again to stop.':'Recording without sound: browser voices cannot be captured. Pick a cloud voice in Settings for audio.',null,null,7000);
  const frame=async()=>{if(!alive)return;
    if(!busy){busy=true;try{const img=await svgImage(await boardSvg({pen:true}));ctx.fillStyle='#fff';ctx.fillRect(0,0,W,H);ctx.drawImage(img,0,0,W,H);
      const cap=$('caption');if(!vp.classList.contains('cc-off')&&!cap.classList.contains('idle')&&cap.textContent){ctx.font='500 26px "Segoe UI",system-ui,sans-serif';const lines=wrapText(ctx,cap.textContent,W-140).slice(-2);
        ctx.textAlign='center';ctx.direction=RTL_RE.test(cap.textContent)?'rtl':'ltr';lines.forEach((ln,n)=>{const y=H-24-(lines.length-1-n)*36,w=ctx.measureText(ln).width+28;ctx.fillStyle='rgba(13,11,18,.8)';ctx.fillRect(W/2-w/2,y-28,w,38);ctx.fillStyle='#fff';ctx.fillText(ln,W/2,y)})}}
      catch(e){}busy=false}
    setTimeout(frame,50)};
  try{rec.start(500);frame();jumpTo(0);await sleepRaw(600);
    while(alive&&(S.playing||S.streaming))await sleepRaw(250);
    await sleepRaw(900)}finally{alive=false;if(rec.state!=='inactive')rec.stop();await stopped;recording=null;$('rec').setAttribute('aria-pressed','false');window.__rec=null;if(ac)ac.close().catch(()=>{})}
  if(chunks.length){const ext=/mp4/.test(mime)?'mp4':'webm';download(new Blob(chunks,{type:rec.mimeType||mime}),fileSlug(S.title)+'.'+ext);toast('Video saved ('+ext+').')}}
if($('rec')){if(!REC_SUPPORT)$('rec').hidden=true;else $('rec').addEventListener('click',recordLesson);}
window.WT_EXPORT={exportJson,exportPdf,recordLesson,boardSvg,REC_SUPPORT};

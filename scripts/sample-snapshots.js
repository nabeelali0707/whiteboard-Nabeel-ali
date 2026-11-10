/* Deterministic completed-board snapshots: generated IDs are incidental, geometry is not. */
async function sampleSnapshots(){
  stopAll();S.llm='demo';await document.fonts.ready;await fontsReady();
  const out={};
  for(const [name,lesson] of Object.entries({SAMPLE,SAMPLE_DSA,SAMPLE_MATH})){
    S.scenes=lesson.scenes.map((s,i)=>normScene(structuredClone(s),i===0));S.lang=lesson.lang||'en';
    const hashes=[];
    for(let i=0;i<S.scenes.length;i++){
      await rebuildBefore(i);S.drawScene=i;for(const e of S.scenes[i].draw)await drawEl(e,S.token,true);
      const copy=layer.cloneNode(true);copy.querySelectorAll('.hit').forEach(n=>n.remove());
      const ids=new Map();let next=0;
      const stable=v=>v.replace(/\b[cm]\d+\b/g,id=>{if(!ids.has(id))ids.set(id,'generated'+next++);return ids.get(id)});
      const tree=n=>n.nodeType===3?n.textContent:[n.nodeName,[...n.attributes].map(a=>[a.name,stable(a.value)]).sort((a,b)=>a[0].localeCompare(b[0])),[...n.childNodes].map(tree)];
      const bytes=new TextEncoder().encode(JSON.stringify(tree(copy)));
      hashes.push([...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(b=>b.toString(16).padStart(2,'0')).join(''));
    }
    out[name]=hashes;
  }
  return out;
}

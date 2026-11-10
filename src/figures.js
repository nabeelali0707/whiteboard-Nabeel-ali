/* Pure, bounded figure geometry. Model fields become SVG paths, never markup. */
const Figures=(()=>{
  const colors=['ink','blue','red','green','orange','purple'];
  const kinds=new Set(['group','ellipse','poly','diamond','cylinder','cloud','star','angle','brace','numberline','bars','pie','table','timeline','grid']);
  const num=(v,d=0)=>typeof v==='number'&&Number.isFinite(v)?v:d;
  const cap=(v,lo=0,hi=100)=>Math.max(lo,Math.min(hi,v));
  const point=(v,d=[50,50])=>Array.isArray(v)&&v.length>=2&&v.slice(0,2).every(x=>typeof x==='number'&&Number.isFinite(x))?v.slice(0,2).map(x=>cap(x)):d.slice();
  const fmt=n=>String(Math.round(n*1000)/1000), pt=p=>p.map(fmt).join(' ');
  const color=(v,d='ink')=>colors.includes(v)?v:d;
  const box=pts=>[Math.min(...pts.map(p=>p[0])),Math.min(...pts.map(p=>p[1])),Math.max(...pts.map(p=>p[0])),Math.max(...pts.map(p=>p[1]))];
  const union=rs=>[Math.min(...rs.map(r=>r[0])),Math.min(...rs.map(r=>r[1])),Math.max(...rs.map(r=>r[2])),Math.max(...rs.map(r=>r[3]))];
  const name=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,40}$/.test(v)?v:undefined;
  function path(source){
    if(typeof source!=='string'||source.length>2400)return null;
    const tokens=source.match(/[MLCQAZHV]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?|[^\s,]/g)||[];
    const arity={M:2,L:2,C:6,Q:4,A:7,Z:0,H:1,V:1};
    let i=0,count=0,cmd,x=0,y=0,start=[0,0],out=[],bounds=[];
    while(i<tokens.length){
      if(Object.hasOwn(arity,tokens[i]))cmd=tokens[i++];
      else if(!cmd||cmd==='Z')return null;
      if(!count&&cmd!=='M')return null;
      if(++count>12)return null;
      const n=arity[cmd];if(i+n>tokens.length)return null;
      const a=tokens.slice(i,i+n).map(Number);if(a.some(v=>!Number.isFinite(v)))return null;i+=n;
      if(cmd==='A'&&(![0,1].includes(a[3])||![0,1].includes(a[4])))return null;
      const b=a.map(v=>cap(v));
      if(cmd==='Z'){x=start[0];y=start[1]}
      else if(cmd==='H'){x=b[0];bounds.push([x,y])}
      else if(cmd==='V'){y=b[0];bounds.push([x,y])}
      else if(cmd==='A'){
        // Arc bounds are conservative; the DOM renderer measures the actual shape before placement.
        bounds.push([Math.min(x,b[5])-b[0]*2,Math.min(y,b[6])-b[1]*2],[Math.max(x,b[5])+b[0]*2,Math.max(y,b[6])+b[1]*2]);x=b[5];y=b[6];
      }else{for(let j=0;j<b.length;j+=2)bounds.push([b[j],b[j+1]]);x=b[b.length-2];y=b[b.length-1];if(cmd==='M')start=[x,y]}
      out.push(cmd+(b.length?' '+b.map(fmt).join(' '):''));if(cmd==='M')cmd='L';
    }
    return out.length&&bounds.length?{d:out.join(' '),bbox:box(bounds)}:null;
  }
  const ellipse=(x,y,rx,ry)=>`M ${fmt(x-rx)} ${fmt(y)} A ${fmt(rx)} ${fmt(ry)} 0 1 0 ${fmt(x+rx)} ${fmt(y)} A ${fmt(rx)} ${fmt(ry)} 0 1 0 ${fmt(x-rx)} ${fmt(y)} Z`;
  function part(p,defaultColor){
    if(!p||typeof p!=='object')return null;
    for(const k of ['r','rx','ry','w','h','size'])if(p[k]!==undefined&&(typeof p[k]!=='number'||!Number.isFinite(p[k])))return null;
    for(const k of ['at','from','to'])if(p[k]!==undefined&&(!Array.isArray(p[k])||p[k].length<2||!p[k].slice(0,2).every(Number.isFinite)))return null;
    const base={c:color(p.c,defaultColor),fill:p.fill===true,n:name(p.n)},at=point(p.at);let d,bbox;
    if(p.s==='path'){const q=path(p.d);return q?{...base,...q}:null}
    if(p.s==='text'){
      if(typeof p.text!=='string'||!p.text.trim())return null;
      const text=Array.from(p.text).slice(0,12).join(''),size=cap(num(p.size,10),6,24);
      return{...base,s:'text',text,at,size,bbox:[at[0]-text.length*size*.3,at[1]-size*.6,at[0]+text.length*size*.3,at[1]+size*.6]};
    }
    if(p.s==='line'){if(!Array.isArray(p.from)||!Array.isArray(p.to))return null;const a=point(p.from),b=point(p.to);d=`M ${pt(a)} L ${pt(b)}`;bbox=box([a,b])}
    else if(p.s==='poly'){
      if(!Array.isArray(p.pts)||p.pts.length<3||p.pts.length>24||p.pts.some(q=>!Array.isArray(q)||q.length<2||!q.slice(0,2).every(Number.isFinite)))return null;
      const ps=p.pts.map(q=>point(q));d='M '+ps.map(pt).join(' L ')+' Z';bbox=box(ps);
    }else if(p.s==='rect'){
      const w=cap(num(p.w,40)),h=cap(num(p.h,30)),x=at[0]-w/2,y=at[1]-h/2;
      if(!w||!h)return null;
      const x0=cap(x),y0=cap(y),x1=cap(x+w),y1=cap(y+h);
      d=`M ${fmt(x0)} ${fmt(y0)} H ${fmt(x1)} V ${fmt(y1)} H ${fmt(x0)} Z`;bbox=[x0,y0,x1,y1];
    }else if(p.s==='circle'||p.s==='ellipse'){
      const rx=Math.min(cap(num(p.s==='circle'?p.r:p.rx,15)),at[0],100-at[0]),ry=Math.min(cap(num(p.s==='circle'?p.r:p.ry,15)),at[1],100-at[1]);
      if(!rx||!ry)return null;d=ellipse(at[0],at[1],rx,ry);bbox=[at[0]-rx,at[1]-ry,at[0]+rx,at[1]+ry];
    }else return null;
    return{...base,d,bbox};
  }
  const line=(a,b,c='ink',n)=>({s:'line',from:a,to:b,c,n});
  const text=(value,at,c='ink',size=9)=>({s:'text',text:String(value??'').slice(0,12),at,c,size});
  const rect=(at,w,h,c='ink',fill=false,n)=>({s:'rect',at,w,h,c,fill,n});
  const circle=(at,r,c='ink',fill=false,n)=>({s:'circle',at,r,c,fill,n});
  function presets(e){
    const c=color(e.color),fill=e.fill===true,t=e.t,ps=[];
    if(t==='ellipse'){const rx=Math.max(.01,num(e.rx,1.5)),ry=Math.max(.01,num(e.ry,1));return[{s:'ellipse',at:[50,50],rx:44*rx/Math.max(rx,ry),ry:44*ry/Math.max(rx,ry),c,fill}]}
    if(t==='poly'||t==='diamond'||t==='star'){
      let pts=e.pts;
      if(t==='diamond')pts=[[50,5],[95,50],[50,95],[5,50]];
      else if(!Array.isArray(pts)||t==='star'){const n=cap(Math.round(num(e.sides,t==='star'?5:6)),3,12);pts=Array.from({length:t==='star'?n*2:n},(_,i)=>{const a=-Math.PI/2+2*Math.PI*i/(t==='star'?n*2:n),r=t==='star'&&i%2?20:44;return[50+Math.cos(a)*r,50+Math.sin(a)*r]})}
      return[{s:'poly',pts,c,fill}];
    }
    if(t==='cylinder')return[{s:'path',d:'M 15 20 C 15 3 85 3 85 20 L 85 80 C 85 98 15 98 15 80 Z',c,fill},{s:'ellipse',at:[50,20],rx:35,ry:12,c}];
    if(t==='cloud')return[{s:'path',d:'M 20 80 C 0 80 0 48 18 45 C 8 20 38 8 50 26 C 66 4 95 22 85 45 C 105 48 100 80 80 80 Z',c,fill}];
    if(t==='angle'){
      const deg=Array.isArray(e.deg)?e.deg:[0,60],a=cap(num(deg[0]),-360,360)*Math.PI/180,b=cap(num(deg[1],60),-360,360)*Math.PI/180,origin=[50,50],p=r=>[50+Math.cos(r)*42,50-Math.sin(r)*42];
      const arc=Array.from({length:12},(_,i)=>{const k=a+(b-a)*i/11;return[50+Math.cos(k)*22,50-Math.sin(k)*22]});
      return[line(origin,p(a),c,'rayA'),line(origin,p(b),c,'rayB'),{s:'path',d:'M '+arc.map(pt).join(' L '),c,n:'arc'},circle(origin,1,c,true,'vertex')];
    }
    if(t==='brace')return[{s:'path',d:'M 5 35 Q 5 50 25 50 L 37 50 Q 50 50 50 65 Q 50 50 63 50 L 75 50 Q 95 50 95 35',c}];
    if(t==='bars'||t==='pie'){
      const vals=(Array.isArray(e.values)?e.values:[]).slice(0,12).map(v=>cap(num(v),t==='pie'?0:-1e12,1e12)),labels=Array.isArray(e.labels)?e.labels:[];
      if(!vals.length||!vals.some(v=>v!==0))return[];
      const sum=vals.reduce((a,b)=>a+b,0);
      if(t==='bars'){
        const lo=Math.min(0,...vals),hi=Math.max(0,...vals),y=v=>82-64*(v-lo)/(hi-lo),zero=y(0);ps.push(line([8,zero],[94,zero]));vals.forEach((v,i)=>{const w=80/vals.length,x=10+(i+.5)*w,h=Math.abs(y(v)-zero),col=i===e.hl?'orange':c;ps.push(rect([x,(zero+y(v))/2],w*.7,Math.max(.1,h),col,true,String(i)),text(labels[i]??v,[x,92],col,Math.min(9,w*.6)))});
      }else{let a=-Math.PI/2;vals.forEach((v,i)=>{if(!v)return;const da=v/sum*Math.PI*2,b=a+da,x=50+38*Math.cos(a),y=45+38*Math.sin(a),xx=50+38*Math.cos(b),yy=45+38*Math.sin(b),col=colors[1+i%5];
        if(da>=Math.PI*2-.0001)ps.push(circle([50,45],38,col,true,String(i)));
        else ps.push({s:'path',d:`M 50 45 L ${fmt(x)} ${fmt(y)} A 38 38 0 ${da>Math.PI?1:0} 1 ${fmt(xx)} ${fmt(yy)} Z`,c:col,fill:true,n:String(i)});
        const mid=a+da/2;ps.push(text(labels[i]??v,[50+25*Math.cos(mid),45+25*Math.sin(mid)],'ink',8));a=b;});}
      return ps;
    }
    if(t==='numberline'){
      const min=num(e.min,0),max=num(e.max,10);if(max<=min||!Number.isFinite(max-min))return[];const x=v=>10+80*(v-min)/(max-min),step=num(e.step,(max-min)/5);if(step<=0)return[];
      if(Array.isArray(e.range)&&e.range.length===2){const a=cap(x(num(e.range[0],min)),10,90),b=cap(x(num(e.range[1],max)),10,90);ps.push(rect([(a+b)/2,50],Math.abs(b-a),10,c,true,'range'))}
      ps.push(line([8,50],[94,50],c,'axis'));
      const count=Math.min(20,Math.floor((max-min)/step));for(let i=0;i<=count;i++){const v=min+i*step,xx=x(v);ps.push(line([xx,46],[xx,54],c),text(fmt(v),[xx,65],c,8))}
      for(const [i,m]of(Array.isArray(e.marks)?e.marks:[]).slice(0,8).entries()){const v=typeof m==='number'?m:num(m&&m.value,NaN);if(!Number.isFinite(v)||v<min||v>max)continue;ps.push(circle([x(v),50],2.5,'orange',true,String(i)),text(typeof m==='object'?m.label??v:v,[x(v),32],'orange',9))}return ps;
    }
    if(t==='timeline'){
      const events=(Array.isArray(e.events)?e.events:[]).slice(0,8);if(!events.length)return[];ps.push(line([8,50],[92,50],c));events.forEach((event,i)=>{const x=events.length===1?50:10+80*i/(events.length-1),above=i%2===0;ps.push(circle([x,50],2.5,c,true,String(i)),line([x,50],[x,above?32:68],c),text(typeof event==='object'?event.label:event,[x,above?20:80],c,8));if(event&&typeof event==='object'&&event.date!=null)ps.push(text(event.date,[x,above?32:68],'ink',7))});return ps;
    }
    if(t==='table'||t==='grid'){
      let rows=t==='table'?(Array.isArray(e.rows)?e.rows:[]):Array.isArray(e.values)?e.values:[];
      const nr=cap(t==='grid'?Math.round(num(e.rows,num(e.n,rows.length||3))):rows.length,1,6),nc=cap(t==='grid'?Math.round(num(e.cols,num(e.m,rows.length?Math.max(1,...rows.map(r=>Array.isArray(r)?r.length:0)):3))):Math.max(1,...rows.map(r=>Array.isArray(r)?r.length:0)),1,6),w=88/nc,h=84/nr;
      for(let r=0;r<nr;r++)for(let k=0;k<nc;k++){const at=[6+(k+.5)*w,8+(r+.5)*h],highlight=Array.isArray(e.hl)&&e.hl.length===2&&e.hl[0]===r&&e.hl[1]===k||Array.isArray(e.hl)&&e.hl.some(v=>Array.isArray(v)&&v[0]===r&&v[1]===k),header=e.header===true&&r===0;ps.push(rect(at,w,h,highlight?'orange':c,!!(highlight||header),r+'_'+k));if(rows[r]&&rows[r][k]!=null)ps.push(text(rows[r][k],at,highlight?'orange':'ink',Math.min(10,h*.5,w*.4)))}return ps;
    }
    return[];
  }
  function compile(e){
    if(!e||!kinds.has(e.t))return null;
    const raw=e.t==='group'?(Array.isArray(e.parts)?e.parts:[]):presets(e),limit=e.t==='group'?24:96,parts=[],anchors=Object.create(null);let dropped=Math.max(0,raw.length-limit);
    for(const p of raw.slice(0,limit)){const q=part(p,color(e.color));if(!q){dropped++;continue}if(q.n&&Object.hasOwn(anchors,q.n)){dropped++;continue}parts.push(q);if(q.n)anchors[q.n]=[(q.bbox[0]+q.bbox[2])/2,(q.bbox[1]+q.bbox[3])/2]}
    return parts.length?{parts,anchors,bounds:union(parts.map(p=>p.bbox)),dropped}:null;
  }
  function parseFn(source){
    if(typeof source!=='string'||source.length>256)return null;
    const tokens=source.match(/(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?|[a-z]+|[^\s]/g)||[];
    if(!tokens.length||tokens.length>128)return null;
    let pos=0,depth=0;const fns={sin:Math.sin,cos:Math.cos,tan:Math.tan,exp:Math.exp,log:Math.log,sqrt:Math.sqrt,abs:Math.abs};
    const accept=t=>tokens[pos]===t&&(pos++,true),need=t=>{if(!accept(t))throw Error('syntax')};
    function atom(){if(++depth>24)throw Error('depth');let f;const t=tokens[pos++];
      if(t==='('){f=expression();need(')')}
      else if(t==='x')f=x=>x;
      else if(Object.hasOwn(fns,t)){need('(');const a=expression();need(')');f=x=>fns[t](a(x))}
      else if(t&&/^(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?$/.test(t)&&Number.isFinite(+t)){const n=+t;f=()=>n}
      else throw Error('token');depth--;return f;
    }
    function power(){let a=atom();if(accept('^')){const b=unary(),left=a;a=x=>left(x)**b(x)}return a}
    function unary(){if(accept('+'))return unary();if(accept('-')){const f=unary();return x=>-f(x)}return power()}
    function product(){let a=unary();while(tokens[pos]==='*'||tokens[pos]==='/'){const op=tokens[pos++],b=unary(),left=a;a=op==='*'?x=>left(x)*b(x):x=>left(x)/b(x)}return a}
    function expression(){let a=product();while(tokens[pos]==='+'||tokens[pos]==='-'){const op=tokens[pos++],b=product(),left=a;a=op==='+'?x=>left(x)+b(x):x=>left(x)-b(x)}return a}
    try{const f=expression();if(pos!==tokens.length)return null;return x=>{if(!Number.isFinite(x))return NaN;const y=f(x);return Number.isFinite(y)?y:NaN}}catch{return null}
  }
  const validRange=a=>Array.isArray(a)&&a.length===2&&a.every(Number.isFinite)&&a[1]>a[0]&&Number.isFinite(a[1]-a[0]);
  function graph(e){
    if(!e||typeof e!=='object')return null;
    const raw=Array.isArray(e.curves)?e.curves.slice(0,6):[e],sources=[];
    for(const s0 of raw){const s=typeof s0==='string'?{fn:s0}:s0;if(!s||typeof s!=='object')continue;
      if(typeof s.fn==='string'){const fn=parseFn(s.fn);if(fn)sources.push({fn,color:color(s.color,color(e.color))})}
      else if(Array.isArray(s.points)){const points=s.points.slice(0,256).filter(p=>Array.isArray(p)&&p.length>=2&&p.slice(0,2).every(Number.isFinite)).map(p=>p.slice(0,2)).sort((a,b)=>a[0]-b[0]);if(points.length>1)sources.push({points,color:color(s.color,color(e.color))})}
    }
    if(!sources.length)return null;
    const xs=sources.flatMap(s=>s.points?s.points.map(p=>p[0]):[]),xrange=validRange(e.xrange)?e.xrange.slice():xs.length&&Math.max(...xs)>Math.min(...xs)?[Math.min(...xs),Math.max(...xs)]:[-3,3];
    const sample=s=>s.fn?Array.from({length:161},(_,i)=>{const x=xrange[0]+(xrange[1]-xrange[0])*i/160,y=s.fn(x);return Number.isFinite(y)?[x,y]:null}):s.points.filter(p=>p[0]>=xrange[0]&&p[0]<=xrange[1]);
    const sampled=sources.map(sample),ys=sampled.flat().filter(Boolean).map(p=>p[1]).filter(y=>Math.abs(y)<=1e6);if(!ys.length)return null;
    let yrange=validRange(e.yrange)?e.yrange.slice():[Math.min(0,...ys),Math.max(0,...ys)];if(yrange[0]===yrange[1])yrange=[yrange[0]-1,yrange[1]+1];
    const span=yrange[1]-yrange[0],series=sampled.map((points,i)=>{const out=[];for(let j=0;j<points.length;j++){const p=points[j],prev=points[j-1];if(p&&prev&&sources[i].fn){const mid=sources[i].fn((p[0]+prev[0])/2);if(!Number.isFinite(mid)||Math.abs(mid-(p[1]+prev[1])/2)>span*.5)out.push(null)}out.push(p&&p[1]>=yrange[0]&&p[1]<=yrange[1]?p:null)}return{points:out,color:sources[i].color}});
    function at(u){if(!Number.isFinite(u)||u<0||u>1)return null;const x=xrange[0]+u*(xrange[1]-xrange[0]),s=sources[0];let y;
      if(s.fn)y=s.fn(x);else{const p=s.points,k=p.findIndex(q=>q[0]>=x);if(k<0)return null;if(p[k][0]===x)y=p[k][1];else if(k>0){const a=p[k-1],b=p[k];y=a[1]+(b[1]-a[1])*(x-a[0])/(b[0]-a[0])}else return null}
      return Number.isFinite(y)&&y>=yrange[0]&&y<=yrange[1]?[x,y]:null;
    }
    const ticks=r=>Array.from({length:6},(_,i)=>+(r[0]+i*(r[1]-r[0])/5).toPrecision(5));
    return{series,xrange,yrange,point:at,ticks:{x:ticks(xrange),y:ticks(yrange)}};
  }
  return{kinds,compile,path,parseFn,graph};
})();
if(typeof module!=='undefined')module.exports=Figures;




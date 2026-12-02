/* Pure, bounded figure geometry. Model fields become SVG paths, never markup. */
const Figures=(()=>{
  const colors=['ink','blue','red','green','orange','purple'];
  const kinds=new Set(['group','ellipse','poly','diamond','cylinder','cloud','star','angle','brace','pill','circuit','equation','numberline','bars','pie','table','timeline','grid','flowchart','sequence','chemistry','geometry','formula','organic','turtle']);
  const num=(v,d=0)=>typeof v==='number'&&Number.isFinite(v)?v:d;
  const cap=(v,lo=0,hi=100)=>Math.max(lo,Math.min(hi,v));
  const point=(v,d=[50,50])=>Array.isArray(v)&&v.length>=2&&v.slice(0,2).every(x=>typeof x==='number'&&Number.isFinite(x))?v.slice(0,2).map(x=>cap(x)):d.slice();
  const fmt=n=>String(Math.round(n*1000)/1000), pt=p=>p.map(fmt).join(' ');
  const color=(v,d='ink')=>colors.includes(v)?v:d;
  const box=pts=>[Math.min(...pts.map(p=>p[0])),Math.min(...pts.map(p=>p[1])),Math.max(...pts.map(p=>p[0])),Math.max(...pts.map(p=>p[1]))];
  const union=rs=>[Math.min(...rs.map(r=>r[0])),Math.min(...rs.map(r=>r[1])),Math.max(...rs.map(r=>r[2])),Math.max(...rs.map(r=>r[3]))];
  const name=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,40}$/.test(v)?v:undefined;
  function path(source){
    if(typeof source!=='string'||source.length>12000)return null;
    const tokens=source.match(/[MLCSQTAZHV]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?|[^\s,]/g)||[];
    const arity={M:2,L:2,C:6,S:4,Q:4,T:2,A:7,Z:0,H:1,V:1};
    let i=0,count=0,cmd,x=0,y=0,start=[0,0],out=[],bounds=[];
    while(i<tokens.length){
      if(Object.hasOwn(arity,tokens[i]))cmd=tokens[i++];
      else if(!cmd||cmd==='Z')return null;
      if(!count&&cmd!=='M')return null;
      if(++count>160)return null;
      const n=arity[cmd];if(i+n>tokens.length)return null;
      const a=tokens.slice(i,i+n).map(Number);if(a.some(v=>!Number.isFinite(v)))return null;i+=n;
      if(cmd==='A'&&(![0,1].includes(a[3])||![0,1].includes(a[4])))return null;
      const b=a.map(v=>cap(v));
      if(cmd==='Z'){x=start[0];y=start[1]}
      else if(cmd==='H'){x=b[0];bounds.push([x,y])}
      else if(cmd==='V'){y=b[0];bounds.push([x,y])}
      else if(cmd==='A'){
        {const dxs=Math.abs(x-b[5]),dys=Math.abs(y-b[6]),gx=dys>=dxs*1.5?b[0]:dxs>=dys*1.5?0:b[0],gy=dxs>=dys*1.5?b[1]:dys>=dxs*1.5?0:b[1];   // the bulge is sideways of a vertical chord and up/down of a horizontal one
        bounds.push([Math.min(x,b[5])-gx,Math.min(y,b[6])-gy],[Math.max(x,b[5])+gx,Math.max(y,b[6])+gy])}x=b[5];y=b[6];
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
      const text=Array.from(p.text).slice(0,34).join(''),size=cap(num(p.size,10),2,24);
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
  const text=(value,at,c='ink',size=9)=>({s:'text',text:String(value??'').slice(0,34),at,c,size});
  const rect=(at,w,h,c='ink',fill=false,n)=>({s:'rect',at,w,h,c,fill,n});
  const circle=(at,r,c='ink',fill=false,n)=>({s:'circle',at,r,c,fill,n});
  const arrowSeg=(a,b,c='ink')=>{const dx=b[0]-a[0],dy=b[1]-a[1],L=Math.hypot(dx,dy)||1,ux=dx/L,uy=dy/L,nx=-uy,ny=ux,ah=3.2;return[line(a,b,c),{s:'path',d:`M ${fmt(b[0]-ux*ah+nx*ah*.65)} ${fmt(b[1]-uy*ah+ny*ah*.65)} L ${pt(b)} L ${fmt(b[0]-ux*ah-nx*ah*.65)} ${fmt(b[1]-uy*ah-ny*ah*.65)}`,c}]};
  /* Turtle program, run here, never as code: JSON commands with loops, so symmetric drawings come out exact.
     fd/bk n, rt/lt deg, arc r deg (r>0 turns left), circle r, pu, pd, goto x y, seth deg, color c, fill true|false,
     name "id" (names the next stroke), text "s" [size], repeat n [cmds]. Any units: the result is fitted to 0..100. */
  function turtle(e,c0){
    let x=0,y=0,a=0,down=true,c=c0,fill=false,nm,ops=0,run=null;const used={};const runs=[],texts=[];
    const end=()=>{if(run&&run.pts.length>1)runs.push(run);run=null};
    const to=(nx,ny)=>{if(down){if(!run){run={pts:[[x,y]],c,fill,n:nm};nm=undefined}run.pts.push([nx,ny])}x=nx;y=ny};
    const fd=d=>{const r=a*Math.PI/180;to(x+Math.cos(r)*d,y+Math.sin(r)*d)};
    function exec(cmds,depth){if(!Array.isArray(cmds)||depth>5)return;
      for(const cmd of cmds.slice(0,200)){if(!Array.isArray(cmd)||++ops>6000||runs.length>40)return;
        const [op,p,q]=cmd,n=v=>cap(num(v,0),-1000,1000);
        if(op==='fd'||op==='forward')fd(n(p));else if(op==='bk'||op==='back')fd(-n(p));
        else if(op==='rt'||op==='right')a+=n(p);else if(op==='lt'||op==='left')a-=n(p);else if(op==='seth')a=n(p);
        else if(op==='arc'||op==='circle'){const r=n(p),deg=op==='circle'?360:cap(num(q,90),-720,720),k=Math.max(2,Math.ceil(Math.abs(deg)/10)),th=deg/k,ch=2*Math.abs(r)*Math.sin(Math.abs(th)*Math.PI/360)*Math.sign(th),dir=r>=0?-1:1;
          for(let i=0;i<k;i++){a+=dir*th/2;fd(ch);a+=dir*th/2}}
        else if(op==='pu'||op==='penup'){end();down=false}else if(op==='pd'||op==='pendown')down=true;
        else if(op==='goto')to(n(p),n(q));
        else if(op==='color'){end();c=color(p,c0)}else if(op==='fill'){end();fill=p!==false}
        else if(op==='name'){end();const b=name(p);if(b){used[b]=(used[b]||0)+1;nm=used[b]>1?b+used[b]:b}}   // a name inside a loop: petal, petal2, petal3...
        else if(op==='text'&&typeof p==='string'&&p.trim())texts.push({text:p,at:[x,y],c,size:num(q,8)});
        else if(op==='repeat'){const k=cap(Math.round(num(p,0)),0,360);for(let i=0;i<k&&ops<=6000;i++)exec(q,depth+1)}
      }}
    exec(e.program||e.cmds,0);end();
    const all=[...runs.flatMap(r=>r.pts),...texts.map(t=>t.at)];if(!all.length)return[];
    const b=box(all),k=88/Math.max(b[2]-b[0],b[3]-b[1],1e-9),m=p=>[50+(p[0]-(b[0]+b[2])/2)*k,50+(p[1]-(b[1]+b[3])/2)*k];
    const ps=[];
    for(const r of runs){const pts=r.pts.map(m);
      // a path takes at most 160 commands: long strokes go out in pieces (a piece too long to close is not filled)
      for(let i=0;i<pts.length-1;i+=149){const seg=pts.slice(i,i+150),whole=seg.length===pts.length;
        ps.push({s:'path',d:'M '+seg.map(pt).join(' L ')+(whole&&r.fill?' Z':''),c:r.c,fill:whole&&r.fill,n:i?undefined:r.n})}}
    for(const t of texts)ps.push(text(t.text,m(t.at),t.c,t.size));
    return ps;
  }
  function presets(e){
    const c=color(e.color),fill=e.fill===true,t=e.t,ps=[];
    if(t==='turtle')return turtle(e,c);
    if(t==='ellipse'){const rx=Math.max(.01,num(e.rx,1.5)),ry=Math.max(.01,num(e.ry,1));return[{s:'ellipse',at:[50,50],rx:44*rx/Math.max(rx,ry),ry:44*ry/Math.max(rx,ry),c,fill}]}
    if(t==='poly'||t==='diamond'||t==='star'){
      let pts=e.pts;
      if(t==='diamond')pts=[[50,5],[95,50],[50,95],[5,50]];
      else if(!Array.isArray(pts)||t==='star'){const n=cap(Math.round(num(e.sides,t==='star'?5:6)),3,12);pts=Array.from({length:t==='star'?n*2:n},(_,i)=>{const a=-Math.PI/2+2*Math.PI*i/(t==='star'?n*2:n),r=t==='star'&&i%2?20:44;return[50+Math.cos(a)*r,50+Math.sin(a)*r]})}
      return[{s:'poly',pts,c,fill}];
    }
    if(t==='pill'){
      const lbl=String(e.text||e.label||'').replace(/\s+/g,' ').trim().slice(0,40);
      // a long label wraps to two lines inside a taller pill, and the text is sized from the pill's inner width
      const words=lbl.split(' ');let lines=[lbl];
      if(lbl.length>13&&words.length>1){let best=1,bd=1e9;for(let k=1;k<words.length;k++){const d=Math.abs(words.slice(0,k).join(' ').length-words.slice(k).join(' ').length);if(d<bd){bd=d;best=k}}lines=[words.slice(0,best).join(' '),words.slice(best).join(' ')]}
      const two=lines.length>1,y0=two?20:28,y1=two?80:72,rr=(y1-y0)/2;
      const pillParts=[{s:'path',d:`M 16 ${y0} H 84 A ${rr} ${rr} 0 0 1 84 ${y1} H 16 A ${rr} ${rr} 0 0 1 16 ${y0} Z`,c,fill},{s:'circle',at:[8,50],r:.5,c,n:'left'},{s:'circle',at:[92,50],r:.5,c,n:'right'}];
      if(lbl){const widest=Math.max(...lines.map(l=>l.length)),fs=Math.max(3,Math.min(10,64/(widest*.6),two?13:20));
        lines.forEach((ln,i)=>pillParts.push(text(ln,[50,50+fs*.33+(i-(lines.length-1)/2)*fs*1.15],c==='ink'?'ink':c,fs)))}
      return pillParts;
    }
    if(t==='cylinder')return[{s:'path',d:'M 15 20 C 15 5 85 5 85 20 L 85 80 C 85 95 15 95 15 80 Z',c,fill},{s:'ellipse',at:[50,20],rx:35,ry:11,c}];
    if(t==='cloud')return[{s:'path',d:'M 20 80 C 2 80 2 48 18 45 C 10 20 38 10 50 26 C 66 6 94 22 84 45 C 100 48 98 80 80 80 Z',c,fill}];
    if(t==='angle'){
      const deg=Array.isArray(e.deg)?e.deg:[0,60],a=cap(num(deg[0]),-360,360)*Math.PI/180,b=cap(num(deg[1],60),-360,360)*Math.PI/180,origin=[50,50],p=(r,rad=42)=>[50+Math.cos(r)*rad,50-Math.sin(r)*rad];
      const p1=p(a,22),p2=p(b,22),delta=b-a,large=Math.abs(delta)>Math.PI?1:0,sweep=delta>=0?0:1;
      return[line(origin,p(a),c,'rayA'),line(origin,p(b),c,'rayB'),{s:'path',d:`M ${pt(p1)} A 22 22 0 ${large} ${sweep} ${pt(p2)}`,c,n:'arc'},circle(origin,1.5,c,true,'vertex')];
    }
    if(t==='brace'){
      if(e.orient==='v')return[{s:'path',d:'M 35 5 Q 50 5 50 25 L 50 37 Q 50 50 65 50 Q 50 50 50 63 L 50 75 Q 50 95 35 95',c}];
      return[{s:'path',d:'M 5 35 Q 5 50 25 50 L 37 50 Q 50 50 50 65 Q 50 50 63 50 L 75 50 Q 95 50 95 35',c}];
    }
    if(t==='circuit'){
      const ck=String(e.kind||'resistor').toLowerCase();
      ps.push(circle([8,50],1,c,true,'left'),circle([92,50],1,c,true,'right'));
      if(ck==='capacitor'){
        ps.push(line([8,50],[42,50],c,'leadL'),line([42,24],[42,76],c,'plateL'),line([58,24],[58,76],c,'plateR'),line([58,50],[92,50],c,'leadR'));
      }else if(ck==='battery'){
        ps.push(line([8,50],[40,50],c,'leadL'),line([40,20],[40,80],'red','pos'),line([52,35],[52,65],'blue','neg'),line([60,20],[60,80],'red'),line([68,35],[68,65],'blue'),line([68,50],[92,50],c,'leadR'));
      }else if(ck==='inductor'){
        ps.push({s:'path',d:'M 8 50 H 20 C 20 26 35 26 35 50 C 35 26 50 26 50 50 C 50 26 65 26 65 50 C 65 26 80 26 80 50 H 92',c,n:'coils'});
      }else if(ck==='diode'){
        ps.push(line([8,50],[34,50],c),{s:'poly',pts:[[34,28],[34,72],[64,50]],c,fill:true,n:'anode'},line([64,28],[64,72],c,'cathode'),line([64,50],[92,50],c));
      }else if(ck==='switch'){
        ps.push(line([8,50],[32,50],c),circle([34,50],3.5,c,true,'pivot'),line([34,50],[66,28],'orange','arm'),circle([68,50],3.5,c,true,'contact'),line([70,50],[92,50],c));
      }else if(ck==='gate'){
        ps.push(line([8,34],[28,34],c,'inA'),line([8,66],[28,66],c,'inB'),{s:'path',d:'M 28 20 H 54 A 30 30 0 0 1 54 80 H 28 Z',c,fill,n:'body'},line([84,50],[94,50],c,'out'));
      }else{
        ps.push({s:'path',d:'M 8 50 H 22 L 29 30 L 39 70 L 49 30 L 59 70 L 69 30 L 76 50 H 92',c,n:'zigzag'});
      }
      return ps;
    }
    if(t==='equation'){
      const lines=(Array.isArray(e.lines)?e.lines:[e.text||e.label||'E = mc²']).filter(Boolean).slice(0,4).map(s=>String(s).slice(0,34));
      const h=Math.max(44,lines.length*20+16);
      ps.push({s:'path',d:`M 10 ${50-h/2+6} Q 10 ${50-h/2} 16 ${50-h/2} H 84 Q 90 ${50-h/2} 90 ${50-h/2+6} V ${50+h/2-6} Q 90 ${50+h/2} 84 ${50+h/2} H 16 Q 10 ${50+h/2} 10 ${50+h/2-6} Z`,c,fill:true,n:'frame'});
      lines.forEach((ln,i)=>{
        const y=50-(lines.length-1)*10+i*20;
        const hi=e.hl===i;
        ps.push(text(ln,[50,y],hi?'orange':'ink',Math.max(3,Math.min(11,74/Math.max(ln.length*.64,1)))));
      });
      return ps;
    }
    if(t==='flowchart'){
      const nodes=(Array.isArray(e.nodes)?e.nodes:[]).slice(0,6);if(!nodes.length)return[];
      const dir=e.dir==='col'?'col':'row',n=nodes.length,pos={},boxSize={};
      nodes.forEach((nd,i)=>{
        const id=name(nd&&nd.id)||('n'+i),col=color(nd&&nd.c,c),kind=String(nd&&nd.kind||'process').toLowerCase(),lbl=String(nd&&nd.label||id).slice(0,28);
        let cx,cy,w,h;
        if(dir==='col'){cx=50;cy=n===1?50:14+(72/(n-1))*i;w=Math.min(46,Math.max(24,lbl.length*3.2+10));h=Math.min(18,54/Math.max(n,1))}
        else if(n<=5){cx=n===1?50:14+(72/(n-1))*i;cy=50;w=Math.min(28,78/n);h=n>=4?26:22}
        else{const row=Math.floor(i/3),per=row===0?3:n-3;cx=per===1?50:18+(64/(per-1))*(i%3);cy=row===0?28:72;w=24;h=18}
        pos[id]=[cx,cy];boxSize[id]=[w,h];
        if(false){
          const r=h/2,x0=cx-w/2+r,x1=cx+w/2-r;
          ps.push({s:'path',d:`M ${fmt(x0)} ${fmt(cy-r)} H ${fmt(x1)} A ${fmt(r)} ${fmt(r)} 0 0 1 ${fmt(x1)} ${fmt(cy+r)} H ${fmt(x0)} A ${fmt(r)} ${fmt(r)} 0 0 1 ${fmt(x0)} ${fmt(cy-r)} Z`,c:col,fill:true,n:id});
        }else if(kind==='decision'){
          ps.push({s:'poly',pts:[[cx,cy-h*.68],[cx+w*.56,cy],[cx,cy+h*.68],[cx-w*.56,cy]],c:col,fill:true,n:id});
        }else if(kind==='data'){
          const sk=4;ps.push({s:'poly',pts:[[cx-w/2+sk,cy-h/2],[cx+w/2+sk,cy-h/2],[cx+w/2-sk,cy+h/2],[cx-w/2-sk,cy+h/2]],c:col,fill:true,n:id});
        }else{
          const rd=(kind==='start'||kind==='end')?Math.min(h/2,w/2)*.9:3.5,x0=cx-w/2,y0=cy-h/2,x1=cx+w/2,y1=cy+h/2;
          ps.push({s:'path',d:`M ${fmt(x0+rd)} ${fmt(y0)} H ${fmt(x1-rd)} Q ${fmt(x1)} ${fmt(y0)} ${fmt(x1)} ${fmt(y0+rd)} V ${fmt(y1-rd)} Q ${fmt(x1)} ${fmt(y1)} ${fmt(x1-rd)} ${fmt(y1)} H ${fmt(x0+rd)} Q ${fmt(x0)} ${fmt(y1)} ${fmt(x0)} ${fmt(y1-rd)} V ${fmt(y0+rd)} Q ${fmt(x0)} ${fmt(y0)} ${fmt(x0+rd)} ${fmt(y0)} Z`,c:col,fill:true,n:id});
        }
        {const words=lbl.split(/\s+/);let lines=[lbl];
          if(lbl.includes('\n'))lines=lbl.split('\n').map(x=>x.trim()).filter(Boolean).slice(0,2);else
          if(lbl.length>10&&words.length>1){let best=1,bd=1e9;for(let k=1;k<words.length;k++){const d=Math.abs(words.slice(0,k).join(' ').length-words.slice(k).join(' ').length);if(d<bd){bd=d;best=k}}lines=[words.slice(0,best).join(' '),words.slice(best).join(' ')]}
          const widest=Math.max(...lines.map(l=>l.length)),room=kind==='decision'?w*.7:w-4;
          const fs=Math.max(2,Math.min(8,room/(Math.max(widest,1)*.62),lines.length>1?h/2.6:h));
          lines.forEach((ln,k)=>ps.push(text(ln,[cx,cy+fs*.33+(k-(lines.length-1)/2)*fs*1.15],col==='ink'?'ink':col,fs)))}
      });
      const edges=Array.isArray(e.edges)&&e.edges.length?e.edges.slice(0,8):nodes.slice(0,-1).map((nd,i)=>[(nd&&nd.id)||('n'+i),(nodes[i+1]&&nodes[i+1].id)||('n'+(i+1))]);
      edges.forEach(ed=>{
        if(!Array.isArray(ed)||ed.length<2)return;
        const a=pos[String(ed[0])],b=pos[String(ed[1])],sa=boxSize[String(ed[0])],sb=boxSize[String(ed[1])];
        if(!a||!b||!sa||!sb)return;
        const dx=b[0]-a[0],dy=b[1]-a[1],L=Math.hypot(dx,dy)||1,ux=dx/L,uy=dy/L;
        const oa=Math.min((sa[0]/2+1)/Math.max(Math.abs(ux),.01),(sa[1]/2+1)/Math.max(Math.abs(uy),.01));
        const ob=Math.min((sb[0]/2+1)/Math.max(Math.abs(ux),.01),(sb[1]/2+1)/Math.max(Math.abs(uy),.01));
        const p1=[a[0]+ux*oa,a[1]+uy*oa],p2=[b[0]-ux*ob,b[1]-uy*ob];
        ps.push(...arrowSeg(p1,p2,c));
        if(ed[2])ps.push(text(String(ed[2]).slice(0,10),[(p1[0]+p2[0])/2,(p1[1]+p2[1])/2-3.5],'orange',7));
      });
      return ps;
    }
    if(t==='sequence'){
      const actors=(Array.isArray(e.actors)?e.actors:[]).slice(0,4).map(a=>String(a).slice(0,12));if(actors.length<2)return[];
      const ax={};
      actors.forEach((a,i)=>{const x=16+(68/(actors.length-1))*i;ax[a]=x;const an=name(a)||('a'+i);ps.push(rect([x,14],20,12,c,true,an),text(a,[x,16.5],c,7.5),{s:'path',d:`M ${fmt(x)} 20 L ${fmt(x)} 92`,c:'ink'});});
      const msgs=(Array.isArray(e.messages)?e.messages:[]).slice(0,5);
      msgs.forEach((m,i)=>{
        if(!m||typeof m!=='object')return;
        const x1=ax[String(m.from)],x2=ax[String(m.to)],y=32+i*(52/Math.max(msgs.length,1));
        if(x1==null||x2==null)return;
        const mc=color(m.color,m.dashed?'purple':'blue');
        if(Math.abs(x1-x2)<1){ps.push({s:'path',d:`M ${fmt(x1)} ${fmt(y)} C ${fmt(x1+14)} ${fmt(y)} ${fmt(x1+14)} ${fmt(y+7)} ${fmt(x1)} ${fmt(y+7)}`,c:mc});if(m.label)ps.push(text(String(m.label).slice(0,14),[x1+10,y-2],mc,6.5));}
        else{ps.push(...arrowSeg([x1,y],[x2,y],mc));if(m.label)ps.push(text(String(m.label).slice(0,18),[(x1+x2)/2,y-3],mc,7));}
      });
      return ps;
    }
    if(t==='chemistry'){
      const ck=String(e.kind||(e.reactants||e.reactant?'reaction':e.atoms?'chain':'ring')).toLowerCase();
      if(ck==='reaction'){
        const reac=(Array.isArray(e.reactants)?e.reactants:[e.reactant||'A + B']).join(' + ').slice(0,22);
        const prod=(Array.isArray(e.products)?e.products:[e.product||'C']).join(' + ').slice(0,22);
        const fit=s=>Math.min(8,34/Math.max(1,s.length*.58));   // the formula stays inside its box
        ps.push(rect([20,52],38,22,'blue',true,'reactant'),text(reac,[20,54],'blue',fit(reac)),rect([80,52],38,22,'green',true,'product'),text(prod,[80,54],'green',fit(prod)));
        ps.push(...arrowSeg([41,52],[59,52],'ink'));
        if(e.reversible)ps.push(...arrowSeg([59,58],[41,58],'orange'));
        if(e.reagent)ps.push(text(String(e.reagent).slice(0,16),[50,32],'orange',7.5));
        return ps;
      }
      if(ck==='chain'){
        const atoms=(Array.isArray(e.atoms)?e.atoms:['H3C','CH2','OH']).slice(0,5).map(a=>String(a).slice(0,8));
        const bonds=Array.isArray(e.bonds)?e.bonds:[];
        const x0=atoms.length===1?50:16,step=atoms.length>1?68/(atoms.length-1):0;
        atoms.forEach((a,i)=>{const x=x0+i*step;ps.push(circle([x,50],7,c,true,'a'+i),text(a,[x,53],c,8.5));if(i<atoms.length-1){const x2=x+step,b=num(bonds[i],1);if(b===2){ps.push(line([x+7,48],[x2-7,48],'ink'),line([x+7,52],[x2-7,52],'ink'));}else if(b===3){ps.push(line([x+7,46],[x2-7,46],'ink'),line([x+7,50],[x2-7,50],'ink'),line([x+7,54],[x2-7,54],'ink'));}else{ps.push(line([x+7,50],[x2-7,50],'ink'));}}});
        (Array.isArray(e.branches)?e.branches:[]).slice(0,4).forEach(br=>{
          const idx=cap(Math.round(num(br&&br.at,0)),0,atoms.length-1),x=x0+idx*step,up=br&&br.dir==='up',y2=up?22:78;
          ps.push(line([x,up?43:57],[x,up?29:71],'ink'),text(String(br&&br.label||'H').slice(0,6),[x,y2],'orange',8));
        });
        return ps;
      }
      const sides=String(e.ring||'').toLowerCase()==='pentane'?5:6,rad=26;
      const vx=Array.from({length:sides},(_,i)=>{const a=-Math.PI/2+2*Math.PI*i/sides;return[50+rad*Math.cos(a),50+rad*Math.sin(a)]});
      for(let i=0;i<sides;i++){const p1=vx[i],p2=vx[(i+1)%sides];ps.push(line(p1,p2,c,'s'+i));
        if(String(e.ring||'benzene').toLowerCase()==='benzene'&&i%2===0){const q1=[50+(p1[0]-50)*.76,50+(p1[1]-50)*.76],q2=[50+(p2[0]-50)*.76,50+(p2[1]-50)*.76];ps.push(line(q1,q2,'blue'));}}
      if(e.ring==='benzene')ps.push(circle([50,50],rad*.42,'blue',false,'aromatic'));
      (Array.isArray(e.subs)?e.subs:[]).slice(0,6).forEach(sb=>{
        const idx=cap(Math.round(num(sb&&sb.pos,0)),0,sides-1),v=vx[idx],dx=v[0]-50,dy=v[1]-50,L=Math.hypot(dx,dy)||1,end=[v[0]+dx/L*14,v[1]+dy/L*14];
        ps.push(line(v,end,'ink'),text(String(sb&&sb.label||'R').slice(0,8),[end[0]+dx/L*7,end[1]+dy/L*7+2],'orange',8));
      });
      return ps;
    }
    if(t==='geometry'){
      const shape=String(e.shape||e.kind||'triangle').toLowerCase();
      const lbls=Array.isArray(e.labels)?e.labels:['A','B','C'];
      if(shape==='circle_tangent'){
        ps.push(circle([44,50],28,c,false,'circle'),circle([44,50],2,c,true,'O'),line([44,50],[72,50],'blue','radius'),line([72,12],[72,88],'orange','tangent'),circle([72,50],2,'orange',true,'P'));
        ps.push(rect([68,46],8,8,'ink',false,'right_angle'),text('O',[39,49],c,8),text(lbls[0]||'r',[58,45],'blue',8),text(lbls[1]||'90°',[60,38],'ink',7),text(lbls[2]||'P',[79,52],'orange',8));
        return ps;
      }
      if(shape==='parallel_transversal'){
        ps.push(line([10,34],[90,34],c,'line1'),line([10,66],[90,66],c,'line2'),line([26,86],[74,14],'blue','transversal'));
        ps.push({s:'path',d:'M 65 34 A 8 8 0 0 0 58 27',c:'orange'},{s:'path',d:'M 45 66 A 8 8 0 0 0 38 59',c:'orange'});
        ps.push(text(lbls[0]||'L1',[15,28],c,7.5),text(lbls[1]||'L2',[15,60],c,7.5),text(lbls[2]||'θ',[70,26],'orange',8));
        return ps;
      }
      const pA=shape==='right_triangle'?[22,20]:[50,16],pB=[22,80],pC=[80,80];
      ps.push({s:'poly',pts:[pA,pB,pC],c,fill:true,n:'triangle'});
      if(shape==='right_triangle'||e.height){ps.push(rect([26,76],8,8,'orange',false,'right_angle'));}
      if(e.height&&shape!=='right_triangle'){ps.push(line(pA,[50,80],'orange','altitude'));}
      if(e.incircle){ps.push(circle([50,60],19,'purple',false,'incircle'));}
      ps.push(text(lbls[0]||'a',[15,52],c,8.5),text(lbls[1]||'b',[50,89],c,8.5),text(lbls[2]||'c',[68,46],'blue',8.5));
      return ps;
    }
    if(t==='formula'){
      const rows=Array.isArray(e.rows)&&e.rows.length?e.rows.slice(0,3):[{lhs:e.lhs||'',num:e.num,den:e.den,expr:e.text||e.label,root:e.root}];
      const yStep=rows.length===1?0:28,y0=rows.length===1?50:50-((rows.length-1)*yStep)/2;
      if(e.frame!==false)ps.push({s:'path',d:'M 8 14 Q 8 8 14 8 H 86 Q 92 8 92 14 V 86 Q 92 92 86 92 H 14 Q 8 92 8 86 Z',c,fill:true,n:'frame'});
      rows.forEach((rw,i)=>{
        const y=y0+i*yStep,rc=e.hl===i?'orange':'ink';
        if(rw&&rw.num&&rw.den){
          const cx=rw.lhs?60:50;
          if(rw.lhs)ps.push(text(String(rw.lhs).slice(0,10)+' =', [26,y+3],rc,8.5));
          ps.push(text(String(rw.num).slice(0,14),[cx,y-5],rc,8),line([cx-18,y+1],[cx+18,y+1],rc,'frac'+i),text(String(rw.den).slice(0,14),[cx,y+12],rc,8));
        }else if(rw&&rw.root){
          ps.push({s:'path',d:`M 24 ${fmt(y+2)} L 29 ${fmt(y+8)} L 36 ${fmt(y-8)} H 76`,c:rc,n:'rad'+i},text(String(rw.root).slice(0,16),[56,y+3],rc,8.5));
        }else{
          const expr=String((rw&&(rw.expr||((rw.lhs?rw.lhs+' = ':'')+(rw.rhs||''))))||'E = mc²').slice(0,22);
          ps.push(text(expr,[50,y+3],rc,Math.min(10,Math.max(7.5,84/Math.max(expr.length*.6,1)))));
        }
      });
      return ps;
    }
    if(t==='organic'){
      const ck=String(e.kind||e.specimen||'cell').toLowerCase();
      if(ck==='dna'){
        ps.push({s:'path',d:'M 20 12 C 80 28 20 48 80 64 C 20 80 60 88 80 92',c:'blue',n:'strandA'},{s:'path',d:'M 80 12 C 20 28 80 48 20 64 C 80 80 40 88 20 92',c:'red',n:'strandB'});
        [20,38,56,74].forEach((y,i)=>ps.push(line([30,y],[70,y],i%2?'green':'orange','rung'+i)));
        return ps;
      }
      if(ck==='mitochondria'){
        ps.push({s:'path',d:'M 12 50 C 12 20 88 20 88 50 C 88 80 12 80 12 50 Z',c:'orange',fill:true,n:'outer'});
        ps.push({s:'path',d:'M 22 50 C 26 32 34 32 36 50 C 38 66 44 66 46 50 C 48 32 56 32 58 50 C 60 66 68 66 70 50 C 72 34 78 36 78 50',c:'red',n:'cristae'});
        ps.push(circle([50,50],2,'green',true,'matrix'));
        return ps;
      }
      if(ck==='neuron'){
        ps.push({s:'path',d:'M 22 38 C 12 24 30 18 34 34 C 46 20 54 32 42 44 C 52 54 44 74 30 62 C 18 74 10 56 22 48 Z',c:'purple',fill:true,n:'soma'},circle([32,48],5,'blue',true,'nucleus'));
        ps.push(line([44,48],[84,48],'orange','axon'),rect([58,48],10,9,'green',true),rect([72,48],10,9,'green',true),circle([88,40],4,'red',true,'synapse'),circle([88,56],4,'red',true));
        return ps;
      }
      if(ck==='membrane'){
        for(let i=0;i<7;i++){const x=14+i*12;if(i===3)continue;ps.push(circle([x,34],4.5,'blue',true),line([x-1.5,38.5],[x-1.5,48],'orange'),line([x+1.5,38.5],[x+1.5,48],'orange'),circle([x,66],4.5,'blue',true),line([x-1.5,52],[x-1.5,61.5],'orange'),line([x+1.5,52],[x+1.5,61.5],'orange'));}
        ps.push({s:'path',d:'M 44 26 H 56 Q 60 50 56 74 H 44 Q 40 50 44 26 Z',c:'green',fill:true,n:'channel'});
        return ps;
      }
      ps.push({s:'path',d:'M 16 42 C 12 16 58 8 82 28 C 96 48 86 84 52 88 C 20 90 10 66 16 42 Z',c:'green',fill:true,n:'membrane'});
      ps.push(circle([46,48],15,'purple',true,'nucleus'),circle([46,48],5,'blue',true,'nucleolus'),{s:'path',d:'M 68 58 C 78 52 80 68 68 70 Z',c:'orange',fill:true,n:'mitochondria'});
      return ps;
    }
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
      const nr=cap(t==='grid'?Math.round(num(e.rows,num(e.n,rows.length||3))):rows.length,1,6),nc=cap(t==='grid'?Math.round(num(e.cols,num(e.m,rows.length?Math.max(1,...rows.map(r=>Array.isArray(r)?r.length:0)):3))):Math.max(1,...rows.map(r=>Array.isArray(r)?r.length:0)),1,6),h=84/nr;
      // column widths follow the longest cell text (min share keeps empty columns visible); the text then shrinks to fit its cell
      const len=k=>Math.max(2,...Array.from({length:nr},(_,r)=>rows[r]&&rows[r][k]!=null?String(rows[r][k]).length:0));
      const need=Array.from({length:nc},(_,k)=>len(k)+2),tot=need.reduce((x,y)=>x+y,0),ws=need.map(v=>88*v/tot);
      let x=6;
      for(let k=0;k<nc;k++){const w=ws[k],cxk=x+w/2;x+=w;
        for(let r=0;r<nr;r++){const at=[cxk,8+(r+.5)*h],highlight=Array.isArray(e.hl)&&e.hl.length===2&&e.hl[0]===r&&e.hl[1]===k||Array.isArray(e.hl)&&e.hl.some(v=>Array.isArray(v)&&v[0]===r&&v[1]===k),header=e.header===true&&r===0;
          ps.push(rect(at,w,h,highlight?'orange':c,!!(highlight||header),r+'_'+k));
          if(rows[r]&&rows[r][k]!=null){const str=String(rows[r][k]);ps.push(text(rows[r][k],at,highlight?'orange':'ink',Math.max(3,Math.min(10,h*.5,(w-2)/(Math.max(str.length,1)*.6)))))}}}
      return ps;
    }
    return[];
  }
  function compile(e){
    if(!e||!kinds.has(e.t))return null;
    const raw=e.t==='group'?(Array.isArray(e.parts)?e.parts:[]):presets(e),limit=e.t==='group'?64:96,parts=[],anchors=Object.create(null);let dropped=Math.max(0,raw.length-limit);
    for(const p of raw.slice(0,limit)){const q=part(p,color(e.color));if(!q){dropped++;continue}if(q.n&&Object.hasOwn(anchors,q.n)){dropped++;continue}parts.push(q);if(q.n)anchors[q.n]=[(q.bbox[0]+q.bbox[2])/2,(q.bbox[1]+q.bbox[3])/2]}
    return parts.length?{parts,anchors,bounds:union(parts.map(p=>p.bbox)),dropped}:null;
  }
  function parseFn(source){
    if(typeof source!=='string'||source.length>256)return null;
    const tokens=source.match(/(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?|[a-z]+|[^\s]/g)||[];
    if(!tokens.length||tokens.length>128)return null;
    let pos=0,depth=0;const fns={sin:Math.sin,cos:Math.cos,tan:Math.tan,exp:Math.exp,log:Math.log,ln:Math.log,sqrt:Math.sqrt,abs:Math.abs};
    const accept=t=>tokens[pos]===t&&(pos++,true),need=t=>{if(!accept(t))throw Error('syntax')};
    function atom(){if(++depth>24)throw Error('depth');let f;const t=tokens[pos++];
      if(t==='('){f=expression();need(')')}
      else if(t==='x')f=x=>x;
      else if(t==='pi'||t==='e'){const n=t==='pi'?Math.PI:Math.E;f=()=>n}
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
    // Vectors (arrows from the origin or from a point) and labelled points, in data coordinates.
    const xy=p=>Array.isArray(p)&&p.length>=2&&p.slice(0,2).every(Number.isFinite)?[+p[0],+p[1]]:null;
    const vectors=(Array.isArray(e.vectors)?e.vectors.slice(0,8):[]).map(v=>v&&{from:xy(v.from)||[0,0],to:xy(v.to),label:typeof v.label==='string'?v.label.slice(0,12):'',color:color(v.color,color(e.color))}).filter(v=>v&&v.to);
    const dots=(Array.isArray(e.points)&&!sources.some(s=>s.points)?e.points.slice(0,16):[]).map(p=>p&&{at:xy(p.at||p),label:typeof p.label==='string'?p.label.slice(0,12):'',color:color(p.color,color(e.color))}).filter(p=>p&&p.at);
    if(!sources.length&&!vectors.length&&!dots.length)return null;
    const extra=[...vectors.flatMap(v=>[v.from,v.to]),...dots.map(d=>d.at)];
    const xs=[...sources.flatMap(s=>s.points?s.points.map(p=>p[0]):[]),...extra.map(p=>p[0])];
    const xrange=validRange(e.xrange)?e.xrange.slice():xs.length&&Math.max(...xs)>Math.min(...xs)?(extra.length?padNice(Math.min(0,...xs),Math.max(0,...xs)):[Math.min(...xs),Math.max(...xs)]):[-3,3];
    const sample=s=>s.fn?Array.from({length:161},(_,i)=>{const x=xrange[0]+(xrange[1]-xrange[0])*i/160,y=s.fn(x);return Number.isFinite(y)?[x,y]:null}):s.points.filter(p=>p[0]>=xrange[0]&&p[0]<=xrange[1]);
    const sampled=sources.map(sample),ys=[...sampled.flat().filter(Boolean).map(p=>p[1]),...extra.map(p=>p[1])].filter(y=>Math.abs(y)<=1e6);if(!ys.length)return null;
    let yrange=validRange(e.yrange)?e.yrange.slice():(extra.length?padNice:niceRange)(Math.min(0,...ys),Math.max(0,...ys));if(yrange[0]===yrange[1])yrange=[yrange[0]-1,yrange[1]+1];
    const span=yrange[1]-yrange[0],series=sampled.map((points,i)=>{const out=[];for(let j=0;j<points.length;j++){const p=points[j],prev=points[j-1];if(p&&prev&&sources[i].fn){const mid=sources[i].fn((p[0]+prev[0])/2);if(!Number.isFinite(mid)||Math.abs(mid-(p[1]+prev[1])/2)>span*.5)out.push(null)}out.push(p&&p[1]>=yrange[0]&&p[1]<=yrange[1]?p:null)}return{points:out,color:sources[i].color}});
    function at(u){if(!Number.isFinite(u)||u<0||u>1||!sources.length)return null;const x=xrange[0]+u*(xrange[1]-xrange[0]),s=sources[0];let y;
      if(s.fn)y=s.fn(x);else{const p=s.points,k=p.findIndex(q=>q[0]>=x);if(k<0)return null;if(p[k][0]===x)y=p[k][1];else if(k>0){const a=p[k-1],b=p[k];y=a[1]+(b[1]-a[1])*(x-a[0])/(b[0]-a[0])}else return null}
      return Number.isFinite(y)&&y>=yrange[0]&&y<=yrange[1]?[x,y]:null;
    }
    const ticks=r=>niceTicks(r[0],r[1]);
    // equal: one unit is the same length on both axes (default when vectors are drawn, so rotations look right)
    const equal=e.equal!=null?Boolean(e.equal):vectors.length>0;
    return{series,vectors,dots,equal,xrange,yrange,point:at,ticks:{x:ticks(xrange),y:ticks(yrange)}};
  }
  // Round tick values a person would write: steps of 1, 2 or 5 x 10^k, about 4-7 ticks, 0 included when spanned.
  // Auto-fitted ranges widen to the next round tick, so sin(x) spans -1..1 and the end ticks are labelled.
  function niceRange(lo,hi){const t=niceTicks(lo,hi);if(t.length<2)return[lo,hi];const st=t[1]-t[0];
    return[+(Math.floor(lo/st+1e-9)*st).toPrecision(12),+(Math.ceil(hi/st-1e-9)*st).toPrecision(12)]}
  // Room past arrow tips and points so labels fit: 15% on each side the data reaches, then rounded.
  function padNice(lo,hi){const p=(hi-lo)*.15;return niceRange(lo<0?lo-p:lo,hi>0?hi+p:hi)}
  function niceTicks(lo,hi,target=5){const span=hi-lo;if(!(span>0)||!Number.isFinite(span))return[];
    const raw=span/target,mag=10**Math.floor(Math.log10(raw)),norm=raw/mag,step=(norm<1.5?1:norm<3?2:norm<7?5:10)*mag;
    const dec=Math.max(0,-Math.floor(Math.log10(step)+1e-9)),out=[];
    for(let v=Math.ceil(lo/step-1e-9)*step;v<=hi+step*1e-9;v+=step)out.push(+v.toFixed(dec)+0);   // +0 turns -0 into 0
    return out}
  return{kinds,compile,path,parseFn,graph,niceTicks};
})();
if(typeof module!=='undefined')module.exports=Figures;




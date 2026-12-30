/* The sheet gets drafted. While the public sources answer, the real 17 x 11 sheet is plotted in its own linework: the
   photo from the map is laid on the paper and bleaches out, the lots are traced corner to corner, each record is ruled in
   when it is really read, and the notes are lettered beside it. The ground is last: it lifts out of the sheet's own
   contours and lies back down into them. Every line stays where it was drawn, so the finished sheet is the drawing.
   Nothing here asks for data or holds the sheet back: the live sheet is underneath the whole time, and Skip, a tap or
   Escape shows it at once. */
"use strict";
window.LotDraft=(()=>{
  const el=id=>document.getElementById(id),still=()=>matchMedia("(prefers-reduced-motion: reduce)").matches,GIVE_UP=25000,NS="http://www.w3.org/2000/svg";
  const ORDER=["juris","road","power","water","wet","flood","soils"],ALL=[...ORDER,"terrain"];
  const NAMES={juris:["City limits","TxGIO"],road:["Roads","TxDOT"],power:["Power lines","HIFLD"],water:["Streams","USGS"],wet:["Wetlands","USFWS"],flood:["Flood","FEMA"],soils:["Soils","USDA"],terrain:["Ground","USGS"]};
  let run=null;const drawn=new Set();
  const ok=(s,k)=>s.layers[k]?.status==="ok";
  // a source that failed gets its second try before the drawing says so
  const settled=(s,k)=>{const st=s.layers[k]?.status;return !!st&&st!=="wait"&&(st!=="fail"||!!s._done)};

  /* ---- what each record says, in the words the report uses ---- */
  function says(s,k){const l=s.layers[k];if(!l||l.status==="fail")return "Didn't answer this time";
    if(l.status!=="ok")return k==="flood"?"No FEMA flood map here":"No public map here";
    if(k==="juris")return l.text||(l.name?"City of "+l.name:"Outside mapped city limits");
    if(k==="road")return l.touches?(l.names.length?l.names.join(", "):"Mapped road within about 100 ft"):"No mapped road within about 100 ft";
    if(k==="power")return l.nearest?lineDistText(l.nearest.d,true):"None mapped within "+(s.powerMi||CONFIG.powerRadiusMi)+" miles";
    if(k==="water")return waterText({...l,names:[]});
    if(k==="wet")return wetPositive(l)?"About "+wetPercent(l)+" mapped wetland or water":l.nearby?"None on the lots, some nearby":"None mapped";
    if(k==="flood")return floodFinding(l);
    if(k==="soils")return l.units.length?String(l.units[0].name).split(",")[0]:"No soil units returned";
    return fmt(l.relief,0)+" ft top to bottom, "+fmt(l.meanSlope,1)+"% average slope"}

  const clamp=t=>Math.max(0,Math.min(1,t)),ease=t=>t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2,glide=t=>t<.5?2*t*t:1-Math.pow(-2*t+2,2)/2,part=(t,a,b)=>ease(clamp((t-a)/(b-a)));
  const make=(tag,at,into)=>{const n=document.createElementNS(NS,tag);for(const k in at)n.setAttribute(k,at[k]);into?.append(n);return n};
  const wait=(R,ms)=>new Promise(r=>{if(R.over)return r();const t=setTimeout(r,ms);R.wake=()=>{clearTimeout(t);r()}});
  const frames=(R,ms,fn)=>new Promise(done=>{const t0=performance.now();(function step(now){if(R.over)return done();const t=clamp((now-t0)/ms);fn(t);t<1?requestAnimationFrame(step):done()})(t0)});

  /* ---- contours as whole lines, low to high, so each one can be drawn from end to end ---- */
  function contourLines(s){const g=s.layers.terrain.grid,iv=s._contourDraw?.iv||[1,2,5,10,20,50,100].find(v=>frameRelief(g)/v<=16)||100,T=sheetXform(s),levels=new Map();
    for(const [a,b,c,d,lv] of contourSegs(g,iv)){let L=levels.get(lv);if(!L)levels.set(lv,L=[]);L.push([T.X(a).toFixed(1)+" "+T.Y(b).toFixed(1),T.X(c).toFixed(1)+" "+T.Y(d).toFixed(1)])}
    return [...levels].sort((a,b)=>a[0]-b[0]).map(([lv,segs])=>{const at=new Map(),used=new Uint8Array(segs.length);segs.forEach((e,i)=>e.forEach(p=>{const l=at.get(p);l?l.push(i):at.set(p,[i])}));
      let d="";const next=p=>{const i=at.get(p).find(i=>!used[i]);if(i===undefined)return null;used[i]=1;return segs[i][0]===p?segs[i][1]:segs[i][0]};
      const walk=p=>{const pts=[p];for(let q=next(p);q!==null;q=next(q))pts.push(q);return pts};
      segs.forEach((e,i)=>{if(used[i])return;used[i]=1;const f=walk(e[1]),b=walk(e[0]).reverse();d+="M"+[...b,...f].join("L")});
      return {d,major:Math.abs(lv/(iv*5)-Math.round(lv/(iv*5)))<1e-6}})}

  /* ---- plotting: every mark on the sheet knows how it is made, when it starts and how long it takes ---- */
  let CLIP=0;
  // straight runs are measured once here; asking the browser for a point along a long line on every frame is slow on a phone
  function measure(n){const d=n.localName==="path"&&n.getAttribute("d");if(!d||/[^MLHVZz\d\s.,-]/.test(d)||/[HV]/.test(d))return {len:n.getTotalLength()||1,at:q=>{const p=n.getPointAtLength(q);return [p.x,p.y]}};
    const X=[],Y=[],D=[];let len=0;for(const run of d.split("M")){const v=run.match(/-?[\d.]+/g);if(!v)continue;const from=X.length;for(let i=0;i+1<v.length;i+=2){const x=+v[i],y=+v[i+1];if(X.length>from)len+=Math.hypot(x-X[X.length-1],y-Y[Y.length-1]);X.push(x);Y.push(y);D.push(len)}
      if(/z/i.test(run)&&X.length>from){len+=Math.hypot(X[from]-X[X.length-1],Y[from]-Y[Y.length-1]);X.push(X[from]);Y.push(Y[from]);D.push(len)}}
    return {len:len||1,at:q=>{let a=0,b=D.length-1;while(b-a>1){const m=a+b>>1;D[m]<=q?a=m:b=m}const w=D[b]-D[a],f=w?Math.max(0,Math.min(1,(q-D[a])/w)):0;return [X[a]+(X[b]-X[a])*f,Y[a]+(Y[b]-Y[a])*f]}}}
  const clipTo=(R,n)=>{const id="drc"+(++CLIP),c=make("clipPath",{id},R.defs),r=make("rect",{x:-2400,y:-1600,width:0,height:3200},c);n.setAttribute("clip-path",`url(#${id})`);return {r,done(){n.removeAttribute("clip-path");c.remove()}}};
  const MARK={
    // one pen line, end to end
    trace(R,n){const {len,at}=measure(n),fill=n.getAttribute("fill"),tint=fill&&fill!=="none";return {set(p){n.style.strokeDasharray=`${(len*p).toFixed(1)} ${(len+20).toFixed(1)}`;if(tint)n.style.fillOpacity=clamp((p-.8)*5);},end(){n.style.strokeDasharray=n.style.fillOpacity=""},at:p=>at(len*p)}},
    // single-stroke lettering, written stroke by stroke
    write(R,n){const all=n.getAttribute("d"),strokes=all.split(/(?=M)/);return {set(p){n.setAttribute("d",strokes.slice(0,Math.max(1,Math.round(strokes.length*p))).join(""))},end(){n.setAttribute("d",all)}}},
    // set type is lettered left to right
    letter(R,n){const b=n.getBBox(),c=clipTo(R,n);c.r.setAttribute("x",b.x-2);c.r.setAttribute("y",b.y-3);c.r.setAttribute("height",b.height+6);return {set(p){c.r.setAttribute("width",(b.width+4)*p)},end:c.done}},
    // hatching and long lines are ruled across the drawing in the direction they run
    rule(R,n,a){const c=clipTo(R,n),cx=DX+DW/2,cy=DY+DH/2,from=a.from??-560,to=a.to??560;c.r.setAttribute("width",2400);return {set(p){c.r.setAttribute("transform",`translate(${cx} ${cy}) rotate(${a.deg}) translate(${from+(to-from)*p} 0)`)},end:c.done,at:a.line&&(p=>[a.line[0]+(a.line[2]-a.line[0])*p,a.line[1]+(a.line[3]-a.line[1])*p])}},
    fade(R,n){const o=+(n.getAttribute("opacity")||1);return {set(p){n.style.opacity=o*p},end(){n.style.opacity=""}}},
    press(R,n){const b=n.getBBox(),x=b.x+b.width/2,y=b.y+b.height/2;return {set(p){const k=1+.5*Math.pow(1-p,3);n.style.opacity=clamp(p*2.5);n.setAttribute("transform",`translate(${x} ${y}) scale(${k}) translate(${-x} ${-y})`)},end(){n.style.opacity="";n.removeAttribute("transform")}}}
  };
  // the notes column closes up as records arrive, so a legend sample is known by its shape, not by where it stands
  const noted=n=>!n.closest("g")&&+(n.getAttribute("x")||n.getAttribute("x1"))>=NX&&+(n.getAttribute("x")||n.getAttribute("x1"))<NX+20;
  const keyOf=n=>noted(n)&&n.localName!=="text"?n.localName+["width","height","fill","stroke","stroke-width","stroke-dasharray"].map(a=>n.getAttribute(a)).join():n.localName+(n.localName==="text"?n.textContent+"|"+n.getAttribute("x"):n.getAttribute("d")||["x","y","x1","y1","x2","y2","cx","cy","width","height","href"].map(a=>n.getAttribute(a)).join())+"|"+(n.parentNode.getAttribute("transform")||"")+(n.getAttribute("stroke")||"");
  // the part of a road, line or stream that shows in the drawing, as one direction to rule it in
  function heading(d){const p=[...d.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map(m=>[+m[1],+m[2]]),q=p.filter(([x,y])=>x>DX-60&&x<DX+DW+60&&y>DY-60&&y<DY+DH+60),pts=q.length>1?q:p;if(!pts.length)return {deg:0,from:0,to:0,line:[0,0,0,0]};let a=pts[0],b=a;for(let i=0;i<2;i++){const far=o=>pts.reduce((m,c)=>Math.hypot(c[0]-o[0],c[1]-o[1])>Math.hypot(m[0]-o[0],m[1]-o[1])?c:m,o);b=far(a);a=far(b)}
    if(a[0]>b[0])[a,b]=[b,a];const r=Math.atan2(b[1]-a[1],b[0]-a[0]),cx=DX+DW/2,cy=DY+DH/2,on=c=>(c[0]-cx)*Math.cos(r)+(c[1]-cy)*Math.sin(r);return {deg:r*180/Math.PI,from:Math.max(-560,on(a)-3),to:Math.min(560,on(b)+3),line:[...a,...b]}}

  // draw the sheet as of the records played so far; marks already made stay, new ones get a pen and a start time
  function plate(R,last){const s=R.s,v=R.view;v.layers={};for(const k in s.layers)v.layers[k]=last||(k==="adj"?R.adj:R.played.has(k))?s.layers[k]:{status:"wait"};
    const tmp=document.createElementNS(NS,"svg");v._drafting=!last;drawSheet(v,tmp);tmp.firstElementChild?.nextElementSibling?.matches("rect")&&tmp.firstElementChild.nextElementSibling.remove();
    const shot=tmp.querySelector("[data-basemap]");if(shot)shot.remove();
    if(!R.stamped){for(const g of tmp.querySelectorAll("g[pointer-events]"))if(/^PRELIMINARY/.test(g.textContent.trim()))g.remove();for(const t of tmp.querySelectorAll("text"))if(t.textContent==="PRELIMINARY")t.remove()}
    const topo=tmp.querySelector("[data-l=contours]");
    if(topo){const [a,b]=topo.children;R.topo||(R.topo=contourLines(s));topo.replaceChildren(...R.topo.map((c,i)=>{const n=(c.major?b:a).cloneNode();n.setAttribute("d",c.d);n.dataset.level=i;return n}))}
    // hatch and outline are separate strokes of the pen, so nothing else on the sheet has to change
    R.live=[];R.dry=[];R.shells.clear();R.wet.replaceChildren();R.defs.replaceChildren();R.sheet.replaceChildren(...tmp.childNodes);
    const now=performance.now(),seen=new Map(),fresh=[],pos=new Map();
    for(const n of R.sheet.querySelectorAll("path,line,rect,circle,text,image")){if(n.closest("defs"))continue;let k=keyOf(n);const c=(seen.get(k)||0)+1;seen.set(k,c);k+="#"+c;n._k=k;
      if(noted(n)||(n.localName==="text"&&!n.closest("g[transform]"))){const y=+(n.getAttribute("y")||n.getAttribute("y1")),was=R.pos.get(k);pos.set(k,y);if(was!==undefined&&Math.abs(was-y)>.3)n.animate?.([{transform:`translateY(${was-y}px)`},{transform:"none"}],{duration:520,easing:"cubic-bezier(.3,0,.2,1)"})}
      if(!R.born.has(k))fresh.push(n)}
    R.pos=pos;schedule(R,fresh,now);
    for(const n of R.sheet.querySelectorAll("path,line,rect,circle,text,image")){const b=n._k&&R.born.get(n._k);if(b&&now<b.t0+b.ms)R.live.push(start(R,n,b))}
    step(R,now)}
  // A mark is drawn on a light layer of its own and only joins the settled sheet once it is finished, a batch at a time.
  // Otherwise every frame would repaint the whole sheet, which a phone can't keep up with.
  function twin(R,n){const shell=p=>{if(p===R.sheet)return R.wet;let g=R.shells.get(p);if(!g){g=p.cloneNode();shell(p.parentNode).append(g);R.shells.set(p,g)}return g},c=n.cloneNode(true);c.style.visibility="";shell(n.parentNode).append(c);return c}
  function start(R,n,b){let m=null,c=null;n.style.visibility="hidden";return {n,b,at:p=>m?.at?.(p),step(now){const p=clamp((now-b.t0)/b.ms);if(p<=0)return true;if(!m){c=twin(R,n);m=MARK[b.how](R,c,b.a||{})}if(p>=1){m.end();R.dry.push([n,c]);return false}m.set(glide(p));return true}}}
  function settle(R,now){for(const [n,c] of R.dry){n.style.visibility="";c.remove()}R.dry=[];R.dried=now;if(!R.live.length){R.wet.replaceChildren();R.shells.clear()}}
  function schedule(R,fresh,now){const first=!R.born.size,notes=[],mid=R.mid,add=(n,how,at,ms,a,pen)=>R.born.set(n._k,{how,t0:now+at,ms,a,pen});let far=1;const ring=[];
    for(const n of fresh){const tag=n.localName,draw=n.closest("[clip-path*=cpDraw]"),g=n.closest("[data-l]")?.dataset.l,x=+(n.getAttribute("x")||n.getAttribute("x1")||0);
      if(R.stamped&&first===false&&(/^PRELIMINARY/.test(n.textContent)||n.closest("g[pointer-events]")?.textContent.trim().startsWith("PRELIMINARY"))){add(n,n.closest("[transform*=rotate]")?"fade":"press",n.closest("[transform*=rotate]")?120:tag==="text"&&!draw?420:0,n.closest("[transform*=rotate]")?700:240);continue}
      if(draw){
        if(n.closest(".leroy")){const tract=!g;add(n,"write",tract?(first?2350:0):g==="adj"&&!R.adjSet?1150+Math.min(700,Math.hypot(...near(n,mid))*1.6):200,tract?900:750,null,tract);continue}
        if(g==="adj"){const b=n.getBBox(),d=Math.hypot(b.x+b.width/2-mid[0],b.y+b.height/2-mid[1]);far=Math.max(far,Math.min(d,700));ring.push([n,d]);continue}
        if(g==="contours"){const N=R.topo.length,i=+n.dataset.level;add(n,"trace",N>1?i/(N-1)*1500:0,900,null,i===N-1||i===0);continue}
        if(g==="flood"||g==="wet"){add(n,"rule",0,1150,{deg:/hWay/.test(n.getAttribute("fill"))?-45:45,line:[DX+DW*.2,DY+DH*.2,DX+DW*.8,DY+DH*.8]},true);continue}
        if(g==="road"||g==="power"||g==="water"){const h=heading(n.getAttribute("d")||"M0 0L1 1");add(n,"rule",0,950,h,true);continue}
        if(n.matches(".tract")){add(n,"trace",850,1500,null,true);continue}
        if(tag==="path"&&n.getAttribute("stroke")&&n.getAttribute("stroke")!=="none"){add(n,"rule",first?1900:0,900,{deg:0});continue}
        add(n,"fade",first?1500:0,600);continue}
      // border, title strip and north arrow
      if(n.getAttribute("rx")==="16"){add(n,"trace",0,1300,null,true);continue}
      if(tag==="text"){notes.push([n,x]);continue}
      if(tag==="line"){add(n,"trace",first?350+(+n.getAttribute("y1"))*.9:0,420);continue}
      add(n,"fade",first?700:0,600)}
    for(const [n,d] of ring)add(n,"trace",Math.min(1,d/far)*850,750,null,d===Math.min(...ring.map(r=>r[1])));if(ring.length)R.adjSet=true;
    // three hands letter the notes, the title strip and the legend at once, top to bottom
    const lane=[0,0,0];notes.sort((a,b)=>(+a[0].getAttribute("y")||0)-(+b[0].getAttribute("y")||0));const per=first?Math.min(46,2300/Math.max(1,notes.length)*2):Math.min(90,700/Math.max(1,notes.length));
    for(const [n,x] of notes){const i=x>=1092||n.closest("g[transform]")?2:x>=NX+135?1:0;add(n,"letter",(first?600:80)+lane[i],first?300:360);lane[i]+=per}}
  const near=(n,mid)=>{const m=/translate\((-?[\d.]+) (-?[\d.]+)/.exec(n.closest(".leroy").getAttribute("transform"));return [m[1]-mid[0],m[2]-mid[1]]};

  /* ---- the photo from the map, laid on the paper, then bleached to the sheet's own ghost image ---- */
  // Both versions are plain pictures under the ink, so the zoom and the bleaching never repaint a line of it.
  function lay(R,pic,box,sheet){const late=sheet&&R.photoAt,sit=n=>Object.assign(n.style,{left:(box[0]-DX)/DW*100+"%",top:(box[1]-DY)/DH*100+"%",width:box[2]/DW*100+"%",height:box[3]/DH*100+"%"}),o=LAYER_ON.aerial?.62:LAYER_ON.ghost?.3:0,old=[...R.ghost.children,...R.color.children];
    sit(pic);if(R.o!==0)R.color.append(pic);R.photoAt||(R.photoAt=performance.now());if(late&&R.o>0)pic.animate?.([{opacity:0},{opacity:1}],{duration:500});
    setTimeout(()=>{if(R.over||!sheet&&R.img)return;const w=pic.naturalWidth||pic.width,h=pic.naturalHeight||pic.height,k=Math.min(1,1400/Math.max(w,h)),c=document.createElement("canvas"),x=c.getContext("2d");c.width=w*k;c.height=h*k;x.drawImage(pic,0,0,c.width,c.height);
      // the same washed-out look the finished sheet gives its photo, without a live filter
      if(!LAYER_ON.aerial){x.globalAlpha=.85;x.globalCompositeOperation="saturation";x.fillStyle="#808080";x.fillRect(0,0,c.width,c.height);x.globalAlpha=1;x.globalCompositeOperation="destination-in";x.drawImage(pic,0,0,c.width,c.height)}
      c.toBlob(b=>{if(!b||R.over)return;const url=URL.createObjectURL(b),g=new Image();g.onload=()=>{URL.revokeObjectURL(url);if(R.over||!sheet&&R.img)return;sit(g);g.style.opacity=o;R.ghost.append(g);if(late)g.animate?.([{opacity:0},{opacity:o}],{duration:500});setTimeout(()=>old.forEach(n=>n.remove()),500)};g.src=url},sheet?"image/jpeg":"image/png",.9)},late?0:500)}
  function aerial(R){const a=R.s._reviewImages?.get("aerial");if(R.img||a?.state!=="ok"||R.asking)return;R.asking=true;const im=new Image();im.onload=()=>{if(R.over)return;R.img=im;lay(R,im,[DX,DY,DW,DH],true)};im.src=a.blob}
  function standIn(R){let b=null;try{b=window.LotMap?.backdrop?.()}catch(_){}if(!b)return;const s=R.s,T=sheetXform(s),p=s.P.f([b.west,b.north]),q=s.P.f([b.east,b.south]);lay(R,b.image,[T.X(p[0]),T.Y(p[1]),T.X(q[0])-T.X(p[0]),T.Y(q[1])-T.Y(p[1])])}

  /* ---- the pen: a hairline carriage over the sheet, as on a plotter ---- */
  function pen(R,now){let to=null;for(const m of R.live)if(m.b.pen&&m.at&&now>=m.b.t0&&(!to||m.b.t0>=to.b.t0))to=m;
    let q=to&&to.at(glide(clamp((now-to.b.t0)/to.b.ms)));
    if(!q&&R.idle&&R.corners.length){const t=Math.max(0,now-R.idle)/900,i=Math.floor(t),a=R.corners[i%R.corners.length],b=R.corners[(i+1)%R.corners.length],f=ease(clamp((t-i)*1.6));q=[a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f]}
    const P=R.at;if(q){const k=to?.5:.3;P[0]+=(q[0]-P[0])*k;P[1]+=(q[1]-P[1])*k}R.lift+=(((q&&!R.up)?1:0)-R.lift)*.14;
    const {x,y,k,ox,oy}=R.at2px,px=ox+(P[0]-x)*k,py=oy+(P[1]-y)*k,[h,v,o]=R.pen.children;R.pen.style.opacity=R.lift.toFixed(3);h.style.transform=`translateY(${py.toFixed(1)}px)`;v.style.transform=`translateX(${px.toFixed(1)}px)`;o.style.transform=`translate(${(px-5*k).toFixed(1)}px,${(py-5*k).toFixed(1)}px)`}
  function step(R,now){R.live=R.live.filter(m=>m.step(now));if(R.dry.length&&(!R.live.length||R.dry.length>=24||now-R.dried>400))settle(R,now)}
  function loop(R){(function tick(now){if(R.over)return;step(R,now);pen(R,now);
    const t=now-R.t0,z=1+.3*(1-ease(clamp(t/2300)));if(R.z!==z){R.z=z;R.photo.style.transform=z>1?`scale(${z.toFixed(4)})`:""}
    const o=R.photoAt?1-glide(clamp((now-Math.max(R.photoAt+350,R.t0+1500))/1800)):1;if(R.o!==o){R.o=o;R.color.style.opacity=o.toFixed(3);if(!o)R.color.replaceChildren()}
    requestAnimationFrame(tick)})(performance.now())}

  /* ---- the ground: the sheet's own ink, laid over the real elevation grid ---- */
  async function skin(R){const W=Math.max(1024,Math.min(2048,Math.round((R.cw||DW)*Math.min(2,devicePixelRatio||1)*1.2))),H=Math.round(W*DH/DW),c=document.createElement("canvas");c.width=W;c.height=H;const x=c.getContext("2d");x.fillStyle="#fff";x.fillRect(0,0,W,H);
    if(R.img&&(LAYER_ON.ghost||LAYER_ON.aerial)){x.globalAlpha=LAYER_ON.aerial?.62:.3;x.drawImage(R.img,0,0,W,H);if(!LAYER_ON.aerial){x.globalAlpha=.85;x.globalCompositeOperation="saturation";x.fillStyle="#808080";x.fillRect(0,0,W,H)}x.globalAlpha=1;x.globalCompositeOperation="source-over"}
    const g=(settle(R,0),R.sheet.querySelector("[clip-path*=cpDraw]").cloneNode(true)),svg=make("svg",{viewBox:`${DX} ${DY} ${DW} ${DH}`,width:W,height:H});for(const n of g.querySelectorAll(".leroy,text,image"))n.remove();for(const n of g.querySelectorAll("[style*=visibility]"))n.style.visibility="";svg.append(R.sheet.querySelector("defs").cloneNode(true),g);
    const im=new Image();await new Promise((r,j)=>{im.onload=r;im.onerror=j;im.src="data:image/svg+xml;charset=utf-8,"+encodeURIComponent(new XMLSerializer().serializeToString(svg))});x.drawImage(im,0,0,W,H);
    // while the ground is up, the lots are picked out in red so they read among the contours
    const m=document.createElement("canvas");m.width=W;m.height=H;const y=m.getContext("2d"),k=W/DW;y.fillStyle="#000";y.fillRect(0,0,W,H);y.scale(k,k);y.translate(-DX,-DY);const P=new Path2D(pathOf(R.s.rings,sheetXform(R.s)));y.fillStyle="#2a2a2a";y.fill(P,"evenodd");y.strokeStyle="#fff";y.lineWidth=4.2;y.lineJoin="round";y.stroke(P);return {ink:c,lots:m}}
  // Every site gets the same small stretch, the one the Terrain model uses, so flat ground looks flat beside hilly ground.
  // Only ground too tall for the sheet gets less.
  const STRETCH=3,stretch=(span,fh)=>Math.min(STRETCH,Math.max(1,.2*fh/span));
  const scaleNote=t=>t<1.05?"HEIGHT SHOWN TRUE TO SCALE":`HEIGHT SHOWN ${+t.toFixed(1)} TIMES ACTUAL`;
  function surface(s,cv,{ink,lots}){const g=s.layers.terrain.grid,gl=cv.getContext("webgl2",{antialias:true,alpha:true,premultipliedAlpha:true});if(!gl)return null;
    const fh=s.frame[3]-s.frame[1],fw=s.frame[2]-s.frame[0],r=cv.getBoundingClientRect(),d=Math.min(2,devicePixelRatio||1);cv.width=Math.round(r.width*d);cv.height=Math.round(r.height*d);gl.viewport(0,0,cv.width,cv.height);
    const vals=[...g.z].filter(v=>!isNaN(v)).sort((a,b)=>a-b),lo=vals[Math.floor(vals.length*.01)],hi=vals[Math.floor(vals.length*.99)],span=Math.max(.5,hi-lo),times=stretch(span,fh),tall=times/fh,base=lo-Math.max(span*.5,.07*fh/times);
    const nx=g.nx,ny=g.ny,mid=(lo+hi)/2,z=(i,j)=>{const v=g.z[Math.max(0,Math.min(ny-1,j))*nx+Math.max(0,Math.min(nx-1,i))];return isNaN(v)?mid:Math.max(lo-span*.4,Math.min(hi+span*.4,v))};
    // the top, then four cut faces down to a level base, as on a block diagram
    const rim=[];for(let i=0;i<nx;i++)rim.push([i,0]);for(let j=1;j<ny;j++)rim.push([nx-1,j]);for(let i=nx-2;i>=0;i--)rim.push([i,ny-1]);for(let j=ny-2;j>=0;j--)rim.push([0,j]);
    const V=nx*ny,data=new Float32Array((V+rim.length*2)*7),ids=new Uint32Array((nx-1)*(ny-1)*6+(rim.length-1)*6);let n=0;
    for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){data[n++]=i/(nx-1);data[n++]=j/(ny-1);data[n++]=z(i,j);data[n++]=(z(i+1,j)-z(i-1,j))/(2*g.dx);data[n++]=(z(i,j-1)-z(i,j+1))/(2*g.dy);data[n++]=0;data[n++]=0}
    rim.forEach(([i,j],k)=>{for(const low of [0,1]){data[n++]=i/(nx-1);data[n++]=j/(ny-1);data[n++]=low?base:z(i,j);data[n++]=i===0?-1:i===nx-1?1:0;data[n++]=j===0?1:j===ny-1?-1:0;data[n++]=1;data[n++]=k/nx}});
    n=0;for(let j=0;j<ny-1;j++)for(let i=0;i<nx-1;i++){const a=j*nx+i;ids[n++]=a;ids[n++]=a+1;ids[n++]=a+nx;ids[n++]=a+1;ids[n++]=a+nx+1;ids[n++]=a+nx}for(let k=0;k<rim.length-1;k++){const a=V+k*2;ids[n++]=a;ids[n++]=a+1;ids[n++]=a+2;ids[n++]=a+2;ids[n++]=a+1;ids[n++]=a+3}
    const sh=(t,src)=>{const o=gl.createShader(t);gl.shaderSource(o,"#version 300 es\nprecision highp float;"+src);gl.compileShader(o);if(!gl.getShaderParameter(o,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(o));return o},p=gl.createProgram();
    // tilt 0 lands every point exactly where the flat sheet has it, so the ground can lift out and lie back down without a jump
    gl.attachShader(p,sh(gl.VERTEX_SHADER,`in vec2 a;in float h;in vec2 g;in vec2 w;uniform float aspect,tilt,yaw,lift,tall,lo,hi,times,sun;out vec2 uv;out float light;out vec3 cut;out float e;
      void main(){uv=a;e=h;vec3 q=vec3((a.x-.5)*2.*aspect,(.5-a.y)*2.,(h-mix(lo,hi,.35))*2.*tall*lift);float cy=cos(yaw),sy=sin(yaw);q.xy=mat2(cy,sy,-sy,cy)*q.xy;
      float c=cos(tilt),s=sin(tilt);vec3 v=vec3(q.x,q.y*c+q.z*s,q.y*s-q.z*c);float W=1.+v.z*.26*s;float k=mix(1.,.69,s);
      vec3 L=normalize(vec3(cos(sun),sin(sun),.55)),N=normalize(vec3(-g*times*lift,1.));float f=(dot(N,L)-L.z)*1.5;
      light=w.x>.5?.80+.13*dot(g,vec2(cos(sun),sin(sun))):1.+clamp(f,-.62,.05)*lift;cut=vec3(w.x,w.y,(h-lo)*tall*2.);
      gl_Position=vec4(v.x/aspect*k,(v.y+.03*s)*k,v.z*.4*W,W);}`));
    gl.attachShader(p,sh(gl.FRAGMENT_SHADER,`in vec2 uv;in float light;in vec3 cut;in float e;uniform float lift,iv;uniform sampler2D skin,lots;out vec4 o;
      float line(float q,float a,float b){return 1.-smoothstep(a,b,abs(fract(q-.5)-.5)/max(fwidth(q),1e-5));}
      void main(){vec3 c=texture(skin,uv).rgb;float pale=smoothstep(.55,.85,min(c.r,min(c.g,c.b)));c=mix(c,vec3(1.),lift*.55*pale);c=mix(c,vec3(.17,.13,.10),lift*max(line(e/iv,.3,1.1)*.34,line(e/(iv*5.),.5,1.4)*.62));c=mix(c,vec3(.627,.11,.133),lift*texture(lots,uv).r);if(cut.x>.5){c=vec3(.97,.955,.93);float q=(cut.y*2.+cut.z)*34.,l=1.-smoothstep(.0,1.1,abs(fract(q)-.5)/max(fwidth(q),1e-4));c=mix(c,vec3(.45,.40,.35),l*.55);}
      c*=mix(vec3(.30,.25,.21),vec3(1.),clamp(light,0.,1.));o=vec4(c,1.);}`));
    gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));gl.useProgram(p);gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,ids,gl.STATIC_DRAW);
    [["a",2,0],["h",1,8],["g",2,12],["w",2,20]].forEach(([name,size,at])=>{const l=gl.getAttribLocation(p,name);if(l<0)return;gl.enableVertexAttribArray(l);gl.vertexAttribPointer(l,size,gl.FLOAT,false,28,at)});
    const an=gl.getExtension("EXT_texture_filter_anisotropic");[ink,lots].forEach((pic,i)=>{gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,pic);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
      if(an)gl.texParameterf(gl.TEXTURE_2D,an.TEXTURE_MAX_ANISOTROPY_EXT,8);gl.uniform1i(gl.getUniformLocation(p,i?"lots":"skin"),i)});
    gl.enable(gl.DEPTH_TEST);const U=(name,v)=>gl.uniform1f(gl.getUniformLocation(p,name),v),A=fw/fh;U("aspect",A);U("tall",tall);U("times",times);U("lo",lo);U("hi",hi);U("iv",s._contourDraw?.iv||5);
    // where a point of the ground is on the sheet at this moment, for the elevation flags
    const place=(X,Y,h,o)=>{const ax=(X-s.frame[0])/fw,ay=(s.frame[3]-Y)/fh;let x=(ax-.5)*2*A,y=(.5-ay)*2;const zz=(h-(lo+(hi-lo)*.35))*2*tall*o.lift,cy=Math.cos(o.yaw),sy=Math.sin(o.yaw);[x,y]=[cy*x-sy*y,sy*x+cy*y];const c=Math.cos(o.tilt),q=Math.sin(o.tilt),vy=y*c+zz*q,vz=y*q-zz*c,W=1+vz*.26*q,k=1-.31*q;return [DX+DW*(.5+x/A*k/W/2),DY+DH*(.5-(vy+.03*q)*k/W/2)]};
    return {times,place,draw(o){for(const n in o)U(n,o[n]);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.drawElements(gl.TRIANGLES,ids.length,gl.UNSIGNED_INT,0)},free(){gl.getExtension("WEBGL_lose_context")?.loseContext()}}}
  // the highest and lowest ground on the lots
  function ends(s){const g=s.layers.terrain.grid;let hi=null,lo=null;for(let j=0;j<g.ny;j++)for(let i=0;i<g.nx;i++){const z=g.z[j*g.nx+i];if(isNaN(z)||(hi&&z<=hi[2]&&z>=lo[2]))continue;const x=g.x0+(i+.5)*g.dx,y=g.ytop-(j+.5)*g.dy;if(!inRings(x,y,s.rings))continue;if(!hi||z>hi[2])hi=[x,y,z];if(!lo||z<lo[2])lo=[x,y,z]}return hi?[["HIGH",hi],["LOW",lo]]:[]}
  async function ground(R){const s=R.s,cv=R.box.querySelector(".dr-gl");R.idle=0;let G=null;
    post(R,"terrain");await wait(R,1300);if(R.over)return;
    try{const ink=await skin(R);await wait(R,Math.max(0,R.t1+2300-performance.now()));if(R.over)return;G=surface(s,cv,ink)}catch(_){G=null}R.gl=G;if(!G){await wait(R,1000);return}
    const flat=R.sheet.querySelector("[clip-path*=cpDraw]"),words=flat.querySelectorAll(".leroy"),flags=ends(s).map(([w,p])=>{const g=make("g",{opacity:0},R.over3);make("path",{stroke:"#a01c22","stroke-width":1,fill:"none"},g);g.insertAdjacentHTML("beforeend",leroyBlock(0,0,[[w+" "+fmt(p[2],0)+" FT",11]],{haloW:4}).svg);return {g,p}});
    R.over3.insertAdjacentHTML("beforeend",`<g class="dr-note" opacity="0">${leroyBlock(DX+DW/2,DY+DH-34,[[scaleNote(G.times),15]]).svg}</g>`);
    const note=R.over3.querySelector(".dr-note"),set=t=>{const up=part(t,0,.24)-part(t,.8,1),o={tilt:up*1.0,yaw:-.42*part(t,.02,.5)*(1-part(t,.74,1))+.34*part(t,.3,.86)*(1-part(t,.8,1)),lift:part(t,.08,.34)-part(t,.8,.98),sun:2.75-1.5*glide(clamp((t-.2)/.62))};G.draw(o);
      const see=clamp((t-.36)*9)*clamp((.78-t)*12);note.setAttribute("opacity",clamp((t-.1)*9)*clamp((.92-t)*12));for(const {g,p} of flags){const q=G.place(...p,o);g.setAttribute("opacity",see);g.children[0].setAttribute("d",`M${q[0].toFixed(1)} ${q[1].toFixed(1)}v-46`);g.children[1].setAttribute("transform",`translate(${q[0].toFixed(1)} ${(q[1]-55).toFixed(1)})`)}};
    await frames(R,260,t=>{for(const w of words)w.style.opacity=1-t});if(R.over)return;set(0);cv.style.opacity=1;flat.style.visibility=R.photo.style.visibility=R.wet.style.visibility="hidden";
    await frames(R,6000,set);if(R.over)return;flat.style.visibility=R.photo.style.visibility=R.wet.style.visibility="";cv.style.opacity=0;R.over3.replaceChildren();await frames(R,260,t=>{for(const w of words)w.style.opacity=t<1?t:""})}

  /* ---- the show ---- */
  function build(s){const box=document.createElement("div");box.className="dr";box.id="lotDraft";box.innerHTML=`<div class="dr-win" aria-hidden="true"><div class="dr-photo"><div class="dr-ghost"></div><div class="dr-color"></div></div></div><svg class="dr-svg dr-ink" xmlns="${NS}" aria-hidden="true"><defs class="dr-defs"></defs><g class="dr-sheet"></g></svg><svg class="dr-svg dr-wet" aria-hidden="true"><g></g></svg><canvas class="dr-gl" aria-hidden="true"></canvas><svg class="dr-svg" aria-hidden="true"><g class="dr-over"></g></svg><div class="dr-pen" aria-hidden="true"><i></i><i></i><i></i></div>`;return box}
  // the live sheet can change size or crop at any time; the drawing follows it exactly
  function fit(R){const b=el("sheet"),vb=b.getAttribute("viewBox"),sig=[vb,b.clientWidth,b.clientHeight,b.offsetLeft,b.offsetTop].join();if(sig===R.sig)return;R.sig=sig;const w=el("sheetWrap").getBoundingClientRect(),r=b.getBoundingClientRect(),[x,y,vw,vh]=vb.split(" ").map(Number),wrap=el("sheetWrap");
    Object.assign(R.box.style,{left:r.left-w.left-wrap.clientLeft+wrap.scrollLeft+"px",top:r.top-w.top-wrap.clientTop+wrap.scrollTop+"px",width:r.width+"px",height:r.height+"px"});for(const n of R.box.querySelectorAll(".dr-svg"))n.setAttribute("viewBox",vb);
    const k=Math.min(r.width/vw,r.height/vh),ox=(r.width-vw*k)/2,oy=(r.height-vh*k)/2;R.cw=DW*k;R.at2px={x,y,k,ox,oy};Object.assign(R.pen.children[2].style,{width:10*k+"px",height:10*k+"px"});for(const n of R.box.querySelectorAll(".dr-win,.dr-gl"))Object.assign(n.style,{left:ox+(DX-x)*k+"px",top:oy+(DY-y)*k+"px",width:DW*k+"px",height:DH*k+"px"})}
  // The live sheet is covered while the drawing runs, so it isn't redrawn for each record; it catches up at the end, or as
  // soon as the visitor scrolls to the report. The one exception is its contours, which the PDF button waits for.
  function holds(s,whole=false){if(!run||run.s!==s||scrollY>120)return false;const t=s.layers.terrain;if(!whole&&t?.status==="ok"&&LAYER_ON.contours&&s._contourDraw?.grid!==t.grid)return false;return run.held=true}
  function release(R){R.held=false;if(current!==R.s)return;queueReviewDraw(R.s);window.LotReport?.sync(R.s)}
  function finish(R){if(R.over)return;R.over=true;R.wake?.();clearInterval(R.tick);removeEventListener("keydown",R.key);R.gl?.free();el("sheetStage").classList.remove("drafting");R.box.remove();R.bar.remove();if(run===R)run=null;if(R.held&&current===R.s){R.held=false;drawSheet(R.s);release(R)}}
  function say(R,name,text){const n=R.bar.firstElementChild,h=`<b>${esc(name)}</b> ${esc(text)}`;if(R.said!==h){R.said=h;n.innerHTML=h}}
  function post(R,k){R.played.add(k);R.t1=performance.now();plate(R);say(R,NAMES[k][0],says(R.s,k))}
  async function play(s,R){const n=s.parcels?.length||1;plate(R);loop(R);say(R,n>1?n+" lots":"One lot",acTxt(s.acres)+" acres, more or less");await wait(R,2100);let sawGround=0;
    const enter=k=>{R.idle=0;post(R,k);return wait(R,ok(s,k)&&["road","power","water","wet","flood"].includes(k)&&R.live.some(m=>m.at)?760:380)};
    while(!R.over){
      if(!R.adj&&settled(s,"adj")){R.adj=true;R.idle=0;plate(R);await wait(R,900);continue}
      const k=ORDER.find(k=>!R.played.has(k)&&settled(s,k)),left=ORDER.filter(k=>!R.played.has(k)),t=settled(s,"terrain");if(t&&!sawGround)sawGround=performance.now();
      if(k){await enter(k);continue}
      // the ground closes the show, but it doesn't wait long for a slow neighbor
      if(t&&(!left.length||performance.now()-sawGround>4000)){if(ok(s,"terrain")&&s.layers.terrain.grid)await ground(R);else{post(R,"terrain");await wait(R,900)}break}
      if(performance.now()-R.t0>GIVE_UP)break;
      const slow=left.find(k=>!settled(s,k))||"terrain",sec=Math.round((performance.now()-R.t0)/1000);R.idle||(R.idle=performance.now());
      say(R,NAMES[slow][0],`${s._retrying?"asking again,":"reading from"} ${NAMES[slow][1]}${sec>3?", "+sec+" s":""}`);await wait(R,150)}
    // a slow record that answered while the ground was up is still drawn and named
    for(const k of ORDER)if(!R.over&&!R.played.has(k)&&settled(s,k))await enter(k);
    if(R.over)return;
    // the last ink: the preliminary stamp, on the sheet for good
    const read=ALL.filter(k=>settled(s,k)&&s.layers[k].status!=="fail").length,sec=Math.max(1,Math.round((performance.now()-R.t0)/1000)),late=ALL.some(k=>s.layers[k]?.status==="wait");
    R.idle=0;R.up=true;R.stamped=true;plate(R,true);say(R,"Your sheet",late?"The rest is added as it arrives":`${read} public records, ${sec} seconds`);await wait(R,1500);finish(R)}

  function sync(s){
    if(run&&(run.s!==s||current!==s||!document.body.classList.contains("lot-report")||VIEW!=="sheet"))finish(run);
    if(run)return aerial(run);
    if(!s?.mapSelected||s._drafted||current!==s||VIEW!=="sheet"||!document.body.classList.contains("lot-report"))return;
    // a screen that is already read, or a visitor who asked for less motion, goes straight to the sheet
    s._drafted=true;const lots=earlyKey(s.parcels);if(still()||s._done||document.hidden||drawn.has(lots))return;drawn.add(lots); // the same lots a second time go straight to the sheet
    const wrap=el("sheetWrap"),box=build(s),q=c=>box.querySelector(c),T=sheetXform(s),c=interiorPoint(s.rings),view=Object.create(s),bar=document.createElement("div"),
      R=run={s,view,box,bar,t0:performance.now(),t1:0,played:new Set(),born:new Map(),pos:new Map(),live:[],defs:q(".dr-defs"),svg:q(".dr-svg"),sheet:q(".dr-sheet"),wet:q(".dr-wet>g"),shells:new Map(),dry:[],dried:0,photo:q(".dr-photo"),ghost:q(".dr-ghost"),color:q(".dr-color"),pen:q(".dr-pen"),over3:q(".dr-over"),mid:[T.X(c[0]),T.Y(c[1])],at:[DX,DY],lift:0,idle:0,
        corners:s.rings[0].filter((p,i,a)=>{const b=a[(i+a.length-1)%a.length],n=a[(i+1)%a.length],t=Math.atan2(n[1]-p[1],n[0]-p[0])-Math.atan2(p[1]-b[1],p[0]-b[0]);return Math.abs(Math.atan2(Math.sin(t),Math.cos(t)))>.3}).map(p=>[T.X(p[0]),T.Y(p[1])])};
    bar.className="dr-bar";bar.innerHTML='<p role="status"></p><button type="button">Skip</button>';R.key=e=>{if(e.key==="Escape")finish(R)};addEventListener("keydown",R.key);
    wrap.append(box);el("lotStatusDock").before(bar);el("sheetStage").classList.add("drafting");fit(R);for(const n of [box,bar.lastElementChild])n.addEventListener("click",e=>{e.stopPropagation();finish(R)});
    R.tick=setInterval(()=>{if(current!==s||wrap.hidden||!document.body.classList.contains("lot-report"))return finish(R);fit(R);aerial(R);if(R.held&&scrollY>120)release(R)},100);aerial(R);setTimeout(()=>{if(!R.over&&!R.img)standIn(R)});play(s,R).catch(e=>{console.warn("Drawing stopped:",e);finish(R)})}
  addEventListener("beforeprint",()=>{if(run)finish(run)});
  document.addEventListener("click",e=>{if(run&&e.target.closest("#paperTopic button,.zoombar button,#btnStageFull,#appFull,#paperWhole,#btnSketch,[data-ask]"))finish(run)},true);
  return {sync,holds,skip(){if(run)finish(run)}};
})();

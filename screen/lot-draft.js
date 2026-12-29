/* The wait for the sheet. While the public sources answer, the site draws itself over the empty sheet: the lots first,
   then each record the moment it is really read, with what it says. The ground is last. It lifts out of the aerial,
   lies back down, and the finished sheet is printed over it. Nothing here asks for data or holds the sheet back:
   the sheet underneath is live the whole time, and Skip, a tap or Escape shows it at once. */
"use strict";
window.LotDraft=(()=>{
  const el=id=>document.getElementById(id),still=()=>matchMedia("(prefers-reduced-motion: reduce)").matches,GIVE_UP=25000;
  const ORDER=["juris","road","power","water","wet","flood","soils"],ALL=[...ORDER,"terrain"];
  const NAMES={juris:["City limits","TxGIO","#c9b6ff"],road:["Roads","TxDOT","#ffc65c"],power:["Power lines","HIFLD","#ff9d5c"],water:["Streams","USGS","#7fd0ff"],wet:["Wetlands","USFWS","#74dcae"],flood:["Flood","FEMA","#7dbcff"],soils:["Soils","USDA","#d9b07c"],terrain:["Ground","USGS","#f0a860"]};
  let run=null;
  const frameT=s=>{const [x0,,,y1]=s.frame;return {X:x=>x-x0,Y:y=>y1-y}};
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

  /* ---- the same shapes feed the drawing and the surface of the ground: [path, line color, width, fill] ---- */
  function shapes(s,k){const L=s.layers,T=frameT(s),c=NAMES[k]?.[2],o=[];if(k!=="lots"&&!ok(s,k))return o;
    if(k==="adj")o.push([L.adj.items.map(n=>pathOf(n.rings,T)).join(""),"rgba(255,240,214,.42)",1]);
    if(k==="road")o.push([L.road.roads.map(r=>pathOf([r.path],T,false)).join(""),c,2.4]);
    if(k==="power")for(const l of L.power.lines)o.push([pathOf(l.paths,T,false),c,2.6]);
    if(k==="water")for(const i of L.water.items){if(i.rings)o.push([pathOf(i.rings,T),c,1.6,"rgba(74,170,226,.42)"]);if(i.paths)o.push([pathOf(i.paths,T,false),c,3])}
    if(k==="wet")for(const p of L.wet.polys)o.push([pathOf(p.rings,T),"#a6f2cf",1.6,"rgba(58,190,134,.46)"]);
    if(k==="flood")for(const p of L.flood.polys)if(p.sfha)o.push([pathOf(p.rings,T),"#a9d5ff",1.8,p.floodway?"rgba(31,92,184,.66)":"rgba(66,148,240,.44)"]);
    if(k==="lots"){o.push([pathOf(s.rings,T),"#fff4dc",3.4,"rgba(214,52,46,.20)"]);if(s.parcels?.length>1)o.push([s.parcels.map(p=>pathOf(p.ringsLL.map(r=>r.map(s.P.f)),T)).join(""),"rgba(255,224,192,.6)",1])}
    return o.filter(x=>x[0])}
  const svgShapes=(s,k)=>shapes(s,k).map(([d,c,w,f])=>(f?`<path class="dr-fill" d="${d}" fill="${f}" fill-rule="evenodd"/>`:"")+`<path class="dr-ink" pathLength="1" d="${d}" stroke="${c}" stroke-width="${w}" style="--w:${w}px"/>`).join("");

  /* ---- the ground: the drawing so far, laid over the real elevation grid ---- */
  function surface(s,R){const g=s.layers.terrain.grid,cv=R.box.querySelector("canvas"),gl=cv.getContext("webgl2",{antialias:true,alpha:true,premultipliedAlpha:true});if(!gl)return null;
    const [x0,y0,x1,y1]=s.frame,fw=x1-x0,fh=y1-y0,r=R.map.getBoundingClientRect(),d=Math.min(2,devicePixelRatio||1);cv.width=Math.round(r.width*d);cv.height=Math.round(r.height*d);gl.viewport(0,0,cv.width,cv.height);
    // the drawing so far, as the skin of the ground
    const W=1400,H=Math.round(W*fh/fw),skin=document.createElement("canvas");skin.width=W;skin.height=H;const c=skin.getContext("2d"),k=W/fw,px=fw/r.width*(R.cover||1);c.fillStyle="#2a2620";c.fillRect(0,0,W,H);
    if(R.img||R.early)c.drawImage(R.img||R.early,...R.at.map(v=>v*k));c.fillStyle="rgba(18,12,7,.42)";c.fillRect(0,0,W,H);c.scale(k,k);c.lineJoin="round";
    for(const n of ["adj",...ORDER,"lots"])if(n==="adj"||n==="lots"||R.played.has(n))for(const [p,col,w,f] of shapes(s,n)){const P=new Path2D(p);if(f){c.fillStyle=f;c.fill(P,"evenodd")}c.strokeStyle=col;c.lineWidth=w*px;c.stroke(P)}
    const vals=[...g.z].filter(v=>!isNaN(v)).sort((a,b)=>a-b),lo=vals[Math.floor(vals.length*.01)],hi=vals[Math.floor(vals.length*.99)],span=Math.max(.5,hi-lo),times=Math.min(25,Math.max(1,.17*fh/span)),tall=times/fh,iv=[1,2,5,10,20,50,100].find(v=>frameRelief(g)/v<=16)||100;
    const nx=g.nx,ny=g.ny,mid=(lo+hi)/2,z=(i,j)=>{const v=g.z[Math.max(0,Math.min(ny-1,j))*nx+Math.max(0,Math.min(nx-1,i))];return isNaN(v)?mid:Math.max(lo-span*.15,Math.min(hi+span*.15,v))},data=new Float32Array(nx*ny*5),ids=new Uint32Array((nx-1)*(ny-1)*6);let n=0;
    for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){data[n++]=i/(nx-1);data[n++]=j/(ny-1);data[n++]=z(i,j);data[n++]=(z(i+1,j)-z(i-1,j))/(2*g.dx);data[n++]=(z(i,j-1)-z(i,j+1))/(2*g.dy)}
    n=0;for(let j=0;j<ny-1;j++)for(let i=0;i<nx-1;i++){const a=j*nx+i;ids[n++]=a;ids[n++]=a+1;ids[n++]=a+nx;ids[n++]=a+1;ids[n++]=a+nx+1;ids[n++]=a+nx}
    const sh=(t,src)=>{const o=gl.createShader(t);gl.shaderSource(o,"#version 300 es\nprecision highp float;"+src);gl.compileShader(o);if(!gl.getShaderParameter(o,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(o));return o},p=gl.createProgram();
    // tilt 0 lands every point exactly where the flat drawing has it, so the ground can lift out and lie back down without a jump
    gl.attachShader(p,sh(gl.VERTEX_SHADER,`in vec2 a;in float h;in vec2 g;uniform float aspect,tilt,yaw,lift,tall,lo,hi,times;uniform vec2 cover;out vec2 uv;out float e;out float light;
      void main(){uv=a;e=h;vec3 q=vec3((a.x-.5)*2.*aspect,(.5-a.y)*2.,(h-mix(lo,hi,.35))*2.*tall*lift);float cy=cos(yaw),sy=sin(yaw);q.xy=mat2(cy,sy,-sy,cy)*q.xy;
      float c=cos(tilt),s=sin(tilt);vec3 v=vec3(q.x,q.y*c+q.z*s,q.y*s-q.z*c);float w=1.+v.z*.30*s;float k=mix(1.,.76,s);
      vec3 N=normalize(vec3(-g*times*lift,1.));light=mix(1.,.45+.85*max(0.,dot(N,normalize(vec3(-.6,.55,.62)))),lift);
      gl_Position=vec4(v.x/aspect*k*cover.x,(v.y+.04*s)*k*cover.y,v.z*.4*w,w);}`));
    gl.attachShader(p,sh(gl.FRAGMENT_SHADER,`in vec2 uv;in float e;in float light;uniform sampler2D skin;uniform float lo,hi,iv,sweep,tint,lines;out vec4 o;
      vec3 ramp(float t){vec3 a=vec3(.16,.33,.36),b=vec3(.36,.52,.38),c=vec3(.78,.67,.42),d=vec3(.84,.48,.26),f=vec3(.98,.90,.78);return t<.3?mix(a,b,t/.3):t<.55?mix(b,c,(t-.3)/.25):t<.8?mix(c,d,(t-.55)/.25):mix(d,f,(t-.8)/.2);}
      void main(){float t=clamp((e-lo)/(hi-lo),0.,1.),seen=smoothstep(sweep+.02,sweep-.02,t);vec3 c=texture(skin,uv).rgb;c=mix(c,ramp(t)*.92,tint*seen*.62*(1.-smoothstep(.5,.75,dot(c,vec3(.3,.5,.2)))));
      float q=e/iv,dq=max(fwidth(q),1e-5),l=1.-smoothstep(.3,1.2,abs(fract(q-.5)-.5)/dq);float m=1.-smoothstep(.5,1.6,abs(fract(q/5.-.5)-.5)/max(fwidth(q/5.),1e-5));c=mix(c,vec3(1.,.93,.78),lines*seen*max(l*.34,m*.62));
      c*=light;c+=vec3(1.,.72,.36)*exp(-pow((t-sweep)*16.,2.))*step(.001,tint)*step(sweep,1.05)*.8;o=vec4(c,1.);}`));
    gl.linkProgram(p);gl.useProgram(p);gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,ids,gl.STATIC_DRAW);
    [["a",2,0],["h",1,8],["g",2,12]].forEach(([name,size,at])=>{const l=gl.getAttribLocation(p,name);gl.enableVertexAttribArray(l);gl.vertexAttribPointer(l,size,gl.FLOAT,false,20,at)});
    gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,skin);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.generateMipmap(gl.TEXTURE_2D);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.enable(gl.DEPTH_TEST);const U=(name,...v)=>gl["uniform"+v.length+"f"](gl.getUniformLocation(p,name),...v),A=fw/fh,B=r.width/r.height;
    U("aspect",A);U("tall",tall);U("times",times);U("lo",lo);U("hi",hi);U("iv",iv);U("cover",B<A?A/B:1,B<A?1:B/A);
    return {times,lo,hi,draw(o){for(const n in o)U(n,o[n]);gl.clearColor(.075,.055,.04,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.drawElements(gl.TRIANGLES,ids.length,gl.UNSIGNED_INT,0)},free(){gl.getExtension("WEBGL_lose_context")?.loseContext()}}}

  /* ---- the show ---- */
  function build(s){const [x0,y0,x1,y1]=s.frame,box=document.createElement("div");box.className="dr";box.id="lotDraft";
    box.innerHTML=`<div class="dr-map"><svg class="dr-svg" viewBox="0 0 ${x1-x0} ${y1-y0}" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><g class="dr-aerial"></g><rect class="dr-dim" width="${x1-x0}" height="${y1-y0}"/><g class="dr-layers"></g><g class="dr-lots"></g></svg><canvas aria-hidden="true"></canvas><i class="dr-scan" aria-hidden="true"></i></div>
      <div class="dr-side" aria-hidden="true"><p class="dr-ac"><b></b><span></span></p><ol>${ALL.map(k=>`<li data-k="${k}" style="--c:${NAMES[k][2]}"><span>${NAMES[k][0]}</span><b></b></li>`).join("")}</ol></div>
      <div class="dr-say"><p class="dr-now" role="status"></p><span class="dr-pips" aria-hidden="true">${ALL.map(k=>`<i data-k="${k}" style="--c:${NAMES[k][2]}"></i>`).join("")}</span></div><button type="button" class="dr-skip">Skip</button>`;
    return box}
  function finish(R){if(R.over)return;R.over=true;R.wake?.();clearInterval(R.tick);removeEventListener("keydown",R.key);R.gl?.free();el("sheetStage").classList.remove("drafting");R.box.remove();if(run===R)run=null}
  const wait=(R,ms)=>new Promise(r=>{if(R.over)return r();const t=setTimeout(r,ms);R.wake=()=>{clearTimeout(t);r()}});
  const frames=(R,ms,fn)=>new Promise(done=>{const t0=performance.now();(function step(now){if(R.over)return done();const t=Math.max(0,Math.min(1,(now-t0)/ms));fn(t);t<1?requestAnimationFrame(step):done()})(t0)});
  const ease=t=>t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2,part=(t,a,b)=>ease(Math.max(0,Math.min(1,(t-a)/(b-a))));
  function say(R,html,c){const n=R.box.querySelector(".dr-now");n.style.setProperty("--c",c||"#f3d7a4");if(n.innerHTML!==html)n.innerHTML=html}
  function post(R,k){R.played.add(k);const row=R.box.querySelector(`.dr-side [data-k=${k}]`);row.classList.add("in");row.querySelector("b").textContent=says(R.s,k);R.box.querySelector(`.dr-pips [data-k=${k}]`).classList.add("in");
    say(R,`<span>${NAMES[k][0]}</span> ${esc(says(R.s,k))}`,NAMES[k][2])}
  function aerial(R){const a=R.s._reviewImages?.get("aerial");if(R.img||a?.state!=="ok"||R.asking)return;R.asking=true;const im=new Image();im.onload=()=>{if(R.over)return;const [x0,y0,x1,y1]=R.s.frame;R.img=im;R.at=[0,0,x1-x0,y1-y0];show(R,a.blob)};im.src=a.blob}
  const show=(R,url)=>R.box.querySelector(".dr-aerial").insertAdjacentHTML("beforeend",`<image href="${esc(url)}" x="${R.at[0]}" y="${R.at[1]}" width="${R.at[2]}" height="${R.at[3]}" preserveAspectRatio="none"/>`);
  // the picking map's aerial stands in until the sheet's own one is here
  function standIn(R){const b=window.LotMap?.backdrop?.();if(!b)return;const im=new Image();im.onload=()=>{if(R.over||R.img)return;const s=R.s,[x0,,,y1]=s.frame,p=s.P.f([b.west,b.north]),q=s.P.f([b.east,b.south]);R.early=im;R.at=[p[0]-x0,y1-p[1],q[0]-p[0],p[1]-q[1]];show(R,b.url)};im.src=b.url}
  async function ground(R){const s=R.s;let G=null;try{G=surface(s,R)}catch(_){G=null}R.gl=G;R.box.classList.add("dr-ground");
    if(!G){post(R,"terrain");await wait(R,900);return}
    const set=t=>{const up=part(t,0,.26)-part(t,.78,1);G.draw({tilt:up*1.02,yaw:-.5*part(t,.02,.84)*(1-part(t,.76,1)),lift:part(t,.1,.42)-part(t,.78,1),sweep:-.1+1.25*part(t,.12,.52),tint:1-part(t,.8,1),lines:1-part(t,.86,1)})};
    set(0);R.box.classList.add("dr-lift");let told=false;const lots=s.layers.terrain,note=`<span>Ground</span> Drawn ${G.times<1.5?"true to height":fmt(G.times,0)+" times taller than it is"}`;say(R,note,NAMES.terrain[2]);
    await frames(R,4600,t=>{set(t);if(!told&&t>.5){told=true;post(R,"terrain")}})}
  async function play(s,R){const layers=R.box.querySelector(".dr-layers"),lotsG=R.box.querySelector(".dr-lots"),ac=R.box.querySelector(".dr-ac b"),n=s.parcels?.length||1;
    lotsG.innerHTML=svgShapes(s,"lots");R.box.querySelector(".dr-ac span").textContent=n>1?n+" lots, combined":"one appraisal lot";
    say(R,`<span>Your ${n>1?n+" lots":"lot"}</span> ${acTxt(s.acres)} acres ±`);
    await frames(R,1000,t=>{ac.textContent=(t<1?fmt(s.acres*ease(t),s.acres<100?2:0):acTxt(s.acres))+" acres"});
    let sawGround=0;
    while(!R.over){
      if(!R.adj&&settled(s,"adj")){R.adj=true;layers.insertAdjacentHTML("afterbegin",`<g>${svgShapes(s,"adj")}</g>`)}
      const k=ORDER.find(k=>!R.played.has(k)&&settled(s,k)),left=ORDER.filter(k=>!R.played.has(k)),t=settled(s,"terrain");if(t&&!sawGround)sawGround=performance.now();
      if(k){R.box.classList.remove("dr-waiting");post(R,k);const art=svgShapes(s,k);if(art)layers.insertAdjacentHTML("beforeend",`<g class="dr-on">${art}</g>`);else{const ping=shapes(s,"lots")[0];layers.insertAdjacentHTML("beforeend",`<path class="dr-ping" d="${ping[0]}" stroke="${NAMES[k][2]}"/>`)}await wait(R,520);continue}
      // the ground closes the show, but it doesn't wait long for a slow neighbor
      if(t&&(!left.length||performance.now()-sawGround>4000)){R.box.classList.remove("dr-waiting");if(ok(s,"terrain")&&s.layers.terrain.grid){await ground(R)}else{post(R,"terrain");await wait(R,900)}break}
      if(performance.now()-R.t0>GIVE_UP)break;
      const slow=left.find(k=>!settled(s,k))||"terrain",sec=Math.round((performance.now()-R.t0)/1000);R.box.classList.add("dr-waiting");
      say(R,`<span>${s._retrying?"Asking again":"Reading"}</span> ${t||slow!=="terrain"?NAMES[slow][0].toLowerCase()+" from "+NAMES[slow][1]:"the ground from USGS"}${sec>3?`<em>${sec} s</em>`:""}`,NAMES[slow][2]);await wait(R,150)}
    if(R.over)return;
    // print the finished sheet over the drawing
    const read=ALL.filter(k=>settled(s,k)&&s.layers[k].status!=="fail").length,sec=Math.max(1,Math.round((performance.now()-R.t0)/1000)),late=ALL.some(k=>s.layers[k]?.status==="wait");
    R.box.classList.add("dr-print");say(R,late?`<span>Your sheet</span> The rest is added as it arrives`:`<span>Your sheet</span> ${read} public records, ${sec} seconds`);
    await wait(R,950);if(R.over)return;R.box.insertAdjacentHTML("beforeend",'<span class="dr-stamp" aria-hidden="true">Preliminary</span>');await wait(R,1500);R.box.classList.add("dr-out");await wait(R,350);finish(R)}

  function sync(s){
    if(run&&(run.s!==s||current!==s||!document.body.classList.contains("lot-report")||VIEW!=="sheet"))finish(run);
    if(run)return aerial(run);
    if(!s?.mapSelected||s._drafted||current!==s||VIEW!=="sheet"||!document.body.classList.contains("lot-report"))return;
    // a screen that is already read, or a visitor who asked for less motion, goes straight to the sheet
    s._drafted=true;if(still()||s._done||document.hidden)return;
    const wrap=el("sheetWrap"),R=run={s,t0:performance.now(),played:new Set(),box:build(s)};R.key=e=>{if(e.key==="Escape")finish(R)};addEventListener("keydown",R.key);
    wrap.append(R.box);R.map=R.box.querySelector(".dr-map");el("sheetStage").classList.add("drafting");R.box.addEventListener("click",e=>{e.stopPropagation();finish(R)});
    R.tick=setInterval(()=>{if(current!==s||wrap.hidden||!document.body.classList.contains("lot-report"))return finish(R);aerial(R)},200);aerial(R);if(!R.img)standIn(R);play(s,R).catch(()=>finish(R))}
  addEventListener("beforeprint",()=>{if(run)finish(run)});
  document.addEventListener("click",e=>{if(run&&e.target.closest("#paperTopic button,.zoombar button,#btnStageFull,#appFull,#paperWhole,#btnSketch,[data-ask]"))finish(run)},true);
  return {sync,skip(){if(run)finish(run)}};
})();

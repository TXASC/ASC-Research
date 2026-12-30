/* The ground, without hanging on one server. USGS serves elevation two ways: a live service that cuts any window from its
   finest data but can take 5 to 40 seconds, and plain files of the 10 m national model that answer in about a second.
   The live service is asked first and is never hung up on early: hanging up makes it start over. If it is still working
   after a few seconds the 10 m file stands in, and the finer ground takes its place when it arrives. */
"use strict";
const LotGround=(()=>{
  const FILES="https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/13/TIFF/current/",STAND_IN_AFTER=2500,USE_IT_AFTER=6000,ASK_AGAIN_AFTER=15000,PATIENCE=45000,FEET=3.280839895;
  const pause=(ms,signal)=>new Promise((r,no)=>{const t=setTimeout(r,ms);signal?.addEventListener("abort",()=>{clearTimeout(t);no(new Error("stopped"))},{once:true})});

  /* ---- reading a window out of a tiled TIFF ---- */
  function header(buf){const v=new DataView(buf);if(v.getUint16(0,true)!==0x4949||v.getUint16(2,true)!==42)throw Error("unexpected elevation file");
    const at=v.getUint32(4,true),n=v.getUint16(at,true),T={},size={2:1,3:2,4:4,12:8};
    for(let i=0;i<n;i++){const e=at+2+i*12,type=v.getUint16(e+2,true),count=v.getUint32(e+4,true),w=size[type];if(!w)continue;const p=w*count>4?v.getUint32(e+8,true):e+8;if(p+w*count>buf.byteLength)continue;
      T[v.getUint16(e,true)]=Array.from({length:count},(_,k)=>type===12?v.getFloat64(p+k*8,true):type===4?v.getUint32(p+k*4,true):type===3?v.getUint16(p+k*2,true):v.getUint8(p+k))}
    const one=k=>T[k]?.[0];if(one(259)!==5||one(317)!==3||one(258)!==32||one(339)!==3||!T[324]||!T[325]||!T[33550]||!T[33922])throw Error("unexpected elevation file");
    return {W:one(256),H:one(257),tw:one(322),th:one(323),at:T[324],len:T[325],px:T[33550][0],py:T[33550][1],x0:T[33922][3]-T[33922][0]*T[33550][0],y0:T[33922][4]+T[33922][1]*T[33550][1]}}
  function unLZW(src,size){const out=new Uint8Array(size),from=new Int32Array(4097),len=new Int32Array(4097);let o=0,bits=9,next=258,prevAt=0,prevLen=0,acc=0,have=0;
    for(let i=0;i<src.length||have>=bits;){while(have<bits&&i<src.length){acc=((acc<<8)|src[i++])&0xffffff;have+=8}if(have<bits)break;
      const code=(acc>>(have-bits))&((1<<bits)-1);have-=bits;if(code===257)break;if(code===256){bits=9;next=258;prevLen=0;continue}
      const at=o;if(code<256){if(o>=size)break;out[o++]=code}else{let f,l;if(code<next){f=from[code];l=len[code]}else{if(!prevLen||code>next)throw Error("damaged elevation file");f=prevAt;l=prevLen+1}for(let k=0;k<l&&o<size;k++)out[o++]=out[f+k]}
      if(prevLen&&next<4096){from[next]=prevAt;len[next]=prevLen+1;next++}
      prevAt=at;prevLen=o-at;if(next+1>=(1<<bits)&&bits<12)bits++}
    if(o!==size)throw Error("damaged elevation file");return out}
  // each row holds its numbers as four runs of bytes, highest first, every byte stored as the step from the one before
  function unStep(b,w,h){const z=new Float32Array(w*h),cell=new DataView(new ArrayBuffer(4));for(let y=0;y<h;y++){const r=y*w*4;for(let i=1;i<w*4;i++)b[r+i]=(b[r+i]+b[r+i-1])&255;for(let x=0;x<w;x++){for(let k=0;k<4;k++)cell.setUint8(k,b[r+k*w+x]);z[y*w+x]=cell.getFloat32(0)}}return z}

  const heads=new Map(),tiles=new Map();
  async function part(url,a,b,signal){for(let k=0;;k++){try{const r=await fetch(url,{headers:{Range:`bytes=${a}-${b}`},signal,referrerPolicy:"no-referrer"});if(r.status!==206)throw Error("HTTP "+r.status);return await r.arrayBuffer()}catch(e){if(k||signal.aborted)throw e;await pause(500,signal)}}}
  const keep=(m,k,make)=>{if(!m.has(k)){const p=make();m.set(k,p);p.catch(()=>m.delete(k));if(m.size>12)m.delete(m.keys().next().value)}return m.get(k)};
  const fileFor=(lng,lat)=>{const n="n"+String(Math.ceil(lat)).padStart(2,"0")+"w"+String(Math.ceil(-lng)).padStart(3,"0");return FILES+n+"/USGS_13_"+n+".tif"};
  async function standIn(site,nx,ny,signal){
    const [x0,y0,x1,y1]=site.frame,dx=(x1-x0)/nx,dy=(y1-y0)/ny,spots=[],need=new Map();
    for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){const [lng,lat]=site.P.i([x0+(i+.5)*dx,y1-(j+.5)*dy]);spots.push([lng,lat,fileFor(lng,lat)])}
    const files=[...new Set(spots.map(s=>s[2]))],H=new Map(await Promise.all(files.map(async f=>[f,await keep(heads,f,async()=>header(await part(f,0,16383,signal)))])));
    const at=s=>{const h=H.get(s[2]);return [h,(s[0]-h.x0)/h.px-.5,(h.y0-s[1])/h.py-.5]},hold=(v,n)=>Math.max(0,Math.min(n-1,v));
    for(const s of spots){const [h,c,r]=at(s);for(const a of [-1,2])for(const b of [-1,2]){const col=hold(Math.floor(c)+a,h.W),row=hold(Math.floor(r)+b,h.H),k=Math.floor(row/h.th)*Math.ceil(h.W/h.tw)+Math.floor(col/h.tw);need.set(s[2]+"#"+k,[s[2],h,k])}}
    if(need.size>9)throw Error("site too large for the stand-in ground");
    const Z=new Map(await Promise.all([...need].map(async([id,[f,h,k]])=>[id,await keep(tiles,id,async()=>unStep(unLZW(new Uint8Array(await part(f,h.at[k],h.at[k]+h.len[k]-1,signal)),h.tw*h.th*4),h.tw,h.th))])));
    const look=(f,h,c,r)=>{c=hold(c,h.W);r=hold(r,h.H);const v=Z.get(f+"#"+(Math.floor(r/h.th)*Math.ceil(h.W/h.tw)+Math.floor(c/h.tw)))[(r%h.th)*h.tw+c%h.tw];return v<-1000||v>9000?NaN:v};
    // smooth between the 10 m points, so the ground reads as ground and not as facets
    const bend=(a,b,c,d,t)=>b+.5*t*(c-a+t*(2*a-5*b+4*c-d+t*(3*(b-c)+d-a))),z=new Float32Array(nx*ny);let good=0;
    spots.forEach((s,n)=>{const [h,c,r]=at(s),ci=Math.floor(c),ri=Math.floor(r),rows=[-1,0,1,2].map(b=>bend(...[-1,0,1,2].map(a=>look(s[2],h,ci+a,ri+b)),c-ci));z[n]=bend(...rows,r-ri)*FEET;if(!isNaN(z[n]))good++});
    if(good<z.length*.5)throw Error("no elevation coverage here");
    return {nx,ny,x0,ytop:y1,dx,dy,z,standIn:true,sourceFt:34,lidar:{project:null,start:null,end:null,gsd:10}};
  }

  /* ---- the live service: a second ask goes out beside the first, and whichever answers is used ---- */
  function live(url,signal){const store=typeof HELD==="undefined"?null:HELD,held=store?.get(url);if(held)return Promise.resolve(held.slice(0));return new Promise((yes,no)=>{let open=0,asked=0,over=false;const end=(f,v)=>{if(!over){over=true;clearTimeout(second);f(v)}};
    const ask=()=>{if(over||asked>2)return;asked++;open++;fetch(url,{signal,cache:"no-store",referrerPolicy:"no-referrer"}).then(async r=>{if(!r.ok)throw Error("HTTP "+r.status);const b=await r.arrayBuffer();if(b.byteLength<100||![0x4949,0x4d4d].includes(new DataView(b).getUint16(0)))throw Error("no elevation image");store?.put(url,b.slice(0),b.byteLength);end(yes,b)}).catch(e=>{open--;if(signal.aborted)end(no,e);else if(asked<3)setTimeout(ask,1200);else if(!open)end(no,e)})};
    const second=setTimeout(ask,ASK_AGAIN_AFTER);ask()})}

  /* make(buffer) builds the fine grid. Resolves with the first usable ground; better(grid) is called if finer ground follows. */
  function read(site,url,nx,ny,make,better){
    site._ground?.abort();const stop=new AbortController(),limit=setTimeout(()=>stop.abort(),PATIENCE);site._ground=stop;
    return new Promise((yes,no)=>{let used=null,failed=0;const miss=e=>{if(++failed===2&&!used)no(e)};
      live(url,stop.signal).then(make).then(g=>{clearTimeout(limit);if(!used){used=g;yes(g)}else Promise.resolve(better(g)).catch(()=>{}).then(()=>asking(site,false));stop.abort()}).catch(e=>{if(used)asking(site,false);miss(e)});
      pause(STAND_IN_AFTER,stop.signal).then(()=>Promise.all([standIn(site,nx,ny,stop.signal),pause(USE_IT_AFTER-STAND_IN_AFTER,stop.signal)])).then(([g])=>g).then(g=>{if(!used){used=g;asking(site,!stop.signal.aborted&&!failed);yes(g)}}).catch(miss)});
  }
  // while the stand-in is on the sheet the page can say whether finer ground is still on its way
  function asking(site,on){site._finerAsking=on;if(!on&&typeof LotMap!=="undefined"&&typeof current!=="undefined"&&site===current)LotMap.updateReadiness(site)}
  /* ask the live service alone, for a sheet that already shows the stand-in */
  function finer(site,url,make,put){site._ground?.abort();const stop=new AbortController(),limit=setTimeout(()=>stop.abort(),PATIENCE);site._ground=stop;site._finerAsking=true;
    return live(url,stop.signal).then(make).then(put).finally(()=>{clearTimeout(limit);asking(site,false)})}
  // finer ground waits for the drawing to finish, and stays out of the way once a PDF has been asked for
  async function swap(site,put){while(document.getElementById("lotDraft")&&site===current)await pause(400);const ask=document.getElementById("stageAsk");if(site!==current||site._pdfAsked||(ask&&!ask.hidden))return false;put();return true}
  if(typeof window!=="undefined")window.addEventListener("beforeprint",()=>{
    // only the packet freezes the ground; printing the free sheet lets finer ground still arrive (this runs before lot-map.js marks that print)
    const on=c=>document.body.classList.contains(c);if(typeof current!=="undefined"&&current&&(on("unlocked")||on("staff"))&&!on("free-sheet"))current._pdfAsked=true});
  return {read,finer,swap,standIn,live,header,unLZW,unStep,stop:site=>site?._ground?.abort()};
})();

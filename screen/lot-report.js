/* The report below the sheet: a picture of the site on every record, the ground in section, a card for each lot,
   and the sheet itself beside the PDF form. Everything is drawn from what the screen already read; nothing new is requested. */
"use strict";
window.LotReport=(()=>{
  const el=id=>document.getElementById(id),phone=()=>matchMedia("(max-width:760px)").matches;
  let site=null,done={},watching=false,sheetSeen=false;

  /* ---- drawing helpers: feet in, picture units out ---- */
  const frameT=s=>{const [x0,,,y1]=s.frame;return {X:x=>x-x0,Y:y=>y1-y}};
  // the part of the sheet's frame worth showing: the lots with some room around them, at the picture's own shape
  function view(s,aspect,room){const [fx0,fy0,fx1,fy1]=s.frame,[x0,y0,x1,y1]=bbox(s.rings),fw=fx1-fx0,fh=fy1-fy0;
    let w=Math.max((x1-x0)*room,(y1-y0)*room*aspect),h=w/aspect;const k=Math.min(1,fw/w,fh/h);w*=k;h*=k;
    const cx=Math.min(fx1-w/2,Math.max(fx0+w/2,(x0+x1)/2)),cy=Math.min(fy1-h/2,Math.max(fy0+h/2,(y0+y1)/2));
    return {x:cx-w/2-fx0,y:fy1-cy-h/2,w,h}}
  const line=(d,color,width,extra="")=>`<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" vector-effect="non-scaling-stroke" stroke-linejoin="round" stroke-linecap="round" ${extra}/>`;
  const area=(d,fill,stroke,width=1.6)=>`<path d="${d}" fill="${fill}" fill-rule="evenodd" stroke="${stroke}" stroke-width="${width}" vector-effect="non-scaling-stroke"/>`;
  const aerial=s=>{const a=s._reviewImages?.get("aerial");return a?.state==="ok"?a.blob:null};
  function lots(s,T,fill="rgba(255,240,214,.10)"){const d=pathOf(s.rings,T);return `<path d="${d}" fill="${fill}" fill-rule="evenodd"/>`+line(d,"#000",6,'opacity=".45"')+line(d,"#fff4dc",2.6)}

  /* ---- one picture for each record that has its own map layer. The others lead with the answer. ---- */
  function layer(s,k,T){const L=s.layers,ok=x=>L[x]?.status==="ok",o=[];
    if(k==="flood"&&ok("flood")){for(const p of L.flood.polys){if(p.sfha)o.push(area(pathOf(p.rings,T),p.floodway?"rgba(31,92,184,.72)":"rgba(66,148,240,.5)","#a9d5ff"));else if(/0\.2/.test(p.zone||""))o.push(area(pathOf(p.rings,T),"rgba(120,180,235,.18)","#a9d5ff",1))}}
    if(k==="wet"){if(ok("wet"))for(const p of L.wet.polys)o.push(area(pathOf(p.rings,T),"rgba(58,190,134,.5)","#a6f2cf"));
      if(ok("water"))for(const i of L.water.items){if(i.rings)o.push(area(pathOf(i.rings,T),"rgba(74,170,226,.5)","#b5e4ff"));if(i.paths)o.push(line(pathOf(i.paths,T,false),"#7fd0ff",3.4))}}
    return o.join("")}
  const says={flood:"flood map",wet:"mapped wetlands and streams"};
  // all of the lots with room above and below, however wide that makes the picture: a line map has no photo to run out of
  function whole(s,aspect){const [x0,y0,x1,y1]=bbox(s.rings),[fx0,,,fy1]=s.frame,h=Math.max((y1-y0)*1.5,(x1-x0)*1.5/aspect),w=h*aspect;return {x:(x0+x1)/2-w/2-fx0,y:fy1-(y0+y1)/2-h/2,w,h}}
  // flood sits on the aerial. Wetlands and streams are drawn as a line map, so the two pictures side by side say different things.
  function picture(s,k){const T=frameT(s),drawn=k==="wet",aspect=phone()?2.1:3.5,v=drawn?whole(s,aspect):view(s,aspect,2),[x0,y0,x1,y1]=s.frame,img=drawn?null:aerial(s),near=s.layers.adj;
    return `<svg viewBox="${v.x.toFixed(1)} ${v.y.toFixed(1)} ${v.w.toFixed(1)} ${v.h.toFixed(1)}" preserveAspectRatio="xMidYMid slice" role="img" aria-label="${drawn?"Line map":"Aerial"} of the ${says[k]} with the selected lots outlined">`
      +(img?`<image href="${esc(img)}" x="0" y="0" width="${x1-x0}" height="${y1-y0}" preserveAspectRatio="none"/>`:"")
      +(drawn?(near?.status==="ok"&&near.items.length?line(near.items.map(n=>pathOf(n.rings,T)).join(""),"rgba(239,228,207,.22)",1):""):`<rect class="rp-tint" x="0" y="0" width="${x1-x0}" height="${y1-y0}"/>`)+layer(s,k,T)+lots(s,T)+`</svg>`}

  /* ---- the ground: shaded relief from the elevation grid, and a section cut down the slope ---- */
  function sampler(g){return (x,y)=>{const fx=(x-g.x0)/g.dx-.5,fy=(g.ytop-y)/g.dy-.5,i=Math.max(0,Math.min(g.nx-2,Math.floor(fx))),j=Math.max(0,Math.min(g.ny-2,Math.floor(fy))),u=Math.max(0,Math.min(1,fx-i)),w=Math.max(0,Math.min(1,fy-j)),z=(a,b)=>g.z[b*g.nx+a];
    return (z(i,j)*(1-u)+z(i+1,j)*u)*(1-w)+(z(i,j+1)*(1-u)+z(i+1,j+1)*u)*w}}
  const ramp=[[0,[40,78,84]],[.3,[86,124,92]],[.55,[190,166,104]],[.8,[202,124,70]],[1,[246,226,196]]];
  function tone(t){for(let i=1;i<ramp.length;i++)if(t<=ramp[i][0]){const [a,A]=ramp[i-1],[b,B]=ramp[i],k=(t-a)/(b-a);return A.map((v,n)=>v+(B[n]-v)*k)}return ramp.at(-1)[1]}
  function relief(s,g){const k=3,W=g.nx*k,H=g.ny*k,cv=document.createElement("canvas");cv.width=W;cv.height=H;const c=cv.getContext("2d"),im=c.createImageData(W,H),z=sampler(g),dx=g.dx/k,dy=g.dy/k;
    const vals=[...g.z].filter(v=>!isNaN(v)).sort((a,b)=>a-b),lo=vals[Math.floor(vals.length*.01)],hi=vals[Math.floor(vals.length*.99)],span=Math.max(.5,hi-lo),lift=Math.min(8,Math.max(1.5,(g.nx*g.dx)/span/14));
    for(let j=0;j<H;j++)for(let i=0;i<W;i++){const x=g.x0+(i+.5)*dx,y=g.ytop-(j+.5)*dy,h=z(x,y),n=(j*W+i)*4;if(isNaN(h))continue;
      const sx=(z(x+g.dx,y)-z(x-g.dx,y))/(2*g.dx)*lift,sy=(z(x,y+g.dy)-z(x,y-g.dy))/(2*g.dy)*lift,q=1/Math.sqrt(1+sx*sx+sy*sy),light=isNaN(sx+sy)?.7:Math.max(0,(-sx*-.55+-sy*.55+.63)*q),C=tone(Math.max(0,Math.min(1,(h-lo)/span))),b=.42+light*.88;
      im.data[n]=C[0]*b;im.data[n+1]=C[1]*b;im.data[n+2]=C[2]*b;im.data[n+3]=255}
    c.putImageData(im,0,0);return cv.toDataURL("image/jpeg",.86)}
  // the direction the lots fall, from the plane that fits them best
  function fall(s,g){let n=0,x=0,y=0,z=0,xx=0,yy=0,xy=0,xz=0,yz=0;for(let j=0;j<g.ny;j++)for(let i=0;i<g.nx;i++){const px=g.x0+(i+.5)*g.dx,py=g.ytop-(j+.5)*g.dy,h=g.z[j*g.nx+i];if(isNaN(h)||!inTract(s,px,py))continue;n++;x+=px;y+=py;z+=h;xx+=px*px;yy+=py*py;xy+=px*py;xz+=px*h;yz+=py*h}
    if(n<6)return null;const mx=x/n,my=y/n,mz=z/n,a=xx/n-mx*mx,b=yy/n-my*my,c=xy/n-mx*my,d=xz/n-mx*mz,e=yz/n-my*mz,D=a*b-c*c;if(!D)return null;const gx=(d*b-e*c)/D,gy=(e*a-d*c)/D,m=Math.hypot(gx,gy);
    if(m<.002){const [x0,y0,x1,y1]=bbox(s.rings);return x1-x0>=y1-y0?[1,0]:[0,1]}return [-gx/m,-gy/m]}
  function section(s,g){const dir=fall(s,g);if(!dir)return null;const [cx,cy]=interiorPoint(s.rings),[fx0,fy0,fx1,fy1]=s.frame,pts=s.rings.flat().map(p=>(p[0]-cx)*dir[0]+(p[1]-cy)*dir[1]),lo=Math.min(...pts),hi=Math.max(...pts),pad=(hi-lo)*.18;
    let a=lo-pad,b=hi+pad;const edge=(p,d,f0,f1)=>d>0?[(f0-p)/d,(f1-p)/d]:d<0?[(f1-p)/d,(f0-p)/d]:[-Infinity,Infinity],[ax,bx]=edge(cx,dir[0],fx0,fx1),[ay,by]=edge(cy,dir[1],fy0,fy1);a=Math.max(a,ax,ay);b=Math.min(b,bx,by);
    const z=sampler(g),n=180,out=[];for(let i=0;i<=n;i++){const t=a+(b-a)*i/n,x=cx+dir[0]*t,y=cy+dir[1]*t,h=z(x,y);if(!isNaN(h))out.push({d:t-a,z:h,on:inTract(s,x,y)})}
    if(out.length<20)return null;return {pts:out,len:b-a,from:[cx+dir[0]*a,cy+dir[1]*a],to:[cx+dir[0]*b,cy+dir[1]*b]}}
  function reliefMap(s,g,cut){const T=frameT(s),v=view(s,1.5,1.9),[x0,y0,x1,y1]=s.frame,fr=frameRelief(g),iv=[1,2,5,10,20,50,100].find(n=>fr/n<=16)||100;let minor="",major="";
    for(const c of contourSegs(g,iv)){const d=`M${T.X(c[0]).toFixed(1)} ${T.Y(c[1]).toFixed(1)}L${T.X(c[2]).toFixed(1)} ${T.Y(c[3]).toFixed(1)}`;Math.abs(c[4]/(iv*5)-Math.round(c[4]/(iv*5)))<1e-6?major+=d:minor+=d}
    const r=v.w/30,mark=(p,t)=>{const x=T.X(p[0]),y=T.Y(p[1]),X=Math.max(v.x+r*1.2,Math.min(v.x+v.w-r*1.2,x)),Y=Math.max(v.y+r*1.2,Math.min(v.y+v.h-r*1.2,y));return `<circle cx="${X}" cy="${Y}" r="${r}" fill="#14100d" stroke="#fff4dc" stroke-width="1.4" vector-effect="non-scaling-stroke"/><text x="${X}" y="${Y+r*.38}" font-size="${r*1.05}" text-anchor="middle" fill="#fff4dc" font-weight="600">${t}</text>`};
    return `<figure class="rp-relief"><svg viewBox="${v.x} ${v.y} ${v.w} ${v.h}" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Shaded relief of the site with ${iv} ft contours"><image href="${relief(s,g)}" x="0" y="0" width="${x1-x0}" height="${y1-y0}" preserveAspectRatio="none"/>`
      +line(minor,"rgba(20,12,6,.42)",.8)+line(major,"rgba(20,12,6,.75)",1.5)+lots(s,T,"none")
      +(cut?line(`M${T.X(cut.from[0])} ${T.Y(cut.from[1])}L${T.X(cut.to[0])} ${T.Y(cut.to[1])}`,"#fff4dc",1.8,'stroke-dasharray="7 5"')+mark(cut.from,"A")+mark(cut.to,"B"):"")+`</svg><figcaption>Contours every ${iv} ft</figcaption></figure>`}
  function profile(s,cut){const W=phone()?380:860,H=phone()?210:250,l=46,r=14,t=26,b=30,zs=cut.pts.map(p=>p.z),lo=Math.min(...zs),hi=Math.max(...zs),span=Math.max(2,hi-lo),z0=lo-span*.18,z1=hi+span*.12,X=d=>l+d/cut.len*(W-l-r),Y=z=>t+(z1-z)/(z1-z0)*(H-t-b);
    const curve=ps=>ps.map((p,i)=>(i?"L":"M")+X(p.d).toFixed(1)+" "+Y(p.z).toFixed(1)).join(""),fill=ps=>curve(ps)+`L${X(ps.at(-1).d).toFixed(1)} ${H-b}L${X(ps[0].d).toFixed(1)} ${H-b}Z`,runs=[];
    for(const p of cut.pts){if(!p.on)continue;const last=runs.at(-1);last&&cut.pts.indexOf(p)-last.i===1?(last.ps.push(p),last.i++):runs.push({ps:[p],i:cut.pts.indexOf(p)})}
    const step=[1,2,5,10,20,25,50,100,200].find(v=>span/v<=4)||500,grid=[];for(let z=Math.ceil(z0/step)*step;z<z1;z+=step)grid.push(`<line x1="${l}" x2="${W-r}" y1="${Y(z)}" y2="${Y(z)}" stroke="#f1d3a01f"/><text x="${l-8}" y="${Y(z)+4}" text-anchor="end">${fmt(z)}</text>`);
    const good=runs.filter(q=>q.ps.length>1),tall=((H-t-b)/(z1-z0))/((W-l-r)/cut.len),x10=Math.round(tall);
    return `<figure class="rp-section"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Ground elevation from A to B, ${fmt(lo)} to ${fmt(hi)} ft"><defs><linearGradient id="rpGround" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#e39a52" stop-opacity=".85"/><stop offset="1" stop-color="#7d3a1c" stop-opacity=".18"/></linearGradient></defs>${grid.join("")}`
      +`<path d="${fill(cut.pts)}" fill="#f1d3a014"/>`+good.map(q=>`<path d="${fill(q.ps)}" fill="url(#rpGround)"/>`).join("")+`<path d="${curve(cut.pts)}" fill="none" stroke="#b79a72" stroke-width="1.6"/>`+good.map(q=>`<path d="${curve(q.ps)}" fill="none" stroke="#ffe3b3" stroke-width="3" stroke-linejoin="round"/>`).join("")
      +(good.length?`<text x="${(X(good[0].ps[0].d)+X(good.at(-1).ps.at(-1).d))/2}" y="${H-b-10}" text-anchor="middle" class="rp-on">Your ${s.parcels.length>1?"lots":"lot"}</text>`:"")
      +`<text x="${l}" y="15" class="rp-end">A</text><text x="${W-r}" y="15" text-anchor="end" class="rp-end">B</text><text x="${l}" y="${H-9}">0 ft</text><text x="${W-r}" y="${H-9}" text-anchor="end">${fmt(cut.len)} ft</text></svg><figcaption>Elevation in feet along A to B${x10>1?`, drawn ${x10} times taller than it is`:""}</figcaption></figure>`}
  function ground(s){const t=s.layers.terrain,g=t.grid,cut=section(s,g),facts=[[fmt(t.relief,t.relief<10?1:0)+" ft","top to bottom"],[fmt(t.meanSlope,1)+"%","average slope"],...(t.fallDir?[[titleCase(String(t.fallDir).replace(/^to(ward)? the /i,"")),"falls toward"]]:[]),[fmt(t.max)+" ft","highest ground"]];
    return `<div class="rp-ground"><dl class="rp-facts">${facts.map(([v,k])=>`<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>${reliefMap(s,g,cut)}${cut?profile(s,cut):""}</div>`}

  /* ---- keep the cards dressed: the checks redraw themselves as answers arrive ---- */
  function dress(){const s=site;if(!s)return;const box=el("checkGrid");for(const card of box.children){const k=card.dataset.k;if(!k||card.querySelector(":scope>.rp-pic"))continue;
      const html=k==="dirt"?done.ground:done.pics?.[k];if(!html)continue;const f=document.createElement("div");f.className="rp-pic";f.innerHTML=html;card.prepend(f)}}
  function lotCards(s){const sec=el("rpLots"),rows=[...el("lotPrintRows").rows];sec.hidden=!rows.length||rows.length!==s.parcels.length;if(sec.hidden)return;
    const T=frameT(s),list=el("rpLotList"),b=bbox(s.rings),pad=Math.max(b[2]-b[0],b[3]-b[1])*.12,vb=[T.X(b[0])-pad,T.Y(b[3])-pad,b[2]-b[0]+2*pad,b[3]-b[1]+2*pad].map(v=>v.toFixed(1)).join(" "),shape=p=>pathOf(p.ringsLL.map(r=>r.map(s.P.f)),T),all=line(s.parcels.map(shape).join(""),"#d5b27a80",1);
    el("rpLotsH").textContent=rows.length===1?"The lot":`The ${rows.length} lots`;
    list.innerHTML=rows.map((r,i)=>{const [id,county,addr,legal,ac]=[...r.cells].map(c=>esc(c.textContent));return `<li${i>5?' class="rp-extra"':""}><svg viewBox="${vb}" aria-hidden="true">${all}${area(shape(s.parcels[i]),"rgba(207,52,59,.55)","#ffd9c9",2)}</svg><div><h3>${addr}</h3><p class="rp-ac">${ac} <span>acres ±</span></p><p>${legal}</p><p class="rp-id">${county} County · ID ${id}</p></div></li>`}).join("");
    const more=el("rpLotsMore");more.hidden=rows.length<7;more.textContent=`Show all ${rows.length} lots`;list.classList.remove("rp-all")}
  function sheetPreview(s){if(!sheetSeen||!s._settled)return;const k=[s.id,!!aerial(s),Object.entries(s.layers).map(([n,l])=>n+l?.status),document.body.classList.contains("owners-open"),JSON.stringify(s.layers.terrain?.grid?.lidar)].join();if(done.sheet===k)return;done.sheet=k;try{drawSheet(s,el("rpSheet"))}catch(_){el("rpSheetBox").hidden=true}}

  function sync(s){const on=!!(s&&s.mapSelected&&!s.sample&&!s.pin&&!s.sketch);document.body.classList.toggle("rp-on",on);if(!on){site=null;done={};el("rpLots").hidden=true;return}
    if(site!==s){site=s;done={};el("rpSheet").replaceChildren()}
    const L=s.layers,key=[aerial(s),s.frame.join(),s.parcels.length,...["flood","wet","water","road","adj"].map(k=>L[k]?.status)].join("|");
    if(done.key!==key){done.key=key;done.pics={};for(const k of ["flood","wet"])try{done.pics[k]=picture(s,k)}catch(_){}
      for(const p of el("checkGrid").querySelectorAll('.chk:not([data-k="dirt"])>.rp-pic'))p.remove()}
    const t=L.terrain,g=t?.status==="ok"&&t.grid;if(g&&(done.grid!==g||done.small!==phone())){if(done.grid!==g)done.sheet=null;done.grid=g;done.small=phone();try{done.ground=ground(s)}catch(_){done.ground=""}el("checkGrid").querySelector('[data-k="dirt"]>.rp-pic')?.remove()}
    const rows=el("lotPrintRows").textContent;if(done.rows!==rows){done.rows=rows;lotCards(s)}
    if(!watching){watching=true;new MutationObserver(dress).observe(el("checkGrid"),{childList:true});
      el("rpLotsMore").addEventListener("click",e=>{el("rpLotList").classList.add("rp-all");e.currentTarget.hidden=true});
      new IntersectionObserver((es,io)=>{if(es.some(e=>e.isIntersecting)){sheetSeen=true;io.disconnect();if(site)sheetPreview(site)}},{rootMargin:"600px"}).observe(el("packet"));
      let w;addEventListener("resize",()=>{clearTimeout(w);w=setTimeout(()=>{if(site&&done.small!==phone())sync(site)},200)})}
    if(!done.sheet)el("rpSheetBox").hidden=false; // hold the space from the start, so a tab jump lands where it aimed
    dress();sheetPreview(s)}
  return {sync};
})();

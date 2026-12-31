/* Puts Texas on the screen first. This runs before the screening engine loads, so the map is up while the rest arrives.
   lot-map.js picks the map up from here and adds the parcels, the search and the selection. */
"use strict";
window.LotOpen=(()=>{
  const el=id=>document.getElementById(id),TEXAS=[[25.84,-106.65],[36.5,-93.51]],BASE="https://server.arcgisonline.com/ArcGIS/rest/services/",URL_AT="/MapServer/tile/{z}/{y}/{x}";
  // On a phone a pinch stops where the fingers leave it instead of jumping to the next whole step, and a tap may wander a
  // little, as a real fingertip does, without turning into a drag.
  const finger=matchMedia("(pointer:coarse)").matches,SNAP=finger?0:1;if(finger)L.Draggable.mergeOptions({clickTolerance:8});
  // iPhone Safari 26 and later lets a page show behind the clock and its own buttons, but only parts of a page that have been
  // scrolled there; nothing pinned to the screen can. So there the map is a little taller than the screen at both ends, and the
  // page rests scrolled down by the top part (RISE). lot-phone.css sizes it. Try it anywhere with ?bleed=1.
  // Not on txasc.com yet: the class is never set inside #asc-screen.
  const RISE=72,root=document.documentElement,tall=matchMedia("(max-width:760px)"),runs=!el("asc-screen")&&!navigator.standalone&&(/[?&]bleed=1/.test(location.search)||/iPhone|iPod/.test(navigator.userAgent)&&+(navigator.userAgent.match(/Version\/(\d+)/)||[])[1]>=26);
  const rise=()=>root.classList.contains("lot-bleed")&&root.classList.contains("lot-browse")?RISE:0;
  function rest0(){if(rise()&&Math.abs(scrollY-RISE)>1)scrollTo({top:RISE,behavior:"instant"})}
  if(runs){
    root.classList.toggle("lot-bleed",tall.matches);history.scrollRestoration="manual";rest0();
    let touches=0,due=0;const typing=()=>/^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName),settle=()=>{clearTimeout(due);due=setTimeout(()=>{if(!touches&&!typing())rest0()},90)};
    for(const k of ["touchstart","touchend","touchcancel"])addEventListener(k,e=>{touches=e.touches.length;if(!touches)settle()},{passive:true,capture:true});
    for(const k of ["scroll","load","pageshow","resize","focusout"])addEventListener(k,settle,{passive:true});
    tall.addEventListener("change",()=>{root.classList.toggle("lot-bleed",tall.matches);if(tall.matches)rest0();else if(root.classList.contains("lot-browse"))scrollTo(0,0);map.invalidateSize({pan:false})});
    // the page itself never moves under a finger; only the map and the lists do
    document.addEventListener("touchmove",e=>{if(rise()&&e.cancelable&&!e.target.closest?.(".lot-lists,#noticePicks,#lotExtras,textarea"))e.preventDefault()},{passive:false});
  }
  const map=L.map("lotMap",{zoomControl:false,zoomSnap:SNAP,preferCanvas:true,minZoom:5,maxZoom:19,scrollWheelZoom:true,keyboard:true,maxBounds:[[8,-140],[52,-60]],maxBoundsViscosity:.8});
  // what covers the map: the search panel at the top, the lot drawer at the bottom (phone) or the right (desktop, or a phone on its side)
  function room(){const m=el("lotMap").getBoundingClientRect(),q=document.querySelector(".lot-search").getBoundingClientRect(),s=el("lotSelection").getBoundingClientRect(),side=s.left>m.left+m.width*.3,phone=m.width<=760,cap=(v,most)=>Math.max(0,Math.min(most,v));
    return {left:phone||side&&m.height<=520?14:cap(q.right-m.left,m.width*.34)+10,top:phone?cap(q.bottom-m.top,m.height*.35)+12:20,right:side?cap(m.right-s.left,m.width*.4)+14:14,bottom:side?20:cap(m.bottom-s.top,m.height*.6)+12}}
  // the whole state fills the open part of the map, at an in-between zoom if that is what fits
  let home=false,placing=false;map.on("movestart",()=>{if(!placing)home=false});
  function texas(){const r=room();placing=true;map.options.zoomSnap=.1;map.fitBounds(TEXAS,{paddingTopLeft:[r.left,r.top],paddingBottomRight:[r.right,r.bottom],animate:false});map.options.zoomSnap=SNAP;placing=false;home=true}
  const tiles=(name,o)=>L.tileLayer(BASE+name+URL_AT,{maxZoom:19,crossOrigin:true,attribution:"",...o});
  const pane=(name,z)=>{map.createPane(name).style.zIndex=z;return name};
  texas();
  const aerial=tiles("World_Imagery",{pane:pane("lot-aerial",205),maxNativeZoom:19,keepBuffer:2});aerial._url+="?blankTile=false";
  // a soft, coarse picture sits under the sharp one, so a pan never opens onto a blank map
  tiles("World_Imagery",{pane:pane("lot-under",202),minZoom:15,maxNativeZoom:14,keepBuffer:2}).addTo(map);
  aerial.addTo(map);

  /* ---- the rest of the page: the screening engine and the report. They are 200 KB, and on a slow phone they used to
     compete with the first map pictures. They start once Texas is on the screen, or at the first touch, whichever is sooner. ---- */
  const site=el("asc-screen");   // on txasc.com the tool is one part of the page; the site's own menu is never held
  const waiting=[],held=[];let started=false,up=false,spot=null;
  // late files sit beside this script, wherever the page itself is; full addresses pass through unchanged
  const HERE=document.currentScript?.src||location.href,at=u=>new URL(u,HERE).href;
  function lateCss(l){l.href=at(l.getAttribute("href"));l.rel="stylesheet"}
  function ready(f){up?f():waiting.push(f)}
  function rest(){if(document.readyState==="loading"){document.addEventListener("DOMContentLoaded",rest,{once:true});return}if(started)return;started=true;   // the list of files is below this one
    const done=n=>new Promise((yes,no)=>{n.onload=yes;n.onerror=no}),jobs=[];
    for(const l of document.querySelectorAll('link[rel="lot-later"]')){const p=done(l).catch(()=>{});lateCss(l);if(new URL(l.href).origin===new URL(HERE).origin)jobs.push(p)}   // our own styles only: a slow font server must not hold up the engine
    for(const s of document.querySelectorAll('script[type="lot-later"]')){const n=document.createElement("script");n.async=false;jobs.push(done(n).catch(()=>{}));n.src=at(s.getAttribute("src"));s.replaceWith(n)}
    Promise.all(jobs).then(()=>{if(!window.LotMap){release();el("lotStatus").textContent="The page didn't finish loading. Reload to try again.";return}up=true;for(const f of waiting)try{f()}catch(e){setTimeout(()=>{throw e})}replay()})}
  // a tap or a search made before the engine is here is kept, and done as soon as it is
  function hold(e){if(up)return;const form=e.type==="submit",n=form?e.target:e.target.closest?.('button,summary,a[href^="#"]');if(!n||n.closest(".leaflet-control,.skip")||site&&!site.contains(n))return;
    e.preventDefault();e.stopImmediatePropagation();held[0]=form?()=>n.requestSubmit():()=>n.click();rest()}
  function release(){for(const k of ["click","submit"])document.removeEventListener(k,hold,true);map.off("click",mark)}
  function replay(){release();if(el("loc").value)el("loc").dispatchEvent(new Event("input"));if(held[0])held[0]();else if(spot)map.fire("click",{latlng:spot})}
  const mark=e=>{spot=e.latlng;rest()};
  for(const k of ["click","submit"])document.addEventListener(k,hold,true);map.on("click",mark);
  for(const k of ["pointerdown","keydown","focusin"])addEventListener(k,rest,{once:true,passive:true});
  if(/[?&](loc|sketch)=/.test(location.search))rest();   // someone was sent a site: the sheet is what they came for
  else{aerial.once("load",()=>requestAnimationFrame(()=>setTimeout(rest,60)));setTimeout(rest,6000)}
  return {map,aerial,tiles,pane,texas,ready,rise,refit(){if(home)texas()}};
})();

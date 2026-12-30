/* Puts Texas on the screen first. This runs before the screening engine loads, so the map is up while the rest arrives.
   lot-map.js picks the map up from here and adds the parcels, the search and the selection. */
"use strict";
window.LotOpen=(()=>{
  const el=id=>document.getElementById(id),TEXAS=[[25.84,-106.65],[36.5,-93.51]],BASE="https://server.arcgisonline.com/ArcGIS/rest/services/",URL_AT="/MapServer/tile/{z}/{y}/{x}";
  const map=L.map("lotMap",{zoomControl:false,preferCanvas:true,minZoom:5,maxZoom:19,scrollWheelZoom:true,keyboard:true,maxBounds:[[8,-140],[52,-60]],maxBoundsViscosity:.8});
  // what covers the map: the search panel at the top, the lot drawer at the bottom (phone) or the right (desktop, or a phone on its side)
  function room(){const m=el("lotMap").getBoundingClientRect(),q=document.querySelector(".lot-search").getBoundingClientRect(),s=el("lotSelection").getBoundingClientRect(),side=s.left>m.left+m.width*.3,phone=m.width<=760,cap=(v,most)=>Math.max(0,Math.min(most,v));
    return {left:phone||side&&m.height<=520?14:cap(q.right-m.left,m.width*.34)+10,top:phone?cap(q.bottom-m.top,m.height*.35)+12:20,right:side?cap(m.right-s.left,m.width*.4)+14:14,bottom:side?20:cap(m.bottom-s.top,m.height*.6)+12}}
  // the whole state fills the open part of the map, at an in-between zoom if that is what fits
  let home=false,placing=false;map.on("movestart",()=>{if(!placing)home=false});
  function texas(){const r=room();placing=true;map.options.zoomSnap=.1;map.fitBounds(TEXAS,{paddingTopLeft:[r.left,r.top],paddingBottomRight:[r.right,r.bottom],animate:false});map.options.zoomSnap=1;placing=false;home=true}
  const tiles=(name,o)=>L.tileLayer(BASE+name+URL_AT,{maxZoom:19,crossOrigin:true,attribution:"",...o});
  const pane=(name,z)=>{map.createPane(name).style.zIndex=z;return name};
  texas();
  const aerial=tiles("World_Imagery",{pane:pane("lot-aerial",205),maxNativeZoom:19,keepBuffer:2});aerial._url+="?blankTile=false";
  // a soft, coarse picture sits under the sharp one, so a pan never opens onto a blank map
  tiles("World_Imagery",{pane:pane("lot-under",202),minZoom:15,maxNativeZoom:14,keepBuffer:2}).addTo(map);
  aerial.addTo(map);
  return {map,aerial,tiles,pane,texas,refit(){if(home)texas()}};
})();

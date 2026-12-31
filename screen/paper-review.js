/* The exhibit and its shared finding use the same data as the interactive sheet. */
"use strict";
const PAPER_FOCUS = Object.freeze({overview:null, flood:"flood", wetlands:"wet", terrain:"contours", roads:"road"});
let paperKey = "overview", paperRequested = null, paperLastSite = null, paperWhole = false;
const paperValid = k => Object.hasOwn(PAPER_FOCUS,k);
const paperGet = id => document.getElementById(id);
function paperFromLink(q){
  const k = q.get("finding");
  paperRequested = paperValid(k) ? k : "overview";
}
function paperPrepare(s){
  if(paperLastSite !== s){
    paperLastSite = s;
    paperKey = paperRequested || "overview";
    paperRequested = null;
    paperWhole = false;
    const status = paperGet("paperShareStatus");
    status.hidden = true; status.textContent = "";
    paperGet("paperCopyFallback").hidden = true;
    paperGet("sheetStage").removeAttribute("data-share-mismatch");
    paperGet("paperLinkNotice").hidden=true;
    paperGet("btnShare").disabled=false;
    sheetPortrait();
  }
  const k = PAPER_FOCUS[paperKey];
  if(k) LAYER_ON[k] = true;
  paperGet("sheet").dataset.focus = k || "overview";
  paperGet("sheetStage").dataset.paperFocus = paperKey;
  document.querySelectorAll("#paperTopic button").forEach(b=>b.setAttribute("aria-pressed", String(b.dataset.finding === paperKey)));
  const b = k && document.querySelector('#layers [data-k="'+k+'"]'); if(b) b.setAttribute("aria-pressed","true");
  paperGet("paperWhole").setAttribute("aria-pressed", String(paperWhole));
}
function paperFinding(s, key){
  const L=s.layers, area=s.pin?"the area around the pin":"the screened area";
  const topics = {
    flood:["Flood map", "FEMA · National Flood Hazard Layer"],
    wetlands:["Wetlands map", "USFWS · National Wetlands Inventory"],
    terrain:["Ground shape", "USGS · 3D Elevation Program"],
    roads:["Nearby mapped roads", "Public road inventory"]
  };
  const readKey = {flood:"flood",wetlands:"wet",terrain:"terrain",roads:"road"}[key];
  if(!readKey){
    if(s.pin) return ["Pin screen", "No appraisal parcel matched", "The sheet covers the area around this pin. Choose a parcel or sketch the tract before treating these figures as parcel findings.", "Public maps · No parcel match"];
    return [`≈ ${acTxt(s.acres)} acres`, s.sample?"A first look at an industrial site":"The site at a glance",
      s.mapSelected ? (s.parcels.length===1 ? "One appraisal lot. " : `${s.parcels.length} appraisal lots, combined. The heavy line is the outside edge and the dashed lines are the lots. `)+"Pick a topic to see that record on the sheet." : "The heavy outline frames the screened area. Pick a topic to bring that layer forward without leaving the sheet.",
      s.sketch?"User-drawn outline · Approximate area":"County appraisal mapping · Not a survey"];
  }
  const x=L[readKey], [title,src]=topics[key];
  if(!x || x.status==="wait") return ["Reading…",title,"We’re checking the source. Nothing is assumed while it loads.",src];
  if(x.status==="fail") return ["Not read",title,"The source did not respond this time. "+(window.LotMap?"Retry missing, above the sheet, asks again.":"Retry from the layer details below."),src];
  if(x.status!=="ok") return ["No data returned", title, key==="flood"?"FEMA coverage was not returned for this area. That is not a finding of low flood risk.":"This layer did not return a result for the screened area.",src];
  if(key==="flood"){
    const measure = x.sfhaStrip ? "Narrow overlap" : x.shareSFHA>.005 ? `≈ ${fmt(x.shareSFHA*100,0)}%` : floodUncertain(x)?"Undetermined":"No mapped overlap";
    const srcDate = x.firm && x.firm.eff ? ` · Effective ${x.firm.eff}` : "";
    let detail = floodFinding(x)+".";
    if(!s.sample && floodUncertain(x) && (x.sfhaStrip || x.shareSFHA>.005)) detail += " Map coverage is incomplete or undetermined. The rest is not cleared.";
    if(x.shareFloodway>.005) detail += ` About ${fmt(x.shareFloodway*100,0)}% is mapped floodway.`;
    return [measure,"Mapped 1% annual-chance floodplain",detail,src+srcDate];
  }
  if(key==="wetlands") return [wetPositive(x)?(x.share<.001?"<0.1%":`≈ ${fmt(x.share*100,1)}%`):"No mapped overlap","Mapped wetland or water",
    (wetPositive(x)?`The inventory overlaps ${area}. `:`No overlap was reported for ${area}. `)+"The inventory is not a field delineation.",src];
  if(key==="terrain") return [`≈ ${fmt(x.relief,0)} ft`,"From high ground to low",
    `Approximate elevation relief across ${area}. Average slope is about ${fmt(x.meanSlope,1)}%${x.fallDir?", generally falling "+x.fallDir:""}. This is not design-grade topography.`,src];
  if(x.sample) return ["Illustrative only",title,"This example doesn’t calculate road proximity. Run a live screen to see nearby mapped road lines.", "No road lookup for the sample"];
  return [x.touches?"Within ~100 ft":"No line within ~100 ft",title,roadText(x)+".",`${x.src||"Public road inventory"} · Centerlines only`];
}
function paperRender(s){
  if(!s)return;
  const [measure,title,detail,src]=paperFinding(s,paperKey);
  const put=(id,value)=>{const e=paperGet(id);if(e.textContent!==value)e.textContent=value};
  put("paperMeasure",measure);put("paperFinding",title);put("paperExplain",detail);put("paperSource",s.sample?"Illustrative sample · No live records":src);
  paperGet("paperEdition").textContent=s.sample?"Illustrative sample":`Prepared ${today()}`;
  paperGet("paperScale").textContent=s.pin?"Pin-area screen, not a parcel.":"No field measurements.";
  paperGet("paperCompare").hidden=!!s.pin;
}
function paperShareLink(s,key){
  const base = new URL(location.pathname,location.origin), q=base.searchParams;
  if(s.mapSelected){const u=new URL(shareURL(s));for(const [k,v] of u.searchParams)if(k!=="staff")q.set(k,v);}
  else if(s.sample) q.set("loc","sample:"+s.sampleId);
  else if(s.sketch) q.set("sketch",s.sketchLL.map(([lng,lat])=>lat.toFixed(7)+","+lng.toFixed(7)).join(";"));
  else {
    if(s.pin){ q.set("loc",s.center.lat.toFixed(7)+","+s.center.lng.toFixed(7)); q.set("area","pin"); }
    else {
      const p=s.parcels[0], pt=n=>{const [lng,lat]=s.P.i(interiorPoint(n.ringsLL.map(r=>r.map(s.P.f))));return lat.toFixed(7)+","+lng.toFixed(7)};
      q.set("loc",pt(p)); q.set("parcel",String(p.oid));
      if(s.parcels.length>1){ q.set("add",s.parcels.slice(1).map(pt).join(";")); q.set("ids",s.parcels.map(n=>n.oid).join(",")); }
    }
  }
  q.set("finding",paperValid(key)?key:"overview");
  base.hash="site-brief";
  return base.toString();
}
async function paperCopy(s){
  const status=paperGet("paperShareStatus"), box=paperGet("paperCopyFallback"), input=paperGet("paperShareUrl");
  const url=paperShareLink(s,paperKey);
  status.hidden=false; box.hidden=true;
  try { await navigator.clipboard.writeText(url); status.textContent="Link copied. It reopens to this finding."; }
  catch(_){ input.value=url; box.hidden=false; status.textContent="Copy the selected link."; input.focus(); input.select(); }
}
function paperVerifyLink(s,q){
  const parcel=q.get("parcel"), ids=(q.get("ids")||"").split(",").filter(Boolean);
  const expectedPin = q.get("area")==="pin";
  const match = expectedPin ? !!s.pin : !parcel || (!s.pin && String(s.parcels?.[0]?.oid)===parcel && (!ids.length || ids.slice().sort().join(",")===s.parcels.map(p=>String(p.oid)).sort().join(",")));
  if(!match){
    const box=paperGet("paperLinkNotice"); box.hidden=false;
    box.textContent=expectedPin ? "This link originally screened the area around a pin. The lookup now matches an appraisal parcel, so the area and findings may differ. Check the new outline before relying on it." : "The original appraisal outline could not be restored exactly. This is a fresh match. Check it before relying on or forwarding this brief.";
    paperGet("sheetStage").dataset.shareMismatch="1";
    paperGet("btnShare").disabled=true;
  }
}
(window.LotOpen?LotOpen.ready:f=>document.addEventListener("DOMContentLoaded",f))(()=>{
  paperGet("paperTopic").addEventListener("click",e=>{
    const b=e.target.closest("[data-finding]"); if(!b||!current||!paperValid(b.dataset.finding))return;
    paperKey=b.dataset.finding;
    if(VIEW!=="sheet")setView("sheet");
    paperPrepare(current); drawSheet(current); paperRender(current);
    paperGet("paperShareStatus").hidden=true;
    paperGet("paperCopyFallback").hidden=true;
  });
  paperGet("paperWhole").addEventListener("click",()=>{
    paperWhole=!paperWhole;
    if(VIEW!=="sheet")setView("sheet");
    sheetPortrait(); resetZoom();
    paperGet("paperWhole").setAttribute("aria-pressed",String(paperWhole));
  });
  const another=()=>{if(window.LotMap){LotMap.showMap({fresh:true,focus:true});return}const i=paperGet("loc"); i.focus({preventScroll:true}); i.select(); i.scrollIntoView({block:"center",behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});};
  paperGet("paperAnother").addEventListener("click",another);
  paperGet("paperCompare").addEventListener("click",()=>{
    if(!current||current.pin)return;
    const s=current;
    if(!LIST.some(x=>x.key===listKey(s))){
      if(!addCurrentToList()){ const st=paperGet("paperShareStatus");st.hidden=false; st.textContent="Wait for the last layer to finish, then compare two sites."; return; }
    }
    if(LIST.length>1){ paperGet("shortlist").scrollIntoView({block:"start"}); return; }
    another(); if(window.LotMap){ LotMap.say("First site saved. Pick the second one on the map, then generate."); return; }
    guide("First site saved. Screen another site, then add it to your short list to compare.", "ok");
  });
  paperGet("layers").addEventListener("click",e=>{
    const b=e.target.closest("[data-k]"); if(!b || !current || b.dataset.k!==PAPER_FOCUS[paperKey] || LAYER_ON[b.dataset.k])return;
    paperKey="overview"; paperPrepare(current); paperRender(current);
  });
});

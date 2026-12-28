/* Map is a selection interface; the existing screening engine owns every finding. */
"use strict";
window.LotMap=(()=>{
  const el=id=>document.getElementById(id), motion=()=>matchMedia("(prefers-reduced-motion: reduce)").matches,
    label=p=>p.situs||("Appraisal ID "+(p.propId||p.oid)), key=p=>[String(p.county||"").toUpperCase(),String(p.propId||""),String(p.oid)].join("|");
  let map, vectors, picks, raster, aerial, aerialCtl, aerialURL, roadLabels, aerialSeq=0, loaded, timer, ctl, revision=0, findRevision=0, selection=[], undo=[], nearby=[], ambiguous=null, pending, busy=false, started=false;
  const ll=p=>p.ringsLL.map(r=>r.map(([x,y])=>[y,x])), flat=p=>p.ringsLL.flat(),
    bounds=p=>L.latLngBounds(flat(p).map(([x,y])=>[y,x])),
    projection=ps=>proj(centroidLL(ps.flatMap(p=>p.ringsLL))),
    parts=ps=>{const P=projection(ps);return ps.map(p=>p.ringsLL.map(r=>r.map(P.f)))};
  const valid=p=>realParcel(p)&&p.oid!=null&&p.ringsLL.every(r=>r.length>=4&&r.every(v=>v.length>=2&&Number.isFinite(v[0])&&Number.isFinite(v[1])));
  const format=n=>acTxt(n);
  function geo(ps){const P=projection(ps),multi=LotGeo.union(ps.map(p=>p.ringsLL.map(r=>r.map(P.f))));return {P,multi,area:LotGeo.area(multi)/SQFT_AC}}
  function status(s,retry=false){el("lotStatus").textContent=s;el("lotRetry").hidden=!retry}
  const help=()=>matchMedia("(pointer:coarse)").matches?"Tap a parcel to select · drag to move":"Click a parcel to select · drag to pan · scroll to zoom";
  let mode="map";
  function viewMode(next){mode=next;const browse=next==="map";document.documentElement.classList.toggle("lot-browse",browse);document.body.classList.toggle("lot-browse",browse);document.body.classList.toggle("lot-report",!browse);el("lotBack").hidden=browse||!!current;
    if(browse){el("lotExtras").classList.remove("lot-extras-open");el("lotMore").setAttribute("aria-expanded","false");requestAnimationFrame(()=>{window.scrollTo({top:0,behavior:"instant"});map?.invalidateSize({pan:false,animate:false})})}
    else{el("lotExtras").classList.remove("lot-extras-open");el("lotMore").setAttribute("aria-expanded","false");window.scrollTo({top:0,behavior:"instant"})}}
  function showMap({fresh=false,focus=false}={}){if(fresh){remember();selection=[];markDirty();issue("");el("loc").value="";update()}viewMode("map");if(focus)requestAnimationFrame(()=>{el("loc").focus({preventScroll:true});el("loc").select()})}
  function showReport(){viewMode("report");el("lotBack").hidden=false;}
  function showAux(){viewMode("aux");el("lotBack").hidden=false;}
  function toggleExtras(){const b=el("lotExtras"),v=!b.classList.contains("lot-extras-open");b.classList.toggle("lot-extras-open",v);el("lotMore").setAttribute("aria-expanded",String(v))}
  function issue(s,p=null){pending=p;el("lotIssue").hidden=!s;el("lotIssueText").textContent=s||"";el("lotReplace").hidden=!p}
  function describeCounty(ps){return [...new Set(ps.map(p=>titleCase(p.county)).filter(Boolean))].join(" / ")}
  function button(parent,p,action,text){const b=document.createElement("button");b.type="button";const span=document.createElement("span");let acres;try{acres=format(geo([p]).area)+" ac ±"}catch(_){acres="area unavailable"}span.textContent=label(p)+" · "+acres;const a=document.createElement("span");a.textContent=text;b.append(span,a);b.setAttribute("aria-label",text+" "+label(p));b.addEventListener("click",action);parent.append(b)}
  function remember(){undo.push(selection.slice());if(undo.length>50)undo.shift()}
  function markDirty(){if(current?.mapSelected){++RUN;current=null;el("results").hidden=true;el("quote").hidden=true;register(null);relock();document.body.classList.remove("has-results");const u=new URL(location.href);for(const k of ["loc","add","ids","keys","parcel","finding","area","outline"])u.searchParams.delete(k);u.hash="";safeReplace(null,"",u.toString())}}
  function update(){
    if(!started)return;
    picks.clearLayers();let acreage=null;
    if(selection.length){
      try { const g=geo(selection); acreage=g.area;
        for(const poly of g.multi){const rings=poly.map(r=>r.map(v=>{const [x,y]=g.P.i(v);return [y,x]}));L.polygon(rings,{pane:"lot-selected",color:"#ff5c54",weight:3.2,opacity:1,fillColor:"#cf343b",fillOpacity:.22,interactive:false}).addTo(picks)}
        for(const p of selection)L.polygon(ll(p),{pane:"lot-picked-lines",bubblingMouseEvents:false,className:"lot-parcel-picked",color:"#ffe0c1",weight:1.5,dashArray:"5 5",opacity:.95,fillOpacity:0,interactive:true}).on("click",e=>{L.DomEvent.stopPropagation(e.originalEvent);toggle(p);status(help())}).bindTooltip("Click to remove",{className:"lot-hover",sticky:true,direction:"top",offset:[0,-9]}).addTo(picks);
      } catch(e){issue("The selected appraisal geometry could not be combined. Remove the last parcel and try again.")}
    }
    el("lotSelection").dataset.empty=String(!selection.length);el("lotCount").textContent=selection.length?selection.length+(selection.length===1?" parcel selected":" parcels selected"):"Your selection";
    el("lotAcres").textContent=acreage===null?"Select a parcel":"≈ "+format(acreage)+" acres";
    el("lotAddress").textContent=selection.length?label(selection[0])+(selection.length>1?" + "+(selection.length-1)+" adjoining":"")+" · "+((describeCounty(selection)?describeCounty(selection)+(new Set(selection.map(p=>p.county)).size>1?" counties":" County"):"Texas")):"Click a parcel on the map or find an address.";
    el("lotClear").hidden=!selection.length;el("lotUndo").hidden=!undo.length;el("lotFit").hidden=!selection.length;el("lotGenerate").disabled=busy||acreage===null;if(!busy)el("lotGenerate").textContent=current?.mapSelected?"View Site Screen":"Generate Site Screen";
    el("lotDetailsCount").textContent=selection.length?"("+selection.length+")":"";
    const list=el("lotSelected"),other=el("lotNearby");list.replaceChildren();other.replaceChildren();
    selection.forEach(p=>button(list,p,()=>toggle(p),"Remove"));
    const candidates=nearby.filter(p=>!selection.some(q=>key(p)===key(q)));
    const c=map.getCenter();
    candidates.sort((a,b)=>bounds(a).getCenter().distanceTo(c)-bounds(b).getCenter().distanceTo(c));
    const adjacent=ambiguous?ambiguous:selection.length?candidates.filter(p=>canAdd(p)):candidates;
    el("lotNearbyLabel").textContent=ambiguous?"Choose the appraisal record":selection.length?"Adjoining parcels in view":"Nearby parcels in view";
    adjacent.slice(0,30).forEach(p=>button(other,p,()=>{if(toggle(p)){ambiguous=null;update();fit()}},ambiguous?"Choose":"Add"));
    if(!adjacent.length){const t=document.createElement("p");t.textContent="Pan or zoom in to see more parcels.";other.append(t)}
    if(adjacent.length>30){const t=document.createElement("p");t.textContent="Showing 30 nearest. Pan or zoom to narrow the list.";other.append(t)}
  }
  function canAdd(p,ps=selection){if(!ps.length)return true;try{const all=parts([...ps,p]),last=all.pop();return all.some(q=>LotGeo.adjoins(q,last))}catch(_){return false}}
  function toggle(p,{replace=false,search=false}={}){
    if(busy||!valid(p))return false;
    if(!search){ambiguous=null;++findRevision;el("go").disabled=false;el("go").querySelector("span").textContent="Find"}
    if(replace){remember();selection=[p];markDirty();issue("");update();return true}
    const i=selection.findIndex(q=>key(q)===key(p));
    if(i>=0){const next=selection.filter((_,j)=>j!==i);if(next.length>1&&!LotGeo.connected(parts(next))){issue("Removing this parcel would split the selection. Remove the outer parcels first.");return false}remember();selection=next}
    else{if(selection.length>=LotGeo.LIMIT){issue("25 appraisal parcels is the current limit.");return false}
      if(!canAdd(p)){issue("This parcel does not share enough mapped edge with the selection.",p);return false}remember();selection=[...selection,p]}
    markDirty();issue("");update();return true;
  }
  function fit(ps=selection,animate=true){if(!ps.length)return;map.invalidateSize({pan:false});const b=L.latLngBounds(ps.flatMap(p=>flat(p).map(([x,y])=>[y,x])));const phone=matchMedia("(max-width:700px)").matches, size=map.getSize();map.fitBounds(b,{paddingTopLeft:phone?[16,16]:[Math.min(300,size.x*.22),Math.min(288,size.y*.35)],paddingBottomRight:phone?[70,16]:[Math.min(310,size.x*.22),42],maxZoom:19,animate:animate&&!motion()})}
  async function identify(geom,type,extent,signal){
    const s=new URLSearchParams({geometry:geom,geometryType:type,sr:"4326",layers:"all:0",tolerance:"0",mapExtent:extent,imageDisplay:"800,800,96",returnGeometry:"true",maxAllowableOffset:"0",f:"json"});
    const controller=new AbortController(),abort=()=>controller.abort();if(signal)signal.addEventListener("abort",abort,{once:true});
    const t=setTimeout(abort,12000);try{const res=await fetch(CONFIG.parcels+"/identify?"+s,{signal:controller.signal,cache:"no-store",referrerPolicy:"no-referrer"});if(!res.ok)throw Error("Parcel service unavailable");const j=await res.json();if(j.error)throw Error("Parcel service unavailable");return j}finally{clearTimeout(t);signal?.removeEventListener("abort",abort)}
  }
  // Viewport data is never written to CacheStorage. The response includes appraisal ownership;
  // only normalized records are retained in memory, and owner names never render in this map.
  const normalized=j=>dedupeParcels((j.results||[]).map(normParcel).filter(valid));
  async function at(p){const d=.002,extent=[p.lng-d,p.lat-d,p.lng+d,p.lat+d].join(",");
    const j=await identify(p.lng+","+p.lat,"esriGeometryPoint",extent);
    if(LotGeo.capped(j))throw Error("Parcel lookup incomplete");return normalized(j).filter(q=>inRings(p.lng,p.lat,q.ringsLL));
  }
  function choose(hits,p){if(!hits.length)return null;return hits.length===1?hits[0]:null}
  async function exactClick(p){if(busy)return;const token=++findRevision;status("Checking the parcel at this point…");try{const hits=await at(p);if(token!==findRevision)return;if(hits.length>1){ambiguous=hits;update();el("lotDetails").open=true;issue("More than one appraisal record covers that point. Choose the intended parcel from the list.");return}const a=choose(hits);if(a){toggle(a,{search:true});status(help())}else{status(help());issue("No appraisal parcel at this point. Zoom in and select an outlined parcel.")}}catch(_){issue("Parcel lookup did not complete. Try again.");status("Parcel map unavailable.",true)}}
  function removeRaster(){if(raster){map.removeLayer(raster);raster=null}}
  const lineRenderer=JSON.stringify([{id:0,source:{type:"mapLayer",mapLayerId:0},drawingInfo:{renderer:{type:"simple",symbol:{type:"esriSFS",style:"esriSFSNull",outline:{type:"esriSLS",style:"esriSLSSolid",color:[255,246,228,210],width:1}}}}}]);
  function fallback(b,seq){removeRaster();const size=map.getSize(),p=new URLSearchParams({bbox:b.toBBoxString(),bboxSR:"4326",imageSR:"3857",size:Math.min(1800,size.x)+","+Math.min(1200,size.y),format:"png32",transparent:"true",dynamicLayers:lineRenderer,f:"image"});
    raster=L.imageOverlay(CONFIG.parcels+"/export?"+p,b,{pane:"lot-lines",interactive:false,opacity:.87}).on("load",()=>{if(seq===revision)status(help())}).on("error",()=>{if(seq===revision)status("Parcel map unavailable. Retry.",true)}).addTo(map);
  }
  async function refresh(force=false){
    const seq=++revision;ctl?.abort();ctl=new AbortController();
    const z=map.getZoom(),b=map.getBounds(),phone=matchMedia("(max-width:700px)").matches;
    if(!force&&loaded&&loaded.z===z&&loaded.bounds.contains(b)&&loaded.complete)return;
    vectors.clearLayers();removeRaster();nearby=[];loaded=null;update();
    if(z<15){status("Zoom in to see appraisal parcels.");return}
    if(z<(phone?16:17)){status("Loading parcel outlines…");fallback(b,seq);return}
    const ext=b.pad(.12);status("Loading appraisal parcels…");
    try{const j=await identify(ext.toBBoxString(),"esriGeometryEnvelope",ext.toBBoxString(),ctl.signal);if(seq!==revision)return;
      if(LotGeo.capped(j)){fallback(b,seq);status("Dense area: tap an outline, or zoom in for the parcel list.");return}
      nearby=normalized(j);for(const p of nearby){L.polygon(ll(p),{pane:"lot-lines",bubblingMouseEvents:false,className:"lot-parcel",color:"#fff0d8",weight:1.35,opacity:.91,fillColor:"#fff0d8",fillOpacity:.001}).on("mouseover",function(){this.setStyle({color:"#ffd486",fillColor:"#ffca75",fillOpacity:.23,weight:2.7});this.bringToFront()}).on("mouseout",function(){this.setStyle({color:"#fff0d8",fillColor:"#fff0d8",fillOpacity:.001,weight:1.35})}).on("click",e=>{L.DomEvent.stopPropagation(e.originalEvent);toggle(p);status(help())}).bindTooltip("Click to select",{className:"lot-hover",sticky:true,direction:"top",offset:[0,-9]}).addTo(vectors)}
      loaded={z,bounds:ext,complete:true};status(nearby.length?help():"No appraisal parcels returned for this view. Pan or zoom.");update();
    }catch(e){if(seq!==revision||e.name==="AbortError")return;status("The parcel map is not answering. Retry.",true)}
  }
  async function drawAerial(){
    const seq=++aerialSeq,b=map.getBounds(),size=map.getSize(),scale=Math.min(1,1600/Math.max(size.x,size.y));aerialCtl?.abort();aerialCtl=new AbortController();const ctl=aerialCtl;
    const q=new URLSearchParams({bbox:b.toBBoxString(),bboxSR:"4326",imageSR:"3857",size:Math.round(size.x*scale)+","+Math.round(size.y*scale),format:"jpg",f:"image"});
    el("lotImageStatus").hidden=false;el("lotImageStatus").textContent="Loading aerial imagery…";const timeout=setTimeout(()=>ctl.abort(),14000);
    try{const res=await fetch(CONFIG.imagery+"?"+q,{signal:ctl.signal,referrerPolicy:"no-referrer"});if(!res.ok||!res.headers.get("content-type")?.includes("image"))throw Error("Aerial unavailable");const blob=await res.blob();if(seq!==aerialSeq)return;const url=URL.createObjectURL(blob);
      const layer=L.imageOverlay(url,b,{pane:"lot-aerial",interactive:false,opacity:0});
      layer.on("load",()=>{if(seq!==aerialSeq){map.removeLayer(layer);URL.revokeObjectURL(url);return}if(aerial)map.removeLayer(aerial);if(aerialURL)URL.revokeObjectURL(aerialURL);aerial=layer;aerialURL=url;layer.setOpacity(1);el("lotImageStatus").hidden=true;
        if(!roadLabels)roadLabels=L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}",{maxZoom:19,maxNativeZoom:19,pane:"lot-road-labels",keepBuffer:0,updateWhenIdle:true,opacity:.8,attribution:"Road labels © Esri"}).addTo(map)
      }).on("error",()=>{map.removeLayer(layer);URL.revokeObjectURL(url);if(seq===aerialSeq){el("lotImageStatus").hidden=false;el("lotImageStatus").textContent="Aerial image unavailable; appraisal outlines may still be visible."}}).addTo(map)
    }catch(_){if(seq===aerialSeq){el("lotImageStatus").hidden=false;el("lotImageStatus").textContent="Aerial image unavailable; appraisal outlines may still be visible."}}finally{clearTimeout(timeout)}
  }
  function queue(){clearTimeout(timer);timer=setTimeout(()=>{if(mode==="map"){refresh();drawAerial()}},200)}
  async function find(raw){if(busy)return;const token=++findRevision;el("go").disabled=true;el("go").querySelector("span").textContent="Finding…";ambiguous=null;note(null);issue("");
    try{const p=await parseLocation(raw);if(token!==findRevision)return;if(!inTexas(p))throw Error("Enter a location in Texas.");
      if(p.cityMismatch){map.setView([p.lat,p.lng],18,{animate:!motion()});issue("The returned city differs from the address entered. Check the location and choose the intended parcel.");return}
      map.setView([p.lat,p.lng],18,{animate:!motion()});
      const hits=await at(p);if(token!==findRevision)return;
      const exactAddress=p.kind==="Address"&&p.askNum?hits.filter(h=>situsMatches(h.situs,p)):hits;
      if(exactAddress.length>1){ambiguous=exactAddress;update();el("lotDetails").open=true;issue("Several appraisal records match this address. Select the intended parcel from the list.");return}
      let match=choose(exactAddress);
      if(p.kind==="Address"&&p.askNum&&(!match||!situsMatches(match.situs,p))){try{const a=await parcelByAddress(p,p);if(a&&valid(a))match=a;else match=null}catch(_){match=null}}
      if(token!==findRevision)return;
      if(hits.length>1&&p.kind!=="Address"){ambiguous=hits;update();el("lotDetails").open=true;issue("Several appraisal records match the point. Choose the intended parcel from the list.");return}
      if(!match){issue("No confirmed appraisal match. Select the intended outlined parcel.");return}
      if(selection.some(q=>key(q)===key(match))){fit([match]);return}
      if(toggle(match,{search:true}))fit(selection);
    }catch(e){if(token===findRevision)note(e.message||"Location lookup failed.",true)}
    finally{if(token===findRevision){el("go").disabled=false;el("go").querySelector("span").textContent="Find"}}
  }
  function setBusy(v){busy=v;el("lotGenerate").textContent=v?"Reading public records…":"Generate Site Screen";el("lotGenerate").setAttribute("aria-busy",String(v));el("go").disabled=v;update()}
  async function generate(ps=selection){if(busy||!ps.length)return null;if(current?.mapSelected&&current.parcels.length===ps.length&&current.parcels.every((p,i)=>key(p)===key(ps[i]))){showReport();el("results").hidden=false;return current}setBusy(true);try{return await screenParcels(ps)}catch(e){issue("The screen could not be generated. Check the parcel selection and retry.");return null}finally{setBusy(false)}}
  const core=["flood","wet","water","soils","terrain","power","juris","road"];
  function updateReadiness(s){const p=el("lotReadiness"), mapSite=!!s?.mapSelected,pending=mapSite?core.filter(k=>!s.layers[k]||s.layers[k].status==="wait").length:0,partial=mapSite?core.filter(k=>s.layers[k]&&s.layers[k].status!=="ok"&&s.layers[k].status!=="wait").length:0,ready=mapSite&&!!s._settled&&!pending;
    p.hidden=!mapSite;p.textContent=mapSite?(pending?`Reading public records · ${core.length-pending}/${core.length} layers checked. Keep exploring the sheet while we finish.`:partial?`Screen ready · ${partial} of ${core.length} layers unavailable or unmapped. The packet identifies each one.`:"Screen ready · all 8 public-map layer checks returned."):"";
    el("lotQuickData").disabled=!ready;el("lotData").disabled=!ready;for(const id of ["btnStagePdf","btnPacket"]){const b=el(id);if(mapSite&&pending)b.setAttribute("aria-disabled","true");else b.removeAttribute("aria-disabled")}
  }
  function downloadData(){const s=current;if(!s?.mapSelected||!s._settled||core.some(k=>!s.layers[k]||s.layers[k].status==="wait"))return;const L=s.layers;const state=k=>L[k]?.status||"not_read",value=(k,fn)=>state(k)==="ok"?(fn(L[k])??null):null;const payload={schema:"asc.site-screen/1",kind:"preliminary_public_record_screen",not_a_survey:true,core_checks_completed:true,all_sources_returned:core.every(k=>state(k)==="ok"),prepared_at:s.preparedAt,exported_at:new Date().toISOString(),area_acres_approx:s.acres,geometry:{type:"MultiPolygon",coordinates:s.unionOutline.map(poly=>poly.map(r=>r.map(s.P.i)))},parcels:s.parcels.map(p=>({appraisal_id:p.propId||null,object_id:p.oid,county:p.county,tax_year:p.taxYear,source:p.source})),link:shareURL(s),layers:{flood:{status:state("flood"),source:"FEMA NFHL",mapped_share:value("flood",x=>x.shareSFHA),coverage:value("flood",x=>x.cover),undetermined:value("flood",x=>floodUncertain(x)),effective_date:value("flood",x=>x.firm?.eff||null)},wetlands:{status:state("wet"),source:"USFWS NWI",mapped_share:value("wet",x=>x.share)},terrain:{status:state("terrain"),source:"USGS 3DEP",relief_ft_approx:value("terrain",x=>x.relief),mean_slope_pct_approx:value("terrain",x=>x.meanSlope)},roads:{status:state("road"),source:"Public road inventory",nearby_mapped_centerline:value("road",x=>x.touches),legal_access_verified:false},streams:{status:state("water"),source:"USGS hydrography",mapped_crossing:value("water",x=>x.crossing),mapped_names:value("water",x=>x.names)},soils:{status:state("soils"),source:"USDA NRCS",coverage:"public soil mapping; not geotechnical",map_units:value("soils",x=>(x.units||[]).map(u=>({name:u.name||u.muname||null,mapped_share:u.share??null})))},power:{status:state("power"),source:"HIFLD",nearest_mapped_distance_ft:value("power",x=>x.nearest?.d),voltage_kv:value("power",x=>x.nearest?.kv)},jurisdiction:{status:state("juris"),source:"TxGIO",coverage:"point/context only",mapped_city_at_reference_point:value("juris",x=>x.name)}},limitations:["WGS84 public-map geometry, approximate","Appraisal mapping, not a legal boundary","No field measurements","No determination of access, buildability, capacity or jurisdiction over the entire tract","Public sources may be incomplete or outdated"]};for(const [k,v] of Object.entries(payload.layers)){const sourceKey={wetlands:"wet",streams:"water",jurisdiction:"juris",roads:"road"}[k]||k;v.read_at=L[sourceKey]?.read_at||null}const blob=new Blob([JSON.stringify(payload,null,2)],{type:"application/json"}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="asc-site-screen-"+screenNo(s)+".json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
  function register(s){updateReadiness(s);const rows=el("lotPrintRows"),sec=el("lotPrint");rows.replaceChildren();sec.hidden=!s||s.sample||s.pin||s.sketch||!s.parcels?.length;if(sec.hidden)return;
    el("lotPrintMeta").textContent=s.title+" · "+s.parcels.length+" mapped parcel"+(s.parcels.length===1?"":"s")+" · combined ≈ "+format(s.acres)+" acres";
    const P=s.P;
    for(const p of s.parcels){const tr=document.createElement("tr");for(const value of [p.propId||String(p.oid),titleCase(p.county)||"Not listed",p.situs||"No situs address listed",p.legal||"Not listed",format(LotGeo.area(LotGeo.union([p.ringsLL.map(r=>r.map(P.f))]))/SQFT_AC)]){const td=document.createElement("td");td.textContent=value;tr.append(td)}rows.append(tr)}
  }
  function onSite(s){if(!started)return;register(s);showReport();if(s.sample||s.pin||s.sketch)return;selection=s.parcels.slice();issue("");update()}
  async function fromLink(q){
    if(!q.get("loc")||q.get("loc").startsWith("sample:")||q.get("area")==="pin")return false;
    const expected=(q.get("ids")||q.get("parcel")||"").split(",").filter(Boolean), identities=(q.get("keys")||"").split(";").filter(Boolean);
    if(!expected.length){if(q.get("add")){note("This older link does not identify every parcel. No partial screen was generated.");return true}await find(q.get("loc"));issue("This older link does not identify an exact parcel. Check the highlighted selection and generate a new screen.");return true}
    const parsePoint=t=>t.split(",").map(Number), pts=[q.get("loc"),...(q.get("add")||"").split(";").filter(Boolean)].map(parsePoint);
    if(pts.length!==expected.length||(identities.length&&identities.length!==expected.length)||pts.length>LotGeo.LIMIT||pts.some(p=>p.length!==2||p.some(n=>!Number.isFinite(n)))){note("This shared parcel selection is incomplete. No partial screen was generated.");return true}
    current=null;++RUN;el("results").hidden=true;register(null);setBusy(true);try{const result=await Promise.all(pts.map(([lat,lng])=>at({lat,lng})));
      const ps=result.map((hits,i)=>hits.find(p=>String(p.oid)===expected[i]&&(!identities.length||encodeURIComponent(String(p.county||"").toUpperCase()+"|"+String(p.propId||""))===identities[i])));if(ps.some(p=>!p)||!LotGeo.connected(parts(ps)))throw Error("not restored");
      selection=ps;el("loc").value=label(ps[0]);fit(ps);if(typeof paperFromLink==="function")paperFromLink(q);const restored=await screenParcels(ps,{replace:true});if(restored&&q.get("finding")){const u=new URL(shareURL(restored));u.searchParams.set("finding",q.get("finding"));u.hash="site-brief";safeReplace(null,"",u.toString())}
    }catch(_){current=null;el("results").hidden=true;note("The exact parcels in this link could not be restored. No partial results were generated. Try the original link again.",true)}
    finally{setBusy(false)}return true
  }
  function init(){if(started)return;started=true;
    map=L.map("lotMap",{zoomControl:false,preferCanvas:true,minZoom:6,maxZoom:19,scrollWheelZoom:true,keyboard:true, maxBounds:[[24,-107],[37,-92]],maxBoundsViscosity:.8}).setView([32.7948,-96.8215],18);
    L.control.zoom({position:"topright"}).addTo(map);const tools=document.querySelector(".lot-tools");map.getContainer().append(tools);L.DomEvent.disableClickPropagation(tools);L.DomEvent.disableScrollPropagation(tools);
    map.attributionControl.addAttribution("Imagery © Esri, Maxar, Earthstar Geographics · Appraisal parcels: TxGIO");
    map.createPane("lot-aerial").style.zIndex=205;map.createPane("lot-road-labels").style.zIndex=210;map.createPane("lot-lines").style.zIndex=410;map.createPane("lot-selected").style.zIndex=430;map.createPane("lot-picked-lines").style.zIndex=420;map.getPane("lot-selected").style.pointerEvents="none";
    vectors=L.layerGroup().addTo(map);picks=L.layerGroup().addTo(map);
    map.on("moveend zoomend",()=>{if(mode==="map")queue()});let resizeTimer;window.addEventListener("resize",()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>{if(mode==="map"){map.invalidateSize({pan:false,animate:false});queue()}},180)});map.on("click",e=>exactClick(e.latlng));
    if(typeof ResizeObserver!=="undefined"){let sizeKey="";new ResizeObserver(entries=>{const r=entries[0].contentRect,k=Math.round(r.width)+"x"+Math.round(r.height);if(mode!=="map"||!r.width||!r.height||k===sizeKey)return;sizeKey=k;clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>{if(mode==="map"){map.invalidateSize({pan:true,animate:false,debounceMoveend:true});queue()}},100)}).observe(el("lotMap"))}
    el("lotMore").addEventListener("click",toggleExtras);el("lotBack").addEventListener("click",()=>showMap());
    document.querySelector(".nav a[href=\"#console\"]")?.addEventListener("click",e=>{e.preventDefault();showMap({focus:true})});
    document.addEventListener("click",e=>{const a=e.target.closest("a[href=\"#shortlist\"],a[href=\"#quote\"]");if(a&&mode==="map")showAux()},true);
    el("lotData").addEventListener("click",downloadData);el("lotQuickData").addEventListener("click",downloadData);
    el("lotRetry").addEventListener("click",()=>refresh(true));el("lotFit").addEventListener("click",()=>fit());
    el("lotClear").addEventListener("click",()=>{if(busy)return;remember();selection=[];markDirty();issue("");update()});
    el("lotUndo").addEventListener("click",()=>{if(busy||!undo.length)return;selection=undo.pop();markDirty();issue("");update();if(selection.length)fit()});
    el("lotReplace").addEventListener("click",()=>{if(pending){const p=pending;toggle(p,{replace:true});fit()}});
    el("lotGenerate").addEventListener("click",()=>generate());el("lotChange").addEventListener("click",()=>showMap());
    el("lotLocate").addEventListener("click",()=>navigator.geolocation?.getCurrentPosition(p=>{map.setView([p.coords.latitude,p.coords.longitude],17);status("Location centered. Select an appraisal parcel.")},()=>status("Location not available. Search by address."),{timeout:10000}));
    viewMode("map");update();requestAnimationFrame(()=>{map.invalidateSize({pan:false,animate:false});refresh(true);drawAerial()});
  }
  return {init,find,generate,onSite,fromLink,register,updateReadiness,showMap,showAux,toggleFromSheet(p){if(toggle(p))generate();}};
})();

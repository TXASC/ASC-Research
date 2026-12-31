/* Map is a selection interface; the existing screening engine owns every finding. */
"use strict";
window.LotMap=(()=>{
  const el=id=>document.getElementById(id), motion=()=>matchMedia("(prefers-reduced-motion: reduce)").matches,
    label=p=>p.situs||("Appraisal ID "+(p.propId||p.oid)), key=p=>[String(p.county||"").toUpperCase(),String(p.propId||""),String(p.oid),...(p.piece?[p.piece]:[])].join("|");
  let map, vectors, picks, raster, aerial, state, far=false, loaded, timer, ctl, revision=0, findRevision=0, selection=[], undo=[], nearby=[], ambiguous=null, pin=null, pinNear=null, tracedKey="", leftURL=null, outline, pending, busy=false, started=false;
  const ll=p=>p.ringsLL.map(r=>r.map(([x,y])=>[y,x])), flat=p=>p.ringsLL.flat(),
    bounds=p=>L.latLngBounds(flat(p).map(([x,y])=>[y,x])),
    projection=ps=>{const r=ps.flatMap(p=>p.ringsLL).filter(r=>r.length);return proj(r.length?centroidLL(r):{lat:32.78,lng:-96.8})},
    parts=ps=>{const P=projection(ps);return ps.map(p=>p.ringsLL.map(r=>r.map(P.f)))};
  const valid=p=>realParcel(p)&&p.oid!=null&&p.ringsLL.every(r=>r.length>=4&&r.every(v=>v.length>=2&&Number.isFinite(v[0])&&Number.isFinite(v[1])));
  const format=n=>acTxt(n);
  function geo(ps){const P=projection(ps),multi=LotGeo.union(ps.map(p=>p.ringsLL.map(r=>r.map(P.f))));return {P,multi,area:LotGeo.area(multi)/SQFT_AC}}
  // NEAR is where lot lines start to show. From there a tap picks the lot under it, or says the lots are too small; it never moves the map in instead.
  const NEAR=14;let closerTo=null;
  function status(s,retry=false,spot=null){closerTo=spot;el("lotStatus").textContent=s;el("lotHint").dataset.quiet=String(!retry&&!spot&&s===help()&&(!far||map.getZoom()<9));el("lotRetry").hidden=!retry;el("lotCloser").hidden=!spot}
  const touch=()=>matchMedia("(pointer:coarse)").matches;
  const help=()=>far?(touch()?"Zoom in to see lot lines":"Search, or click the map to zoom in"):touch()?"Tap a parcel to select · drag to move":"Click a parcel to select · drag to pan · scroll to zoom";
  let mode="map";
  function viewMode(next){mode=next;if(next==="map"&&typeof pauseReviewModel==="function")pauseReviewModel();const browse=next==="map";document.documentElement.classList.toggle("lot-browse",browse);document.body.classList.toggle("lot-browse",browse);document.body.classList.toggle("lot-report",!browse);el("lotBack").hidden=browse||!!current;
    if(browse){toggleExtras(false);requestAnimationFrame(()=>{window.scrollTo({top:window.LotOpen?.rise?.()||0,behavior:"instant"});map?.invalidateSize({pan:false,animate:false})})}
    else{toggleExtras(false);window.scrollTo({top:0,behavior:"instant"})}}
  function showMap({fresh=false,focus=false}={}){if(fresh){remember();selection=[];markDirty();clearPin();clearChoices();note(null);issue("");el("loc").value="";update()}viewMode("map");if(focus)requestAnimationFrame(()=>{el("loc").focus({preventScroll:true});el("loc").select()})}
  function showReport(){viewMode("report");el("lotBack").hidden=!!current;if(current)updateReadiness(current);if(VIEW==="model"&&typeof drawModel==="function")drawModel()}
  function showAux(){viewMode("aux");el("lotBack").hidden=false;}
  function toggleExtras(v){const b=el("lotExtras");v=typeof v==="boolean"?v:!b.classList.contains("lot-extras-open");b.classList.toggle("lot-extras-open",v);el("lotMore").setAttribute("aria-expanded",String(v));window.LotPhone?.menu(v)}
  function issue(s,p=null,action="Start a new selection here"){pending=p;el("lotIssue").hidden=!s;el("lotIssueText").textContent=s||"";el("lotReplace").hidden=!p;el("lotReplace").textContent=action}
  // The searched point stays on the map, so a street address always shows where it landed.
  function clearPin(){if(pin)map.removeLayer(pin);pin=null;pinNear=null}
  function dropPin(p,text){clearPin();
    pin=L.marker([p.lat,p.lng],{interactive:false,keyboard:false,zIndexOffset:500,icon:L.divIcon({className:"lot-pin",iconSize:[30,40],iconAnchor:[15,38],
      html:'<svg viewBox="0 0 30 40" aria-hidden="true"><path d="M15 38C15 38 28 23.5 28 14.5A13 13 0 0 0 2 14.5C2 23.5 15 38 15 38Z"/><circle cx="15" cy="14.5" r="5"/></svg>'})})
      .bindTooltip(esc(text),{permanent:true,direction:"top",offset:[0,-38],className:"lot-pin-label"}).addTo(map)}
  // feet from the pin to the nearest line of a lot; 0 when the pin is on it
  function pinFeet(p,parcel){if(inRings(p.lng,p.lat,parcel.ringsLL))return 0;const P=proj({lat:p.lat,lng:p.lng});let best=Infinity;
    for(const ring of parcel.ringsLL){const r=ring.map(P.f);for(let i=0;i<r.length-1;i++){const [x,y]=r[i],dx=r[i+1][0]-x,dy=r[i+1][1]-y,q=dx*dx+dy*dy,t=q?Math.max(0,Math.min(1,-(x*dx+y*dy)/q)):0;best=Math.min(best,Math.hypot(x+t*dx,y+t*dy))}}
    return best}
  function describeCounty(ps){return [...new Set(ps.map(p=>titleCase(p.county)).filter(Boolean))].join(" / ")}
  function button(parent,p,action,text,extra=""){const b=document.createElement("button");b.type="button";const span=document.createElement("span");let acres;try{acres=format(geo([p]).area)+" ac ±"}catch(_){acres="area unavailable"}span.textContent=label(p)+" · "+acres+(extra?" · "+extra:"");const a=document.createElement("span");a.textContent=text;b.append(span,a);b.setAttribute("aria-label",text+" "+label(p));b.addEventListener("click",action);parent.append(b)}
  function remember(){undo.push(selection.slice());if(undo.length>50)undo.shift()}
  function markDirty(){if(current?.mapSelected){++RUN;if(typeof disposeReviewImages==="function")disposeReviewImages(current);current=null;el("results").hidden=true;el("quote").hidden=true;register(null);relock();document.body.classList.remove("has-results");if(/[?&](ids|parcel)=/.test(location.search))leftURL=location.href;const u=new URL(location.href);for(const k of ["loc","add","ids","keys","parcel","finding","area","outline"])u.searchParams.delete(k);u.hash="";safeReplace(null,"",u.toString())}}
  function update(){
    if(!started)return;
    picks.clearLayers();let acreage=null;
    if(!selection.length)tracedKey="";
    if(selection.length){
      try { const g=geo(selection); acreage=g.area;
        const k=selection.map(key).join(";"),fresh=k!==tracedKey;tracedKey=k;
        for(const poly of g.multi){const rings=poly.map(r=>r.map(v=>{const [x,y]=g.P.i(v);return [y,x]}));L.polygon(rings,{pane:"lot-selected",renderer:outline,className:fresh?"lot-outline lot-trace":"lot-outline",color:"#ff5c54",weight:3.2,opacity:1,fillColor:"#cf343b",fillOpacity:.22,interactive:false}).addTo(picks).getElement()?.setAttribute("pathLength","1")}
        for(const p of selection){const lot=L.polygon(ll(p),{pane:"lot-picked-lines",bubblingMouseEvents:false,className:"lot-parcel-picked",color:"#ffe0c1",weight:1.5,dashArray:"5 5",opacity:.95,fillOpacity:0,interactive:true}).on("click",e=>{L.DomEvent.stopPropagation(e.originalEvent);toggle(p);status(help())}).addTo(picks);if(!touch())lot.bindTooltip("Click to remove",{className:"lot-hover",sticky:true,direction:"top",offset:[0,-9]})}
      } catch(e){issue("The selected appraisal geometry could not be combined. Remove the last parcel and try again.")}
    }
    if(!busy&&typeof readAhead==="function"&&!(current?.mapSelected&&selection.length===current.parcels.length&&selection.every((p,i)=>key(p)===key(current.parcels[i]))))readAhead(acreage===null?[]:selection);
    el("lotSelection").dataset.empty=String(!selection.length);el("lotCount").textContent=selection.length?selection.length+(selection.length===1?" parcel selected":" parcels selected"):"Your selection";
    el("lotAcres").textContent=acreage===null?(touch()||far?"Find a lot to start":"Select a parcel"):"≈ "+format(acreage)+" acres";
    el("lotAddress").textContent=selection.length?label(selection[0])+(selection.length>1?" + "+(selection.length-1)+" adjoining":"")+" · "+((describeCounty(selection)?describeCounty(selection)+(new Set(selection.map(p=>p.county)).size>1?" counties":" County"):"Texas"))+(selection.length===1&&selection[0].pieces?". "+pieceNote(selection[0])+".":""):touch()?"Adams Surveying Company: free flood, ground and access check for Texas land.":far?"Search an address, or click the map to zoom in.":"Click a parcel on the map or find an address.";
    el("lotClear").hidden=!selection.length;el("lotUndo").hidden=!undo.length;el("lotFit").hidden=!selection.length;el("lotGenerate").disabled=busy||acreage===null;if(!busy)el("lotGenerate").textContent=current?.mapSelected?"View Site Screen":"Generate Site Screen";
    el("lotDetailsCount").textContent=selection.length?"("+selection.length+")":"";
    const list=el("lotSelected"),other=el("lotNearby");list.replaceChildren();other.replaceChildren();
    selection.forEach(p=>button(list,p,()=>toggle(p),"Remove"));
    const candidates=nearby.filter(p=>!selection.some(q=>key(p)===key(q)));
    const c=middle();
    candidates.sort((a,b)=>bounds(a).getCenter().distanceTo(c)-bounds(b).getCenter().distanceTo(c));
    const adjacent=ambiguous?ambiguous:pinNear?pinNear.map(x=>x.p):selection.length?candidates.filter(p=>canAdd(p)):candidates;
    el("lotNearbyLabel").textContent=ambiguous?"Choose the appraisal record":pinNear?"Closest to your pin":selection.length?"Adjoining parcels in view":"Nearby parcels in view";
    adjacent.slice(0,30).forEach(p=>button(other,p,()=>{if(toggle(p)){ambiguous=null;pinNear=null;update();fit()}},ambiguous?"Choose":pinNear?"Select":"Add",pinNear?(d=>d<1?"at your pin":"about "+fmt(Math.max(1,Math.round(d)),0)+" ft")(pinNear.find(x=>x.p===p).ft):""));
    if(!adjacent.length){const t=document.createElement("p");t.textContent="Pan or zoom in to see more parcels.";other.append(t)}
    if(adjacent.length>30){const t=document.createElement("p");t.textContent="Showing 30 nearest. Pan or zoom to narrow the list.";other.append(t)}
  }
  function canAdd(p,ps=selection){if(!ps.length)return true;try{const all=parts([...ps,p]),last=all.pop();return all.some(q=>LotGeo.adjoins(q,last))}catch(_){return false}}
  function toggle(p,{replace=false,search=false}={}){
    if(busy||!valid(p))return false;
    if(!search){ambiguous=null;pinNear=null;++findRevision;el("go").disabled=false;el("go").querySelector("span").textContent="Find"}
    if(replace){remember();selection=[p];markDirty();issue("");update();return true}
    const i=selection.findIndex(q=>key(q)===key(p));
    if(i>=0){const next=selection.filter((_,j)=>j!==i);if(next.length>1&&!LotGeo.connected(parts(next))){issue("Taking that lot out would split the selection. Remove the outside lots first.");return false}remember();selection=next}
    else{if(selection.length>=LotGeo.LIMIT){issue("25 lots is the limit for one screen.");return false}
      if(!canAdd(p)){issue("That lot doesn't touch your selection. Lots have to share a line to be screened together.",p);return false}remember();selection=[...selection,p]}
    markDirty();issue("");update();return true;
  }
  // On a phone the search bar and the drawer float over the map. These are the pixels they cover, so lots land in the open part.
  const covered=()=>window.LotPhone?.covered(el("lotMap"))||null;
  function fit(ps=selection,animate=true){if(!ps.length)return;map.invalidateSize({pan:false});const b=L.latLngBounds(ps.flatMap(p=>flat(p).map(([x,y])=>[y,x])));const c=covered(),size=map.getSize();map.fitBounds(b,{paddingTopLeft:c?[56,c.top+(pin?62:40)]:[Math.min(300,size.x*.22),Math.min(288,size.y*.35)],paddingBottomRight:c?[56+c.right,c.bottom+40]:[Math.min(310,size.x*.22),42],maxZoom:c?18:19,animate:animate&&!motion()})}
  function center(p,z){const c=covered();let at=L.latLng(p.lat,p.lng);if(c){const v=map.project(at,z);v.x+=c.right/2;v.y+=(c.bottom-c.top)/2;at=map.unproject(v,z)}map.setView(at,z,{animate:!motion()})}
  function middle(){const c=covered(),s=map.getSize();return c?map.containerPointToLatLng([(s.x-c.right)/2,(c.top+s.y-c.bottom)/2]):map.getCenter()}
  // a tapped lot that ends up behind the drawer slides back into view
  function reveal(p){const c=covered();if(c&&selection.some(q=>key(q)===key(p)))map.panInside(bounds(p).getCenter(),{paddingTopLeft:[30,c.top+30],paddingBottomRight:[70+c.right,c.bottom+30],animate:!motion()})}
  async function identify(geom,type,extent,signal){
    const s=new URLSearchParams({geometry:geom,geometryType:type,sr:"4326",layers:"all:0",tolerance:"0",mapExtent:extent,imageDisplay:"800,800,96",returnGeometry:"true",maxAllowableOffset:"0",f:"json"});
    const controller=new AbortController(),abort=()=>controller.abort();if(signal)signal.addEventListener("abort",abort,{once:true});
    const t=setTimeout(abort,12000);try{const res=await fetch(CONFIG.parcels+"/identify?"+s,{signal:controller.signal,cache:"no-store",referrerPolicy:"no-referrer"});if(!res.ok)throw Error("Parcel service unavailable");const j=await res.json();if(j.error)throw Error("Parcel service unavailable");return j}finally{clearTimeout(t);signal?.removeEventListener("abort",abort)}
  }
  // Viewport data is never written to CacheStorage. The response includes appraisal ownership;
  // only normalized records are retained in memory, and owner names never render in this map.
  const normalized=j=>dedupeParcels((j.results||[]).map(normParcel).filter(valid)).flatMap(splitPieces);
  async function at(p,raw=false){const d=.002,extent=[p.lng-d,p.lat-d,p.lng+d,p.lat+d].join(",");
    const j=await identify(p.lng+","+p.lat,"esriGeometryPoint",extent);
    if(LotGeo.capped(j))throw Error("Parcel lookup incomplete");return (raw?(j.results||[]).map(normParcel).filter(valid).flatMap(splitPieces):normalized(j)).filter(q=>inRings(p.lng,p.lat,q.ringsLL));
  }
  async function retrying(fn,tries=3){for(let n=1;;n++){try{return await fn()}catch(e){if(n>=tries)throw e;await sleep(400*n)}}}
  async function closest(p){const d=.0018,b=[p.lng-d,p.lat-d,p.lng+d,p.lat+d].join(",");
    return normalized(await identify(b,"esriGeometryEnvelope",b)).map(q=>({p:q,ft:pinFeet(p,q)})).sort((a,b)=>a.ft-b.ft).slice(0,3)}
  function choose(hits,p){if(!hits.length)return null;return hits.length===1?hits[0]:null}
  // Too far out to see lots. A mouse click moves in on that spot, as its pointer shows. A tap says what is needed and offers
  // to do it, so the map never moves when someone meant to pick a lot.
  function moveIn(p){const z=map.getZoom();center(p,p.zoom||(z<10?12:17))}
  function closer(p){const z=map.getZoom();if(z>=NEAR)return false;if(!inTexas(p))return true;
    if(touch())status("Lot lines show closer in.",false,p);else center(p,z<10?10:z<14?14:17);return true}
  // a ring under the finger until the lot answers
  let ring=null;function mark(p){unmark();ring=L.marker([p.lat,p.lng],{interactive:false,keyboard:false,icon:L.divIcon({className:"lot-tap",iconSize:[34,34]})}).addTo(map)}
  function unmark(){if(ring)map.removeLayer(ring);ring=null}
  // the lot under the point, or on a phone the nearest one a fingertip away (a road or a gap between lots)
  async function under(p){const hits=await at(p);if(hits.length||!touch())return hits;
    const reach=18*40075016.7*3.28084*Math.cos(p.lat*Math.PI/180)/(256*Math.pow(2,map.getZoom())),near=(await closest(p))[0];return near&&near.ft<=reach?[near.p]:[]}
  // Lots narrower than a fingertip can't be told apart, so those ask to come closer first. On a phone a pick
  // never changes the zoom. With a mouse, a lot picked while still small is brought up just far enough to see its neighbors.
  function across(p,pick=Math.max){const b=bounds(p),q=map.latLngToContainerPoint(b.getNorthWest()),k=map.latLngToContainerPoint(b.getSouthEast());return Math.max(pick(k.x-q.x,k.y-q.y),1)}
  const sized=(p,want,pick)=>Math.min(18,map.getZoom()+Math.min(4,Math.log2(want/across(p,pick))));
  // The narrow side decides: a deep, thin lot is as easy to miss as a small one. From zoom 18 in, everything can be picked.
  function tooSmall(lot,p){if(!touch()||map.getZoom()>17.9||across(lot,Math.min)>=12||selection.some(q=>key(q)===key(lot)))return false;status("Lots are too small to pick here.",false,{lat:p.lat,lng:p.lng,zoom:sized(lot,26,Math.min)});return true}
  function frame(p){if(touch()||across(p)>=44)reveal(p);else center(bounds(p).getCenter(),sized(p,80))}
  async function exactClick(p){if(busy||closer(p))return;const token=++findRevision;mark(p);status("Checking the parcel at this point…");try{const hits=await under(p);if(token!==findRevision)return;unmark();if(hits.length>1){ambiguous=hits;update();el("lotDetails").open=true;issue("More than one appraisal record covers that point. Choose the intended parcel from the list.");status(help());return}const a=choose(hits);if(a&&tooSmall(a,p))return;if(a){toggle(a,{search:true});if(selection.some(q=>key(q)===key(a)))frame(a);status(help())}else{status(help());issue("No appraisal parcel at this point. "+(touch()?"Tap inside an outlined lot.":"Zoom in and select an outlined parcel."))}}catch(_){if(token!==findRevision)return;unmark();issue("Parcel lookup did not complete. Try again.");status("Parcel map unavailable.",true)}}
  function removeRaster(){if(raster){map.removeLayer(raster);raster=null}}
  const lineRenderer=JSON.stringify([{id:0,source:{type:"mapLayer",mapLayerId:0},drawingInfo:{renderer:{type:"simple",symbol:{type:"esriSFS",style:"esriSFSNull",outline:{type:"esriSLS",style:"esriSLSSolid",color:[255,246,228,210],width:1}}}}}]);
  function fallback(b,seq,wipe){const size=map.getSize(),p=new URLSearchParams({bbox:b.toBBoxString(),bboxSR:"4326",imageSR:"3857",size:Math.min(1800,size.x)+","+Math.min(1200,size.y),format:"png32",transparent:"true",dynamicLayers:lineRenderer,f:"image"});
    const old=raster,next=raster=L.imageOverlay(CONFIG.parcels+"/export?"+p,b,{pane:"lot-lines",interactive:false,opacity:map.getZoom()<15?.6:.87}).on("load",()=>{if(old)map.removeLayer(old);if(seq===revision){raster=null;wipe();raster=next;update();status(help())}}).on("error",()=>{if(old)map.removeLayer(old);if(seq===revision)status("Parcel map unavailable. Retry.",true)}).addTo(map);
  }
  async function refresh(force=false){
    const seq=++revision;ctl?.abort();ctl=new AbortController();
    const z=map.getZoom(),b=map.getBounds(),phone=matchMedia("(max-width:760px)").matches;
    if(!force&&loaded&&loaded.z<=z&&loaded.bounds.contains(b)&&loaded.complete)return;
    // The lines already drawn stay up until the new ones arrive, so a pan or zoom never empties the map.
    const wipe=()=>{vectors.clearLayers();removeRaster();nearby=[];loaded=null};
    if(z<NEAR){wipe();update();status(help());return}
    if(z<(phone?16:17)){status("Loading parcel outlines…");fallback(b,seq,wipe);return}
    const ext=b.pad(z>17?.3:.12);status("Loading appraisal parcels…");
    try{const j=await identify(ext.toBBoxString(),"esriGeometryEnvelope",ext.toBBoxString(),ctl.signal);if(seq!==revision)return;
      if(LotGeo.capped(j)){fallback(b,seq,wipe);status("Dense area: tap an outline, or zoom in for the parcel list.");return}
      const found=normalized(j);wipe();nearby=found;for(const p of nearby){const lot=L.polygon(ll(p),{pane:"lot-lines",bubblingMouseEvents:false,className:"lot-parcel",color:"#fff0d8",weight:1.35,opacity:.91,fillColor:"#fff0d8",fillOpacity:.001}).on("click",e=>{L.DomEvent.stopPropagation(e.originalEvent);if(tooSmall(p,e.latlng))return;toggle(p);reveal(p);status(help())}).addTo(vectors);if(!touch())lot.on("mouseover",function(){this.setStyle({color:"#ffd486",fillColor:"#ffca75",fillOpacity:.23,weight:2.7});this.bringToFront()}).on("mouseout",function(){this.setStyle({color:"#fff0d8",fillColor:"#fff0d8",fillOpacity:.001,weight:1.35})}).bindTooltip("Click to select",{className:"lot-hover",sticky:true,direction:"top",offset:[0,-9]})}
      loaded={z,bounds:ext,complete:true};status(nearby.length?help():"No appraisal parcels returned for this view. Pan or zoom.");update();
    }catch(e){if(seq!==revision)return;status("The parcel map is not answering. Retry.",true)}
  }
  // The aerial comes as small cached tiles. The line under the button speaks up only if none of them arrive.
  function watchAerial(){let got=0,lost=0;const say=()=>{const down=!got&&lost>3;el("lotImageStatus").hidden=!down;el("lotImageStatus").textContent=down?"Aerial image unavailable; appraisal outlines may still be visible.":""};
    aerial.on("loading",()=>{got=lost=0}).on("tileload",()=>{got++;if(got===1)say()}).on("tileerror",()=>{lost++;say()})}
  // From far out the state is picked out from its neighbors; close in there is nothing over the photo.
  function distance(){const z=map.getZoom();far=z<NEAR;map.doubleClickZoom[far||!touch()?"enable":"disable"]();   // two quick taps are two lots, not a zoom
    map.getContainer().classList.toggle("lot-far",far);
    if(z<9&&!state)state=L.polygon([[[-20,-179],[-20,20],[75,20],[75,-179]],...TX_OUTLINE.map(r=>r.map(([x,y])=>[y,x]))],{pane:"lot-state",renderer:L.svg({pane:"lot-state",padding:1}),color:"#efe4cf",weight:1.4,fillColor:"#120d09",fillOpacity:.62,interactive:false});
    if(state&&z<9!==map.hasLayer(state))z<9?state.addTo(map):map.removeLayer(state)}
  function queue(){clearTimeout(timer);timer=setTimeout(()=>{if(mode==="map")refresh()},200)}
  // "1200 Main St" with no city is in many Texas towns. Ask which one instead of guessing.
  async function cityChoices(raw){
    try{const j=await getJSON(CONFIG.geocoder+"/findAddressCandidates?"+qs({SingleLine:/\btx\b|texas/i.test(raw)?raw:raw+", TX",f:"json",maxLocations:10,countryCode:"USA",outFields:"Match_addr,Addr_type,City,AddNum",searchExtent:"-106.7,25.8,-93.5,36.6"}));
      const top=Math.max(0,...(j.candidates||[]).map(c=>c.score)),byCity=new Map(),{num,street}=addrAsk(raw);
      for(const c of j.candidates||[]){const a=c.attributes||{};if(c.score<Math.max(80,top-2)||!a.City||byCity.has(a.City))continue;
        byCity.set(a.City,{lat:c.location.y,lng:c.location.x,kind:"Address",label:c.address,addrType:a.Addr_type||null,foundCity:a.City,askCity:a.City.toUpperCase(),askNum:num,askStreet:street,cityMismatch:false})}
      return byCity.size>1?[...byCity.values()].filter(inTexas).slice(0,6):[]
    }catch(_){return []}
  }
  function clearChoices(){const box=el("noticePicks");box.hidden=true;box.replaceChildren()}
  function showChoices(raw,list){const box=el("noticePicks");box.replaceChildren();const h=document.createElement("p");h.textContent="That street is in more than one city. Which one?";box.append(h);
    for(const p of list){const b=document.createElement("button");b.type="button";b.className="lot-city";b.textContent=p.foundCity;b.setAttribute("aria-label",raw+", "+p.foundCity);
      b.addEventListener("click",()=>{el("loc").value=raw.replace(/,?\s*(tx|texas)\s*$/i,"")+", "+p.foundCity+", TX";find(raw,p)});box.append(b)}
    box.hidden=false;box.querySelector("button").focus({preventScroll:true})}
  async function find(raw,place=null){if(busy)return;const token=++findRevision;el("go").disabled=true;el("go").querySelector("span").textContent="Finding…";ambiguous=null;clearPin();clearChoices();note(null);issue("");update();
    try{const p=place||await parseLocation(raw);if(token!==findRevision)return;if(!inTexas(p))throw Error("Enter a location in Texas.");
      if(!place&&p.kind==="Address"&&!p.askCity){const list=await cityChoices(raw);if(token!==findRevision)return;if(list.length){showChoices(raw,list);return}}
      const asked=p.kind==="Address"?(p.askNum?raw.split(",")[0].trim():p.label||raw):"Your pin";
      center(p,18);dropPin(p,p.cityMismatch?p.label:asked);
      if(p.cityMismatch){issue("We found that address in "+(p.foundCity||"another city")+", not "+titleCase(p.askCity)+". If that's your site, pick its lot. If not, check the address.");return}
      const hits=await retrying(()=>at(p));if(token!==findRevision)return;
      const exactAddress=p.kind==="Address"&&p.askNum?hits.filter(h=>situsMatches(h.situs,p)):hits;
      if(exactAddress.length>1){ambiguous=exactAddress;update();el("lotDetails").open=true;issue("Several appraisal records match this address. Select the intended parcel from the list.");return}
      let match=choose(exactAddress);
      if(p.kind==="Address"&&p.askNum&&(!match||!situsMatches(match.situs,p))){try{const a=await parcelByAddress(p,p);match=a&&valid(a)?splitPieces(a).sort((x,y)=>pinFeet(p,x)-pinFeet(p,y))[0]:null}catch(_){match=null}}
      if(token!==findRevision)return;
      if(hits.length>1&&p.kind!=="Address"){ambiguous=hits;update();el("lotDetails").open=true;issue("Several appraisal records match the point. Choose the intended parcel from the list.");return}
      if(!match){await noMatch(p,hits,asked,token);return}
      if(selection.some(q=>key(q)===key(match))){fit([match]);return}
      if(toggle(match,{search:true}))fit(selection);
    }catch(e){if(token===findRevision)note(e.message||"Location lookup failed.",true)}
    finally{if(token===findRevision){el("go").disabled=false;el("go").querySelector("span").textContent="Find"}}
  }
  // No lot carries the searched address: keep the pin, name the lot under it, and list the closest ones with distances.
  async function noMatch(p,hits,asked,token){
    let near=[];try{near=await closest(p)}catch(_){}if(token!==findRevision)return;
    pinNear=near.length?near:null;update();if(pinNear)el("lotDetails").open=true;
    const under=hits.length===1?hits[0]:null,numbered=p.kind==="Address"&&p.askNum;
    const why=numbered?"The appraisal roll has no lot listed at "+asked+".":"That point isn't on an appraisal lot.";
    if(under)issue(why+" The pin is on "+label(under)+".",under,selection.length?"Start a new selection here":"Select this lot");
    else issue(why+(pinNear?" The closest ones are listed below, or click one on the map.":" Click the lot you want on the map."))
  }
  function setBusy(v){busy=v;el("lotGenerate").textContent=v?"Reading public records…":"Generate Site Screen";el("lotGenerate").setAttribute("aria-busy",String(v));el("go").disabled=v;update()}
  // the button that was pressed is gone with the map, so the keyboard starts from the report's own heading
  function toHeading(){if(!document.body.classList.contains("lot-report"))return;const h=el("resTitle");h.tabIndex=-1;h.focus({preventScroll:true})}
  async function generate(ps=selection){if(busy||!ps.length)return null;if(current?.mapSelected&&current.parcels.length===ps.length&&current.parcels.every((p,i)=>key(p)===key(ps[i]))){showReport();el("results").hidden=false;toHeading();return current}setBusy(true);
    // editing cleared the address bar; give the earlier screen its link back so Back returns to it
    if(leftURL){safeReplace(null,"",leftURL);leftURL=null}
    // let the button answer the tap before the heavy part starts
    await new Promise(r=>requestAnimationFrame(()=>setTimeout(r)));
    try{const run=screenParcels(ps);toHeading();return await run}catch(e){issue("The screen could not be generated. Check the parcel selection and retry.");return null}finally{setBusy(false)}}
  const core=["flood","wet","water","soils","terrain","power","juris","road"];
  const sourceLabels={flood:"Flood · FEMA",wet:"Wetlands · USFWS",water:"Streams · USGS",soils:"Soils · USDA",terrain:"Elevation · USGS 3DEP",power:"Transmission · HIFLD",juris:"City limits · TxGIO",road:"Roads · TxDOT / OSM"};
  let readinessTimer=0;
  const setText=(node,value)=>{if(node.textContent!==value)node.textContent=value};
  function terrainStatus(s){
    const t=s.layers.terrain, status=t?.status||"wait", phase=s._terrainPhase||"Requesting elevation";
    if(status==="wait")return {state:"wait",title:"Terrain · "+phase,detail:"Contours are not drawn yet. You can use the other layers while this runs.",retry:false,toggle:false};
    if(status!=="ok")return {state:"fail",title:"Elevation · not available",detail:"USGS elevation did not return usable data this time. No contours drawn.",retry:status==="fail",toggle:false};
    const coarse=!!t.grid?.standIn,quality=coarse?"Coarser USGS 10 m ground. "+(s._finerAsking?"The finer ground is still loading":"The finer ground didn't answer"):t.grid?.lidar?.checking?"Checking source resolution":t.grid?.lidar?.unknown||!t.grid?.lidar?"Source resolution not verified":t.grid.lidar.gsd<=3?"Fine-resolution catalog match at reference point":"Coarse elevation model";
    const d=s._contourDraw,enabled=!!LAYER_ON.contours, visible=enabled&&d?.grid===t.grid&&d.count>0;
    if(!enabled)return {state:"off",title:"Contours · hidden",detail:quality+". Elevation is loaded; turn contours on to show them.",retry:false,toggle:true,show:"Show"};
    if(!d||d.grid!==t.grid)return {state:"wait",title:"Elevation · drawing contours",detail:quality+". Drawing the elevation lines now.",retry:false,toggle:false};
    if(!visible)return {state:"none",title:"Contours · no lines at this interval",detail:quality+". The grid has no contour crossings at the "+d.iv+" ft interval; not a surveyed flatness finding.",retry:coarse&&!s._finerAsking,toggle:true,show:"Hide"};
    const focus=el("sheet").dataset.focus;const muted=VIEW==="model"||!!focus&&focus!=="overview"&&focus!=="contours";
    return {state:muted?"muted":"ok",title:"Contours · "+d.iv+" ft interval · "+(muted?(VIEW==="model"?"on sheet":"dimmed"):"drawn"),detail:quality+" · ~"+fmt(t.cellFt,0)+" ft grid cells. "+(muted?"Select Terrain on the sheet to emphasize the lines.":"Interval is not vertical accuracy; not a design topo."),retry:coarse&&!s._finerAsking,toggle:true,show:"Hide"};
  }
  function updateReadiness(s){readiness(s);window.LotDraft?.sync(s);report(s)}
  // the report's pictures are made once the report is on the screen and the drawing isn't covering it
  function report(s){if(!s||document.body.classList.contains("lot-report")&&!window.LotDraft?.holds(s,true))window.LotReport?.sync(s)}
  function readiness(s){
    const dock=el("lotStatusDock"),mapSite=!!s?.mapSelected,p=el("lotReadiness");
    dock.hidden=!mapSite;el("sheetStage").dataset.mapSelected=String(mapSite);el("lotSheetImagery").hidden=!mapSite;el("lotRetryImage").hidden=true;
    if(!mapSite){clearInterval(readinessTimer);readinessTimer=0;el("lotQuickData").disabled=true;el("lotData").disabled=true;for(const id of ["stageSave","btnSavePdf"]){const b=el(id);if(b)b.disabled=false}for(const id of ["btnStagePdf","btnPacket"]){el(id)?.removeAttribute("aria-disabled")}return}
    const statuses=core.map(k=>({k,st:s.layers[k]?.status||"wait"})),pending=statuses.filter(x=>x.st==="wait"),partial=statuses.filter(x=>x.st!=="ok"&&x.st!=="wait"),done=core.length-pending.length,drawPending=s.layers.terrain?.status==="ok"&&LAYER_ON.contours&&s._contourDraw?.grid!==s.layers.terrain.grid,sourcing=!!s.layers.terrain?.grid?.lidar?.checking,ready=!!s._settled&&!s._retrying&&!pending.length&&!drawPending&&!sourcing;
    const short={terrain:"Elevation",wet:"Wetlands",water:"Streams",flood:"Flood",soils:"Soils",power:"Power",juris:"City limits",road:"Roads"},names=l=>l.map(x=>short[x.k]).join(" and "),missed=partial.filter(x=>x.st==="fail"),blank=partial.filter(x=>x.st!=="fail");
    const read=done-missed.length,coarse=typeof coarseGround==="function"&&coarseGround(s),checkNames={flood2:"FEMA panel details",water:"Water and sewer",septic:"Septic rating",rrc:"Oil and gas records"},lost=(typeof checksMissed==="function"?checksMissed(s):[]).filter(k=>k!=="flood2"||s.layers.flood?.status!=="fail").map(k=>checkNames[k]);
    setText(p,s._retrying&&!pending.length?"Trying "+names(missed)+" again":pending.length?read+" of 8 public sources read · "+(pending.length>2?pending.length+" loading":names(pending)+" loading"):drawPending?"Drawing contours":sourcing?"Checking the elevation source":!partial.length&&!lost.length&&!coarse?"All 8 public sources read":[read+" of 8 public sources read",missed.length?(missed.length>2?missed.length+" sources":names(missed))+" didn't answer":"",blank.length?names(blank)+": no public map here":"",coarse?"Elevation is the coarser 10 m ground":"",lost.length?(lost.length>2?lost.length+" site checks":lost.join(" and "))+" didn't answer":""].filter(Boolean).join(" · "));
    el("lotProgress").setAttribute("aria-valuenow",String(read));el("lotProgressFill").style.width=100*read/core.length+"%";
    el("lotRetryFailed").hidden=!missed.length&&!coarse&&!lost.length;
    const im=s._reviewImages?.get("aerial"),vic=s._reviewImages?.get("vicinity");
    const aerialEnabled=LAYER_ON.aerial||LAYER_ON.ghost;
    const imState=!aerialEnabled?"off":im?.state||"wait",vicState=vic?.state||"wait";
    setText(el("lotSheetImagery"),imState==="off"?"Aerial hidden":imState==="ok"?"Aerial loaded":imState==="fail"?"Aerial unavailable":"Aerial loading");
    el("lotSheetImagery").dataset.state=imState;el("lotRetryImage").hidden=imState!=="fail"&&vicState!=="fail";
    const rows=el("lotSourceList"),signature=statuses.map(x=>x.k+":"+x.st).join("|");if(rows.dataset.signature!==signature){rows.dataset.signature=signature;rows.replaceChildren();for(const {k,st} of statuses){const li=document.createElement("li");li.dataset.state=st;const name=document.createElement("span"),text=document.createElement("span");name.textContent=sourceLabels[k];text.className="lot-source-state";text.textContent=st==="ok"?"Read":st==="wait"?"Loading":st==="fail"?"Not read":"Unmapped";li.append(name,text);rows.append(li)}}
    const terr=terrainStatus(s);el("lotModelRotate").disabled=s.layers.terrain?.status!=="ok";el("lotTerrainStatus").dataset.state=terr.state;dock.dataset.settled=String(ready&&terr.state!=="fail"&&terr.state!=="wait"&&!terr.retry&&el("sheet").dataset.focus!=="contours");dock.dataset.expanded=String(!el("lotSourceList").hidden);setText(el("lotTerrainTitle"),terr.title);setText(el("lotTerrainText"),terr.detail);el("lotTerrainRetry").hidden=!terr.retry;el("lotTerrainToggle").hidden=!terr.toggle;setText(el("lotTerrainToggle"),terr.show||"Show");
    document.querySelectorAll("#paperTopic [data-finding]").forEach(b=>{if(!b.dataset.wired){b.dataset.wired="1";b.addEventListener("click",()=>{const sh=el("sheet");sh.classList.remove("lot-reveal");void sh.getBoundingClientRect();sh.classList.add("lot-reveal")})}const map={flood:"flood",wetlands:"wet",terrain:"terrain",roads:"road"},k=map[b.dataset.finding];if(k){const st=s.layers[k]?.status||"wait";const topic=b.dataset.finding;setText(b,topic[0].toUpperCase()+topic.slice(1)+(st==="fail"?": not read":""));b.dataset.sourceState=st;b.title=st==="wait"?"Source loading":st==="fail"?"Source unavailable":st==="ok"?"Source read":"Source unmapped"}});
    if(!s._reviewStarted)s._reviewStarted=performance.now();
    const tick=()=>{if(current!==s||!document.body.classList.contains("lot-report")){clearInterval(readinessTimer);readinessTimer=0;return}const seconds=Math.round((performance.now()-s._reviewStarted)/1000);setText(el("lotElapsed"),seconds+"s"+(seconds>=10?" elapsed":""))};
    if(pending.length){tick();if(!readinessTimer)readinessTimer=setInterval(tick,1000)}else{clearInterval(readinessTimer);readinessTimer=0;setText(el("lotElapsed"),"")}
    el("lotQuickData").disabled=!ready;el("lotPrintSheet").disabled=!ready;el("lotData").disabled=!ready;for(const id of ["btnStagePdf","btnPacket"]){const b=el(id);if(!ready)b.setAttribute("aria-disabled","true");else b.removeAttribute("aria-disabled")}for(const id of ["stageSave","btnSavePdf"]){const b=el(id);if(b)b.disabled=!ready}
  }
  function downloadData(){const s=current;if(!s?.mapSelected||!s._settled||core.some(k=>!s.layers[k]||s.layers[k].status==="wait")||s.layers.terrain.grid?.lidar?.checking||(s.layers.terrain.status==="ok"&&LAYER_ON.contours&&s._contourDraw?.grid!==s.layers.terrain.grid))return;const L=s.layers;const state=k=>L[k]?.status||"not_read",value=(k,fn)=>state(k)==="ok"?(fn(L[k])??null):null;const payload={schema:"asc.site-screen/1",kind:"preliminary_public_record_screen",not_a_survey:true,core_checks_completed:true,all_sources_returned:core.every(k=>state(k)==="ok"),prepared_at:s.preparedAt,exported_at:new Date().toISOString(),area_acres_approx:s.acres,geometry:{type:"MultiPolygon",coordinates:s.unionOutline.map(poly=>poly.map(r=>r.map(s.P.i)))},parcels:s.parcels.map(p=>({appraisal_id:p.propId||null,object_id:p.oid,county:p.county,tax_year:p.taxYear,source:p.source,...(p.pieces?{record_pieces:p.pieces,record_acres:p.recordAcres}:{})})),link:shareURL(s),layers:{flood:{status:state("flood"),source:"FEMA NFHL",mapped_share:value("flood",x=>x.shareSFHA),coverage:value("flood",x=>x.cover),undetermined:value("flood",x=>floodUncertain(x)),effective_date:value("flood",x=>x.firm?.eff||null)},wetlands:{status:state("wet"),source:"USFWS NWI",served_by:value("wet",x=>x.copy?"Esri copy of the inventory":"USFWS"),mapped_share:value("wet",x=>x.share)},terrain:{status:state("terrain"),source:"USGS 3DEP",relief_ft_approx:value("terrain",x=>x.relief),mean_slope_pct_approx:value("terrain",x=>x.meanSlope),grid_cell_ft_approx:value("terrain",x=>x.cellFt),reference_point_catalog_resolution_m:value("terrain",x=>x.grid?.lidar?.gsd),contour_interval_ft:s._contourDraw?.iv??null,contour_paths_present:s._contourDraw?s._contourDraw.count>0:null},roads:{status:state("road"),source:"Public road inventory",nearby_mapped_centerline:value("road",x=>x.touches),legal_access_verified:false},streams:{status:state("water"),source:"USGS hydrography",mapped_crossing:value("water",x=>x.crossing),mapped_names:value("water",x=>x.names)},soils:{status:state("soils"),source:"USDA NRCS",coverage:"public soil mapping; not geotechnical",map_units:value("soils",x=>(x.units||[]).map(u=>({name:u.name||u.muname||null,mapped_share:u.share??null})))},power:{status:state("power"),source:"HIFLD",nearest_mapped_distance_ft:value("power",x=>x.nearest?.d),voltage_kv:value("power",x=>x.nearest?.kv)},jurisdiction:{status:state("juris"),source:"TxGIO",coverage:"point/context only",mapped_city_at_reference_point:value("juris",x=>x.name)}},limitations:["WGS84 public-map geometry, approximate","Appraisal mapping, not a legal boundary","No field measurements","Access, construction suitability, utility capacity and jurisdiction over the whole tract are not covered","Public sources may be incomplete or outdated"]};for(const [k,v] of Object.entries(payload.layers)){v.spatial_basis={jurisdiction:"reference_point",power:"distance_from_selection",roads:"distance_from_selection"}[k]||"selected_lots";const sourceKey={wetlands:"wet",streams:"water",jurisdiction:"juris",roads:"road"}[k]||k;v.read_at=L[sourceKey]?.read_at||null}const blob=new Blob([JSON.stringify(payload,null,2)],{type:"application/json"}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="asc-site-screen-"+screenNo(s)+".json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
  function register(s){updateReadiness(s);const rows=el("lotPrintRows"),sec=el("lotPrint");rows.replaceChildren();sec.hidden=!s||s.sample||s.pin||s.sketch||!s.parcels?.length;if(sec.hidden)return;
    el("lotPrintMeta").textContent=s.title+" · "+s.parcels.length+" mapped parcel"+(s.parcels.length===1?"":"s")+" · combined ≈ "+format(s.acres)+" acres";
    const P=s.P;
    for(const p of s.parcels){const tr=document.createElement("tr");for(const value of [p.propId||String(p.oid),titleCase(p.county)||"Not listed",p.situs||"No situs address listed",[p.legal||"Not listed",pieceNote(p)].filter(Boolean).join(". "),format(LotGeo.area(LotGeo.union([p.ringsLL.map(r=>r.map(P.f))]))/SQFT_AC)]){const td=document.createElement("td");td.textContent=value;tr.append(td)}rows.append(tr)}
    report(s);
  }
  function onSite(s){if(!started)return;register(s);showReport();if(s.sample||s.pin||s.sketch)return;selection=s.parcels.slice();issue("");update()}
  // A link names each lot by county and appraisal ID. The service's own row number changes with each yearly roll,
  // and mail and chat apps sometimes decode a link once more, so neither can decide whether a lot is the same.
  function plainKey(t){let v=String(t||"");for(let n=0;n<2;n++){try{const d=decodeURIComponent(v);if(d===v)break;v=d}catch(_){break}}return v}
  function sameLot(list,oid,identity){const id=plainKey(identity);if(id&&!id.endsWith("|"))return list.find(p=>plainKey(lotKey(p))===id)||null;
    return list.find(p=>String(p.oid)===oid&&(!id||String(p.county||"").toUpperCase()+"|"===id))||null}
  async function fromLink(q){
    if(!q.get("loc")||q.get("loc").startsWith("sample:")||q.get("area")==="pin")return false;
    clearPin();clearChoices();const expected=(q.get("ids")||q.get("parcel")||"").split(",").filter(Boolean), identities=(q.get("keys")||"").split(";").filter(Boolean);
    if(!expected.length){if(q.get("add")){note("This older link does not identify every parcel. No partial screen was generated.");return true}await find(q.get("loc"));issue("This older link does not identify an exact parcel. Check the highlighted selection and generate a new screen.");return true}
    const parsePoint=t=>t.split(",").map(Number), pts=[q.get("loc"),...(q.get("add")||"").split(";").filter(Boolean)].map(parsePoint);
    if(pts.length!==expected.length||(identities.length&&identities.length!==expected.length)||pts.length>LotGeo.LIMIT||pts.some(p=>p.length!==2||p.some(n=>!Number.isFinite(n)))){note("This shared parcel selection is incomplete. No partial screen was generated.");return true}
    if(current?.mapSelected&&typeof disposeReviewImages==="function")disposeReviewImages(current);current=null;++RUN;el("results").hidden=true;register(null);viewMode("map");note(null);setBusy(true);
    const stop=text=>{current=null;el("results").hidden=true;map.fitBounds(L.latLngBounds(pts),{maxZoom:18,animate:false});note(text,false)};
    try{let hits;try{hits=await Promise.all(pts.map(([lat,lng])=>retrying(()=>at({lat,lng},true))))}catch(_){stop("The appraisal map didn't answer, so this link couldn't be opened yet. Try again in a minute.");el("retryParcel").hidden=false;return true}
      const ps=hits.map((list,i)=>sameLot(list,expected[i],identities[i])),gone=ps.filter(p=>!p).length;
      if(gone||!LotGeo.connected(parts(ps))){stop((gone?(ps.length===1?"The lot in this link has":gone+" of the "+ps.length+" lots in this link "+(gone===1?"has":"have")):"The lots in this link have")+" changed on the appraisal roll since it was shared. Nothing was screened. Pick the lots again here.");return true}
      selection=ps;el("loc").value=label(ps[0]);fit(ps,false);if(typeof paperFromLink==="function")paperFromLink(q);const restored=await screenParcels(ps,{replace:true});if(restored&&q.get("finding")){const u=new URL(shareURL(restored));u.searchParams.set("finding",q.get("finding"));u.hash="site-brief";safeReplace(null,"",u.toString())}
    }catch(_){stop("This link couldn't be opened. Pick the lots again here.")}
    finally{setBusy(false)}return true
  }
  function init(){if(started)return;started=true;
    map=LotOpen.map;aerial=LotOpen.aerial;
    L.control.zoom({position:"topright"}).addTo(map);const tools=document.querySelector(".lot-tools");map.getContainer().append(tools);L.DomEvent.disableClickPropagation(tools);L.DomEvent.disableScrollPropagation(tools);
    map.attributionControl.addAttribution("Imagery and road labels © Esri, Maxar, Earthstar Geographics · Parcels: TxGIO");
    LotOpen.pane("lot-state",207);LotOpen.tiles("Reference/World_Boundaries_and_Places",{pane:LotOpen.pane("lot-places",211),maxZoom:14}).addTo(map);
    LotOpen.tiles("Reference/World_Transportation",{pane:LotOpen.pane("lot-road-labels",210),minZoom:13,keepBuffer:0,updateWhenIdle:true,opacity:.8}).addTo(map);map.createPane("lot-lines").style.zIndex=410;map.createPane("lot-selected").style.zIndex=430;map.createPane("lot-picked-lines").style.zIndex=420;map.getPane("lot-selected").style.pointerEvents="none";outline=L.svg({pane:"lot-selected",padding:.5});
    vectors=L.layerGroup().addTo(map);picks=L.layerGroup().addTo(map);
    watchAerial();distance();map.on("zoomend",distance);map.on("moveend zoomend",()=>{if(mode==="map")queue()});let resizeTimer;window.addEventListener("resize",()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>{if(mode==="map"){map.invalidateSize({pan:false,animate:false});LotOpen.refit();queue()}},180)});map.on("click",e=>exactClick(e.latlng));
    if(typeof ResizeObserver!=="undefined"){let sizeKey="";new ResizeObserver(entries=>{const r=entries[0].contentRect,k=Math.round(r.width)+"x"+Math.round(r.height);if(mode!=="map"||!r.width||!r.height||k===sizeKey)return;sizeKey=k;clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>{if(mode==="map"){map.invalidateSize({pan:true,animate:false,debounceMoveend:true});LotOpen.refit();queue()}},100)}).observe(el("lotMap"))}
    el("lotMore").addEventListener("click",()=>toggleExtras());el("lotBack").addEventListener("click",()=>showMap());
    document.querySelector(".nav a[href=\"#console\"]")?.addEventListener("click",e=>{e.preventDefault();showMap({focus:true})});
    document.addEventListener("click",e=>{const a=e.target.closest("a[href=\"#shortlist\"],a[href=\"#quote\"]");if(a&&mode==="map")showAux()},true);
    el("lotData").addEventListener("click",downloadData);el("lotQuickData").addEventListener("click",downloadData);
    el("lotDetailsStatus").addEventListener("click",()=>{const l=el("lotSourceList");l.hidden=!l.hidden;el("lotDetailsStatus").setAttribute("aria-expanded",String(!l.hidden));el("lotStatusDock").dataset.expanded=String(!l.hidden)});
    el("lotTerrainToggle").addEventListener("click",()=>{document.querySelector('#layers [data-k="contours"]')?.click();if(current)updateReadiness(current)});el("lotRetryImage").addEventListener("click",()=>{if(current&&typeof retryReviewImages==="function")retryReviewImages(current)});
    el("lotRetry").addEventListener("click",()=>refresh(true));el("lotCloser").addEventListener("click",()=>{if(closerTo)moveIn(closerTo)});el("lotFit").addEventListener("click",()=>fit());
    el("lotClear").addEventListener("click",()=>{if(busy)return;remember();selection=[];markDirty();clearPin();issue("");update()});
    el("lotUndo").addEventListener("click",()=>{if(busy||!undo.length)return;selection=undo.pop();markDirty();issue("");update();if(selection.length)fit()});
    el("lotReplace").addEventListener("click",()=>{if(pending){const p=pending;pinNear=null;toggle(p,{replace:true});fit()}});
    el("lotGenerate").addEventListener("click",()=>generate());el("lotChange").addEventListener("click",()=>showMap());el("lotPrintSheet").addEventListener("click",printSheet);el("lotMobileBack").addEventListener("click",()=>showMap());
    el("lotLocate").addEventListener("click",()=>navigator.geolocation?.getCurrentPosition(p=>{center({lat:p.coords.latitude,lng:p.coords.longitude},18);status("Location centered. Select an appraisal parcel.")},()=>status("Location not available. Search by address."),{timeout:10000}));
    viewMode("map");update();requestAnimationFrame(()=>{map.invalidateSize({pan:false,animate:false});LotOpen.refit();refresh(true)});
  }
  // the aerial already on this map, as one picture, so the sheet's drawing has a photo from its first moment
  function backdrop(){const t=Object.values(aerial?._tiles||{}).filter(t=>t.current&&t.loaded&&t.el.naturalWidth);if(t.length<4||t.length>140)return null;
    const xs=t.map(t=>t.coords.x),ys=t.map(t=>t.coords.y),x0=Math.min(...xs),y0=Math.min(...ys),nx=Math.max(...xs)-x0+1,ny=Math.max(...ys)-y0+1,z=t[0].coords.z,size=256;if(t.length<nx*ny*.7)return null;
    const c=document.createElement("canvas"),k=Math.min(1,2048/(Math.max(nx,ny)*size));c.width=nx*size*k;c.height=ny*size*k;const g=c.getContext("2d");g.scale(k,k);for(const {el,coords} of t)g.drawImage(el,(coords.x-x0)*size,(coords.y-y0)*size,size,size);
    const nw=map.unproject([x0*size,y0*size],z),se=map.unproject([(x0+nx)*size,(y0+ny)*size],z);return {image:c,west:nw.lng,south:se.lat,east:se.lng,north:nw.lat}}
  /* The single sheet prints without contact details; the full packet still asks for them. A sheet with records still loading does not print. */
  const packetOpen=()=>document.body.classList.contains("unlocked")||document.body.classList.contains("staff");
  const sheetReady=()=>typeof current!=="undefined"&&!!current?.mapSelected&&document.body.classList.contains("lot-report")&&!el("lotPrintSheet").disabled;
  addEventListener("beforeprint",()=>{if(packetOpen()||!sheetReady())return;document.body.classList.add("free-sheet");if(VIEW!=="sheet")setView("sheet")});
  addEventListener("afterprint",()=>document.body.classList.remove("free-sheet"));
  // the button prints one sheet even after the packet is open
  function printSheet(){if(!sheetReady())return;document.body.classList.add("free-sheet");if(VIEW!=="sheet")setView("sheet");track("sheet_print",{});print()}
  return {init,printSheet,backdrop,find,generate,say:t=>issue(t),onSite,fromLink,register,updateReadiness,showMap,showAux,toggleExtras,toggleFromSheet(p){if(toggle(p))generate();}};
})();

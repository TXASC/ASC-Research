/* Pad cut and fill page */
shell();
const EW = window.Earthwork;
let job = 0, map, tract, pad, drawing = false, pts = [], temp, heat, site, raw, cells = null, cellArea = 0, gridInfo = null, lidarYear = null;

function ensureMap(center){
  if(!map){
    map = L.map("map", {zoomControl:true, doubleClickZoom:false}).setView([center.lat, center.lng], 18);
    L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", {maxZoom:20, maxNativeZoom:19, attribution:"Imagery: Esri, Maxar, Earthstar Geographics"}).addTo(map);
    map.on("click", e=>{ if(!drawing) return; pts.push(e.latlng); redrawTemp(); if(pts.length >= 3) $("#finish").hidden = false; });
  } else map.setView([center.lat, center.lng], 18);
}
function redrawTemp(){ if(temp) temp.remove(); temp = L.polygon(pts, {color:"#5ed1ff", weight:2, dashArray:"6 5", fillOpacity:.08}).addTo(map); }
$("#draw").addEventListener("click", ()=>{ clearPad(); drawing = true; pts = []; $("#tip").textContent = "Click each corner of the pad. Click Finish when done."; $("#clear").hidden = false; map.getContainer().style.cursor = "crosshair"; });
$("#finish").addEventListener("click", finish);
$("#clear").addEventListener("click", ()=>{ clearPad(); $("#tip").textContent = 'Click "Draw the pad", then click each corner on the map.'; });
function clearPad(){ job++; drawing = false; pts = []; [temp, pad, heat].forEach(x=>x && x.remove()); temp = pad = heat = null; cells = null; $("#finish").hidden = true; $("#result").hidden = true; $("#balance").disabled = true; $("#padInfo").textContent = "No pad drawn yet."; if(map) map.getContainer().style.cursor = ""; }

async function finish(){
  if(pts.length < 3) return; drawing = false; map.getContainer().style.cursor = ""; $("#finish").hidden = true; if(temp) temp.remove();
  pad = L.polygon(pts, {color:"#ffffff", weight:2.5, fillOpacity:0}).addTo(map);
  const ring = pts.map(p=>[p.lng, p.lat]), P = proj(site), xy = ring.map(P.f), b = bbox([xy]);
  const areaSf = polyArea([xy]), mine = ++job;
  $("#padInfo").textContent = `About ${fmt(sig2(areaSf))} sq ft. Reading the ground…`;
  try {
    const longFt = Math.max(b[2]-b[0], b[3]-b[1]), pad5 = 10, a = P.i([b[0]-pad5, b[1]-pad5]), c = P.i([b[2]+pad5, b[3]+pad5]);
    const g = await demGrid(a, c, Math.max(40, Math.min(400, Math.round(longFt/3.28))));
    if(mine !== job) return; // the pad was cleared or replaced while the ground was loading
    const dxf = (b[2]-b[0]+2*pad5)/g.W, dyf = (b[3]-b[1]+2*pad5)/g.H; cellArea = dxf*dyf; cells = []; gridInfo = {g, a, c};
    for(let j=0;j<g.H;j++) for(let i=0;i<g.W;i++){ const v = g.z[j*g.W+i]; if(isNaN(v)) continue;
      const x = b[0]-pad5 + (i+.5)*dxf, y = b[3]+pad5 - (j+.5)*dyf; if(inRings(x, y, [xy])) cells.push({z:v, i, j}); }
    if(cells.length < 4) throw new Error("The pad is too small for the public ground model. Draw a larger pad.");
    const st = EW.stats(cells); gridInfo.stats = st;
    $("#padInfo").textContent = `About ${fmt(sig2(areaSf))} sq ft. Existing ground ${fmt(st.lo,1)} to ${fmt(st.hi,1)} ft, average ${fmt(st.avg,1)} ft.`;
    if(!$("#elev").value) $("#elev").value = EW.balance(cells, cellArea, +$("#shrink").value||0).toFixed(2);
    $("#balance").disabled = false; compute();
  } catch(e){ if(mine === job) $("#padInfo").textContent = e.message || "The ground model didn't load. Try again in a minute."; }
}
$("#balance").addEventListener("click", ()=>{ if(!cells) return; $("#elev").value = EW.balance(cells, cellArea, +$("#shrink").value||0).toFixed(2); compute(); });
["input","change"].forEach(t=>{ $("#elev").addEventListener(t, compute); $("#shrink").addEventListener(t, compute); });

function compute(){
  if(!cells) return; const E = parseFloat($("#elev").value); if(!isFinite(E)) return;
  const v = EW.volumes(cells, cellArea, E, +$("#shrink").value||0);
  $("#vCut").textContent = fmt(sig2(v.cut)); $("#vFill").textContent = fmt(sig2(v.fill)); $("#vNet").textContent = (v.net >= 0 ? "+" : "−") + fmt(sig2(Math.abs(v.net)));
  $("#ground").textContent = v.net > 0 ? "Net cut: material left over to haul off or spread." : "Net fill: material to bring in.";
  $("#result").hidden = false;
  // heat overlay: red where cut, blue where fill
  const {g, a, c} = gridInfo, cv = document.createElement("canvas"); cv.width = g.W; cv.height = g.H;
  const ctx = cv.getContext("2d"), im = ctx.createImageData(g.W, g.H), span = Math.max(1, ...cells.map(x=>Math.abs(E - x.z)));
  for(const x of cells){ const d = (E - x.z)/span, k = (x.j*g.W + x.i)*4, t = Math.min(1, Math.abs(d));
    if(d < 0){ im.data[k]=179; im.data[k+1]=38; im.data[k+2]=30; } else { im.data[k]=31; im.data[k+1]=95; im.data[k+2]=168; } im.data[k+3] = Math.round(60 + 170*t); }
  ctx.putImageData(im, 0, 0); if(heat) heat.remove();
  heat = L.imageOverlay(cv.toDataURL(), [[a[1], a[0]], [c[1], c[0]]], {opacity:.85, interactive:false}).addTo(map); if(pad) pad.bringToFront();
  $("#close").querySelector("a").href = quoteHref("construction", raw, `Pad estimate: ${fmt(sig2(v.cut))} CY cut, ${fmt(sig2(v.fill))} CY fill at ${E.toFixed(1)} ft`);
}

wireLocator({form:$("#form"), input:$("#loc"), status:$("#status"), button:$("#go"), onSite: async (s, r)=>{
  site = s; raw = r; $("#out").hidden = false; ensureMap(s); clearPad();
  const [parcel, Lc] = await Promise.all([parcelAt(s).catch(()=>null), lidarAt(s).catch(()=>[])]);
  if(tract) tract.remove();
  if(parcel && parcel.rings.length){ tract = L.polygon(parcel.rings.map(r=>r.map(([x,y])=>[y,x])), {color:"#ff4a3d", weight:3, fillOpacity:0, interactive:false}).addTo(map); map.fitBounds(tract.getBounds(), {padding:[30,30], maxZoom:19}); }
  lidarYear = Lc[0] && Lc[0].year;
  $("#src").textContent = `USGS 3DEP public ground model${lidarYear ? ", from lidar flown " + lidarYear : ""}. Rough numbers for planning, not a survey or a quantity takeoff.`;
  $("#close").innerHTML = `<h3>Bid on current ground.</h3><p class="small muted">Public lidar shows the ground ${lidarYear ? "as it was in " + lidarYear : "from its flight year"}. We survey the site as it is today, set control and stake the pad, and measure stockpiles and progress volumes as you go.</p>
    <a class="btn btn-red" href="${quoteHref("construction", r)}">Request a construction quote</a><p class="small" style="margin:10px 0 0"><a href="../grid-surface/?loc=${encodeURIComponent(r)}">Grid and surface coordinates for this county</a></p>`;
}});

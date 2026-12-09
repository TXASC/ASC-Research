/* ASC Site Grade Check (demo). Static page: every lookup goes from the visitor's browser to a public service.
   Rules kept: no prices from ASC, no turnaround times, no equipment brands, no client names, never "buildable",
   every number labeled approximate, every result names its lidar source. */
"use strict";
(function(){
const E = window.GradeEngine, X = window.GradeExport;
const CONFIG = {
  geocoder: "https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer",
  parcels: "https://feature.geographic.texas.gov/arcgis/rest/services/Parcels/stratmap_land_parcels_48_most_recent/MapServer",
  dem: "https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer",
  lidarIndex: "https://index.nationalmap.gov/arcgis/rest/services/3DEPElevationIndex/MapServer/8",
  sda: "https://SDMDataAccess.sc.egov.usda.gov/Tabular/post.rest",
  imagery: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
  labels: "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}",
  maxAcres: 25
};
const M_FT = 1 / 0.3048, M_USFT = 3937 / 1200, SQFT_AC = 43560;
const ZONES = {
  2275: {name: "NAD83 Texas North (4201), US survey feet", def: "+proj=lcc +lat_0=34 +lon_0=-101.5 +lat_1=36.1833333333333 +lat_2=34.65 +x_0=200000.0001016 +y_0=0 +ellps=GRS80 +units=us-ft +no_defs"},
  2276: {name: "NAD83 Texas North Central (4202), US survey feet", def: "+proj=lcc +lat_0=31.6666666666667 +lon_0=-98.5 +lat_1=33.9666666666667 +lat_2=32.1333333333333 +x_0=600000 +y_0=2000000.0001016 +ellps=GRS80 +units=us-ft +no_defs"},
  2277: {name: "NAD83 Texas Central (4203), US survey feet", def: "+proj=lcc +lat_0=29.6666666666667 +lon_0=-100.333333333333 +lat_1=31.8833333333333 +lat_2=30.1166666666667 +x_0=699999.9998984 +y_0=3000000 +ellps=GRS80 +units=us-ft +no_defs"},
  2278: {name: "NAD83 Texas South Central (4204), US survey feet", def: "+proj=lcc +lat_0=27.8333333333333 +lon_0=-99 +lat_1=30.2833333333333 +lat_2=28.3833333333333 +x_0=600000 +y_0=3999999.9998984 +ellps=GRS80 +units=us-ft +no_defs"},
  2279: {name: "NAD83 Texas South (4205), US survey feet", def: "+proj=lcc +lat_0=25.6666666666667 +lon_0=-98.5 +lat_1=27.8333333333333 +lat_2=26.1666666666667 +x_0=300000 +y_0=4999999.9998984 +ellps=GRS80 +units=us-ft +no_defs"}
};
if(window.proj4) for(const [k, z] of Object.entries(ZONES)) proj4.defs("EPSG:" + k, z.def);

const $ = s => document.querySelector(s);
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));
const qs = o => Object.entries(o).map(([k, v]) => encodeURIComponent(k) + "=" + encodeURIComponent(v)).join("&");
const sleep = ms => new Promise(r => setTimeout(r, ms));
const COMPASS = ["north", "northeast", "east", "southeast", "south", "southwest", "west", "northwest"];
const compass = (dx, dy) => COMPASS[Math.round(((Math.atan2(dx, dy) * 180 / Math.PI) + 360) % 360 / 45) % 8];
function sig(v, n){ if(!isFinite(v) || v === 0) return 0; const p = Math.pow(10, Math.floor(Math.log10(Math.abs(v))) - (n - 1)); return Math.round(v / p) * p; }
const fmt = (v, d) => Number(v).toLocaleString("en-US", {minimumFractionDigits: d || 0, maximumFractionDigits: d || 0});
const yards = v => Math.abs(v) < 10 ? fmt(Math.abs(v), 0) : fmt(sig(Math.abs(v), Math.abs(v) < 1000 ? 2 : 3), 0);

async function getJSON(url, opt, ms){
  for(let k = 0; k < 2; k++){
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), (ms || 15000) * (k + 1));
    try { const r = await fetch(url, Object.assign({signal: ctl.signal}, opt || {})); if(!r.ok) throw new Error("HTTP " + r.status); return await r.json(); }
    catch(e){ if(k) throw e; await sleep(600); } finally { clearTimeout(t); }
  }
}

/* ===== State ===== */
const S = {pt: null, parcel: null, outline: [], drawing: false, res: null, grid: null, gridUS: null, frame: null, lidar: null, coarse: false, soil: null, edited: {}, overlay: null};

/* ===== Map ===== */
const map = L.map("map", {zoomControl: true, attributionControl: true}).setView([31.2, -99.3], 6);
L.tileLayer(CONFIG.imagery, {maxZoom: 21, maxNativeZoom: 19, attribution: "Imagery: Esri, Maxar, Earthstar Geographics"}).addTo(map);
L.tileLayer(CONFIG.labels, {maxZoom: 21, maxNativeZoom: 19, opacity: 0.8}).addTo(map);
const layers = {parcel: L.layerGroup().addTo(map), draw: L.layerGroup().addTo(map), section: L.layerGroup().addTo(map), pin: L.layerGroup().addTo(map)};

function busy(on, msg){ $("#busy").hidden = !on; if(msg) $("#busyMsg").textContent = msg; }

/* ===== Step 1: find ===== */
function parseCoords(s){
  const m = s.match(/^\s*(-?\d{1,3}\.\d+)\s*[, ]\s*(-?\d{1,3}\.\d+)\s*$/); if(!m) return null;
  let a = +m[1], b = +m[2]; if(Math.abs(a) > 90) [a, b] = [b, a]; if(b > 0 && a < 40) b = -b; return {lat: a, lng: b, label: `${a.toFixed(5)}, ${b.toFixed(5)}`};
}
async function geocode(text){
  const j = await getJSON(CONFIG.geocoder + "/findAddressCandidates?" + qs({SingleLine: text, f: "json", maxLocations: 3, countryCode: "USA", outFields: "Match_addr,Addr_type", searchExtent: "-106.7,25.8,-93.5,36.6"}));
  const c = (j.candidates || []).filter(x => x.score >= 75)[0]; if(!c) return null;
  return {lat: c.location.y, lng: c.location.x, label: (c.attributes || {}).Match_addr || c.address};
}
async function parcelAt(p){
  const d = 0.003, ext = [p.lng - d, p.lat - d, p.lng + d, p.lat + d].join(",");
  const j = await getJSON(CONFIG.parcels + "/identify?" + qs({geometry: p.lng + "," + p.lat, geometryType: "esriGeometryPoint", sr: 4326, layers: "all:0", tolerance: 0,
    mapExtent: ext, imageDisplay: "600,600,96", returnGeometry: true, maxAllowableOffset: 0.000002, f: "json"}));
  const r = (j.results || [])[0]; if(!r) return null;
  const a = {}; for(const [k, v] of Object.entries(r.attributes || {})) a[k.toUpperCase()] = (v === "Null" || v === "") ? null : v;
  return {county: a.COUNTY, situs: a.SITUS_ADDR, acres: +a.LEGAL_AREA || null, propId: a.PROP_ID, rings: (r.geometry && r.geometry.rings) || []};
}
$("#findForm").addEventListener("submit", async e => {
  e.preventDefault(); const q = $("#q").value.trim(); if(!q) return;
  $("#findMsg").textContent = "Looking it up";
  try {
    const p = parseCoords(q) || await geocode(q);
    if(!p){ $("#findMsg").textContent = "That place didn't come up. Try a fuller address, or paste coordinates."; return; }
    if(p.lat < 25.8 || p.lat > 36.6 || p.lng < -106.7 || p.lng > -93.5){ $("#findMsg").textContent = "Site Grade Check covers Texas. That point is outside the state."; return; }
    await goTo(p);
  } catch(err){ $("#findMsg").textContent = "The address service didn't answer. Try again, or paste coordinates."; }
});
async function goTo(p){
  S.pt = p; clearOutline(); layers.pin.clearLayers(); layers.parcel.clearLayers(); S.parcel = null; $("#parcelBox").hidden = true; $("#parcelBtn").disabled = true;
  L.circleMarker([p.lat, p.lng], {radius: 5, color: "#fff", weight: 2, fillColor: "#d0312d", fillOpacity: 1}).addTo(layers.pin);
  map.setView([p.lat, p.lng], 18); $("#findMsg").textContent = p.label;
  const zone = p.lat >= 34.4 ? 2275 : p.lat >= 32.0 ? 2276 : p.lat >= 30.1 ? 2277 : p.lat >= 28.2 ? 2278 : 2279; $("#zone").value = zone;
  try {
    const pc = await parcelAt(p); if(!pc || !pc.rings.length) return;
    S.parcel = pc; const ring = largestRing(pc.rings);
    L.polygon(ring.map(([x, y]) => [y, x]), {color: "#ffd166", weight: 2, fill: false, dashArray: "6 4"}).addTo(layers.parcel);
    const acres = ringAcres(ring);
    $("#parcelBox").innerHTML = `<b>Appraisal parcel</b> ${pc.county ? esc(titleCase(pc.county)) + " County" : ""}${pc.propId ? " &middot; ID " + esc(pc.propId) : ""}<br>About ${fmt(acres, acres < 10 ? 2 : 1)} acres mapped. <span class="src">Source: TxGIO StratMap land parcels</span>`;
    $("#parcelBox").hidden = false; $("#parcelBtn").disabled = acres > CONFIG.maxAcres;
    if(acres > CONFIG.maxAcres) $("#parcelBtn").title = "The parcel is over 25 acres. Draw the part you want to grade.";
  } catch(_){}
}
const titleCase = s => String(s).toLowerCase().replace(/\b\w/g, c => c.toUpperCase());
function largestRing(rings){ return rings.slice().sort((a, b) => ringAcres(b) - ringAcres(a))[0]; }

/* ===== Local plane (feet) around a center ===== */
function plane(lat0, lng0){
  const r = lat0 * Math.PI / 180;
  const mLat = 111132.92 - 559.82 * Math.cos(2 * r) + 1.175 * Math.cos(4 * r), mLng = 111412.84 * Math.cos(r) - 93.5 * Math.cos(3 * r);
  const fLat = mLat * M_FT, fLng = mLng * M_FT;
  return {lat0, lng0, fLat, fLng, mLat, mLng,
    f: ([lng, lat]) => [(lng - lng0) * fLng, (lat - lat0) * fLat],
    i: ([x, y]) => [lng0 + x / fLng, lat0 + y / fLat]};
}
function ringAcres(ringLL){ const c = ringLL.reduce((s, p) => [s[0] + p[0] / ringLL.length, s[1] + p[1] / ringLL.length], [0, 0]); const P = plane(c[1], c[0]); return E.polyArea(ringLL.map(P.f)) / SQFT_AC; }

/* ===== Step 2: draw ===== */
let drawLine = null, drawMarkers = [];
function setDrawing(on){
  S.drawing = on; $("#drawBtn").textContent = on ? "Drawing: click corners" : (S.outline.length ? "Redraw" : "Draw an outline");
  $("#drawBtn").classList.toggle("on", on); map.getContainer().style.cursor = on ? "crosshair" : "";
  if(on) map.doubleClickZoom.disable(); else map.doubleClickZoom.enable();
}
function clearOutline(){ S.outline = []; S.closed = false; layers.draw.clearLayers(); drawLine = null; drawMarkers = []; clearResult(); updDraw(); }
function updDraw(){
  layers.draw.clearLayers(); const ll = S.outline.map(([lng, lat]) => [lat, lng]);
  if(ll.length) drawLine = S.closed ? L.polygon(ll, {color: "#5ed1ff", weight: 2, fillOpacity: 0.06}).addTo(layers.draw) : L.polyline(ll, {color: "#5ed1ff", weight: 2, dashArray: "4 4"}).addTo(layers.draw);
  if(!S.closed) S.outline.forEach(([lng, lat], i) => L.circleMarker([lat, lng], {radius: i ? 4 : 6, color: "#5ed1ff", weight: 2, fillColor: i ? "#0a0f14" : "#5ed1ff", fillOpacity: 1})
    .on("click", ev => { if(i === 0 && S.drawing && S.outline.length >= 3){ L.DomEvent.stop(ev); closeOutline(); } }).addTo(layers.draw));
  $("#undoBtn").disabled = !S.outline.length || S.closed; $("#clearBtn").disabled = !S.outline.length;
  const ac = S.outline.length >= 3 ? ringAcres(S.outline) : 0;
  if(S.closed){
    $("#drawMsg").innerHTML = ac > CONFIG.maxAcres ? `About ${fmt(ac, 1)} acres. That's over the ${CONFIG.maxAcres}-acre limit for one check. Draw a smaller area.` : `Outline closed: about ${fmt(ac * SQFT_AC, 0)} sq ft (${fmt(ac, 2)} acres).`;
  } else if(S.outline.length) $("#drawMsg").textContent = `${S.outline.length} corner${S.outline.length > 1 ? "s" : ""}${ac ? `, about ${fmt(ac, 2)} acres so far` : ""}. Click the first corner or double-click to close.`;
  $("#runBtn").disabled = !(S.closed && ac > 0 && ac <= CONFIG.maxAcres);
}
function closeOutline(){ if(S.outline.length < 3) return; S.closed = true; setDrawing(false); updDraw(); }
map.on("click", e => { if(!S.drawing) return; S.outline.push([e.latlng.lng, e.latlng.lat]); updDraw(); });
map.on("dblclick", e => { if(!S.drawing) return; L.DomEvent.stop(e); if(S.outline.length > 3) S.outline.pop(); closeOutline(); });
$("#drawBtn").addEventListener("click", () => { if(S.drawing){ closeOutline(); return; } clearOutline(); setDrawing(true); $("#drawMsg").textContent = "Click the first corner on the map."; });
$("#undoBtn").addEventListener("click", () => { S.outline.pop(); updDraw(); });
$("#clearBtn").addEventListener("click", () => { clearOutline(); setDrawing(false); });
$("#parcelBtn").addEventListener("click", () => {
  if(!S.parcel) return; setDrawing(false); clearOutline(); const r = largestRing(S.parcel.rings).slice();
  if(r.length > 1 && r[0][0] === r[r.length - 1][0] && r[0][1] === r[r.length - 1][1]) r.pop();
  S.outline = r; S.closed = true; updDraw(); map.fitBounds(L.polygon(r.map(([x, y]) => [y, x])).getBounds(), {padding: [40, 40]});
});
$("#kind").addEventListener("change", () => {
  const k = $("#kind").value;
  if(k === "pond"){ if(!S.edited.cutH) $("#cutH").value = 4; if(!S.edited.fillH) $("#fillH").value = 4; setMode("elev"); }
  else { if(!S.edited.cutH) $("#cutH").value = 3; if(!S.edited.fillH) $("#fillH").value = 3; }
  if(k === "drive" && !S.edited.section) $("#section").value = 8;
});

/* ===== Step 3: inputs ===== */
function setMode(m){ document.querySelectorAll('input[name="mode"]').forEach(r => r.checked = r.value === m); $("#elevRow").hidden = m !== "elev"; }
document.querySelectorAll('input[name="mode"]').forEach(r => r.addEventListener("change", () => setMode(r.value)));
$("#slopeKind").addEventListener("change", () => { const on = $("#slopeKind").value === "slope"; $("#slopeRow1").hidden = !on; $("#slopeRow2").hidden = !on; });
["shrink", "swell", "cutH", "fillH", "section"].forEach(id => $("#" + id).addEventListener("input", () => S.edited[id] = true));
const num = (id, d) => { const v = parseFloat($("#" + id).value); return isFinite(v) ? v : d; };
function params(){
  const mode = document.querySelector('input[name="mode"]:checked').value, sloped = $("#slopeKind").value === "slope";
  return {mode, target: num("target", null), slopePct: sloped ? num("slopePct", 0) : 0, slopeAz: num("slopeAz", 180),
    section: Math.max(0, num("section", 0)) / 12, topsoil: Math.max(0, num("topsoil", 0)) / 12,
    cutH: Math.max(0, num("cutH", 3)), fillH: Math.max(0, num("fillH", 3)), shrink: num("shrink", 15) / 100, swell: num("swell", 25) / 100};
}

/* ===== Ground: 3DEP grid for the outline plus room for the side slopes ===== */
function parseTiff(buf){
  const dv = new DataView(buf), le = dv.getUint16(0) === 0x4949, off = dv.getUint32(4, le), n = dv.getUint16(off, le), T = {};
  const size = {1: 1, 2: 1, 3: 2, 4: 4, 11: 4, 12: 8, 16: 8};
  for(let i = 0; i < n; i++){
    const e = off + 2 + i * 12, tag = dv.getUint16(e, le), type = dv.getUint16(e + 2, le), cnt = dv.getUint32(e + 4, le), sz = (size[type] || 4) * cnt;
    const base = sz <= 4 ? e + 8 : dv.getUint32(e + 8, le), vals = [];
    for(let k = 0; k < Math.min(cnt, 65536); k++){ const p = base + k * (size[type] || 4);
      vals.push(type === 3 ? dv.getUint16(p, le) : type === 4 || type === 16 ? dv.getUint32(p, le) : type === 11 ? dv.getFloat32(p, le) : type === 12 ? dv.getFloat64(p, le) : dv.getUint8(p)); }
    T[tag] = vals;
  }
  const W = T[256][0], H = T[257][0];
  if((T[259] || [1])[0] !== 1) throw new Error("compressed elevation tile");
  if((T[258] || [32])[0] !== 32) throw new Error("unexpected elevation format");
  const out = new Float32Array(W * H);
  if(T[322]){ const tw = T[322][0], th = T[323][0], offs = T[324], across = Math.ceil(W / tw);
    offs.forEach((o, k) => { const tx = (k % across) * tw, ty = Math.floor(k / across) * th;
      for(let y = 0; y < th; y++){ const Y = ty + y; if(Y >= H) break; for(let x = 0; x < tw; x++){ const Xx = tx + x; if(Xx < W) out[Y * W + Xx] = dv.getFloat32(o + (y * tw + x) * 4, le); } } }); }
  else { const offs = T[273], rps = (T[278] || [H])[0];
    offs.forEach((o, k) => { for(let y = 0; y < rps; y++){ const Y = k * rps + y; if(Y >= H) break; for(let x = 0; x < W; x++) out[Y * W + x] = dv.getFloat32(o + (y * W + x) * 4, le); } }); }
  return {W, H, data: out};
}
async function fetchGround(outline){
  const lngs = outline.map(p => p[0]), lats = outline.map(p => p[1]);
  const c = [(Math.min(...lngs) + Math.max(...lngs)) / 2, (Math.min(...lats) + Math.max(...lats)) / 2], P = plane(c[1], c[0]);
  const wM = (Math.max(...lngs) - Math.min(...lngs)) * P.mLng, hM = (Math.max(...lats) - Math.min(...lats)) * P.mLat;
  const margin = Math.min(150, Math.max(35, 0.4 * Math.max(wM, hM)));
  const west = Math.min(...lngs) - margin / P.mLng, east = Math.max(...lngs) + margin / P.mLng, south = Math.min(...lats) - margin / P.mLat, north = Math.max(...lats) + margin / P.mLat;
  const W = (east - west) * P.mLng, H = (north - south) * P.mLat, res = Math.max(1, Math.max(W, H) / 1400);
  const nx = Math.round(W / res), ny = Math.round(H / res);
  const url = CONFIG.dem + "/exportImage?" + qs({bbox: [west, south, east, north].join(","), bboxSR: 4326, imageSR: 4326, size: nx + "," + ny, format: "tiff", pixelType: "F32",
    noData: -9999, interpolation: "RSP_BilinearInterpolation", compression: "None", f: "image"});
  let buf;
  for(let k = 0; !buf && k < 2; k++){
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), k ? 45000 : 25000);
    try { const r = await fetch(url, {signal: ctl.signal}); if(!r.ok) throw new Error("HTTP " + r.status); buf = await r.arrayBuffer(); }
    catch(e){ if(k) throw e; await sleep(800); } finally { clearTimeout(t); }
  }
  const tif = parseTiff(buf), N = tif.W * tif.H, z = new Float32Array(N), zUS = new Float32Array(N);
  let valid = 0;
  for(let i = 0; i < N; i++){ const v = tif.data[i]; const bad = v < -1000 || v > 9000 || v === 0; z[i] = bad ? NaN : v * M_FT; zUS[i] = bad ? NaN : v * M_USFT; if(!bad) valid++; }
  if(valid < N * 0.5) throw new Error("no elevation coverage here");
  const geo = {nx: tif.W, ny: tif.H, x0: (west - c[0]) * P.fLng, ytop: (north - c[1]) * P.fLat, dx: (east - west) * P.fLng / tif.W, dy: (north - south) * P.fLat / tif.H};
  return {P, bounds: [[south, west], [north, east]], resM: res, grid: Object.assign({z}, geo), gridUS: Object.assign({z: zUS}, geo)};
}
async function fetchLidar(c){
  try {
    const j = await getJSON(CONFIG.lidarIndex + "/query?" + qs({geometry: c[0] + "," + c[1], geometryType: "esriGeometryPoint", inSR: 4326, spatialRel: "esriSpatialRelIntersects",
      outFields: "project,collect_start,collect_end,dem_gsd_meters,ql", returnGeometry: false, orderByFields: "collect_end DESC", f: "json"}), {}, 12000);
    const f = j.features && j.features[0] && j.features[0].attributes; if(!f) return null;
    return {project: f.project, year: f.collect_end ? new Date(f.collect_end).getUTCFullYear() : null, gsd: f.dem_gsd_meters, ql: f.ql};
  } catch(_){ return {failed: true}; }
}
async function fetchSoil(outline){
  const ring = outline.concat([outline[0]]), wkt = "POLYGON((" + ring.map(p => p[0].toFixed(6) + " " + p[1].toFixed(6)).join(",") + "))";
  const q = `~DeclareGeometry(@aoi)~
select @aoi = geometry::STGeomFromText('${wkt}', 4326).MakeValid()
select top 4 P.mukey, mu.muname, sum(P.mupolygongeo.STIntersection(@aoi).STArea()) as a,
 (select top 1 ch.lep_r from component c join chorizon ch on ch.cokey=c.cokey where c.mukey=P.mukey and c.majcompflag='Yes' order by c.comppct_r desc, ch.hzdept_r asc) as lep,
 (select top 1 ch.pi_r from component c join chorizon ch on ch.cokey=c.cokey where c.mukey=P.mukey and c.majcompflag='Yes' order by c.comppct_r desc, ch.hzdept_r asc) as pi
from mupolygon P join mapunit mu on mu.mukey=P.mukey where P.mupolygongeo.STIntersects(@aoi)=1 group by P.mukey, mu.muname order by a desc`;
  const j = await getJSON(CONFIG.sda, {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify({format: "JSON+COLUMNNAME", query: q})}, 15000);
  const rows = (j.Table || []).slice(1).map(r => ({name: r[1], area: +r[2] || 0, lep: r[3] == null ? null : +r[3], pi: r[4] == null ? null : +r[4]}));
  if(!rows.length) return null;
  const tot = rows.reduce((s, r) => s + r.area, 0) || 1, top = rows[0], withData = rows.find(r => r.lep != null || r.pi != null);
  return {name: top.name, share: top.area / tot, cls: E.soilClass(top.name), lep: withData ? withData.lep : null, pi: withData ? withData.pi : null, dataFrom: withData ? withData.name : null};
}

/* ===== Step 4: run ===== */
$("#runBtn").addEventListener("click", run);
async function run(){
  if(!S.closed) return; $("#runMsg").textContent = ""; busy(true, "Reading the public lidar");
  try {
    const key = JSON.stringify(S.outline);
    if(S.frameKey !== key){
      const lngs = S.outline.map(p => p[0]), lats = S.outline.map(p => p[1]), c = [(Math.min(...lngs) + Math.max(...lngs)) / 2, (Math.min(...lats) + Math.max(...lats)) / 2];
      const [ground, lidar, soil] = await Promise.all([fetchGround(S.outline), fetchLidar(c), fetchSoil(S.outline).catch(() => null)]);
      Object.assign(S, {frame: ground, grid: ground.grid, gridUS: ground.gridUS, lidar, soil, frameKey: key, center: c});
      S.coarse = !lidar || lidar.failed || (lidar.gsd && lidar.gsd > 1.5);
      if(soil){ const f = E.SOIL_FACTORS[soil.cls]; if(!S.edited.shrink) $("#shrink").value = Math.round(f.shrink * 100); if(!S.edited.swell) $("#swell").value = Math.round(f.swell * 100); }
    }
    busy(true, "Working out the yards"); await sleep(30);
    const P = S.frame.P, pad = S.outline.map(P.f), p = params();
    if(p.mode === "elev" && (p.target == null || !isFinite(p.target))){
      const g = E.groundStats(E.prepare(S.grid, pad)); p.target = Math.round(g.mean * 10) / 10; $("#target").value = p.target;
    }
    const res = E.run(S.grid, pad, p);
    if(!res.ok){ $("#runMsg").textContent = "There's no public ground data inside that outline."; return; }
    S.res = res; S.pad = pad;
    $("#groundHere").textContent = fmt(E.sample(S.grid, res.center[0], res.center[1]), 1) + " ft";
    drawHeat(res); drawResult(res); drawSection(res); drawHaul(); $("#s4").hidden = false; $("#detail").hidden = false;
    $("#s4").scrollIntoView({behavior: "smooth", block: "nearest"});
  } catch(e){
    $("#runMsg").textContent = /coverage/.test(e.message) ? "Public lidar doesn't cover enough of this area to work out yards." : "The lidar service didn't answer. Try again in a minute.";
  } finally { busy(false); }
}
function clearResult(){
  if(S.overlay){ map.removeLayer(S.overlay); S.overlay = null; } layers.section.clearLayers();
  $("#s4").hidden = true; $("#detail").hidden = true; $("#legend").hidden = true; S.res = null;
}

/* heat map: blue cut, red fill */
function drawHeat(res){
  const g = S.grid, d = res.depth, cv = document.createElement("canvas"); cv.width = g.nx; cv.height = g.ny;
  const ctx = cv.getContext("2d"), img = ctx.createImageData(g.nx, g.ny); let mx = 0;
  for(const v of d) if(v === v && Math.abs(v) > mx) mx = Math.abs(v);
  const top = Math.max(1, niceCeil(mx));
  for(let k = 0; k < d.length; k++){
    const v = d[k]; if(!(v === v) || Math.abs(v) < 0.05) continue; const t = Math.min(1, Math.abs(v) / top), o = k * 4;
    if(v > 0){ img.data[o] = 220; img.data[o + 1] = Math.round(200 - 170 * t); img.data[o + 2] = Math.round(170 - 150 * t); }
    else { img.data[o] = Math.round(170 - 150 * t); img.data[o + 1] = Math.round(200 - 120 * t); img.data[o + 2] = 235; }
    img.data[o + 3] = Math.round(120 + 110 * t);
  }
  ctx.putImageData(img, 0, 0);
  if(S.overlay) map.removeLayer(S.overlay);
  S.overlay = L.imageOverlay(cv.toDataURL(), S.frame.bounds, {opacity: 0.85, interactive: false}).addTo(map);
  $("#legend").innerHTML = `<div class="lg-h">Depth (ft)</div><div class="lg-bar"></div><div class="lg-s"><span>${fmt(top, 0)} cut</span><span>0</span><span>${fmt(top, 0)} fill</span></div>`;
  $("#legend").hidden = false;
  map.fitBounds(L.polygon(S.outline.map(([x, y]) => [y, x])).getBounds(), {padding: [60, 60]});
}
const niceCeil = v => { const s = [1, 2, 3, 5, 10, 15, 20, 30, 50, 100]; return s.find(x => x >= v) || Math.ceil(v / 50) * 50; };

/* property line: where the work runs past the appraisal parcel */
function propertyCheck(res){
  if(!S.parcel) return null; const P = S.frame.P, rings = S.parcel.rings.map(r => r.map(P.f)), g = S.grid, d = res.depth, prep = res.prep;
  const inParcel = (x, y) => rings.some(r => E.inPoly(x, y, r));
  let out = 0, sx = 0, sy = 0, padOut = 0;
  for(let j = 0; j < g.ny; j++) for(let i = 0; i < g.nx; i++){
    const k = j * g.nx + i; if(!(d[k] === d[k])) continue;
    const x = g.x0 + (i + 0.5) * g.dx, y = g.ytop - (j + 0.5) * g.dy; if(inParcel(x, y)) continue;
    if(prep.inside[k]) padOut++; else { out++; sx += x - res.center[0]; sy += y - res.center[1]; }
  }
  const cell = g.dx * g.dy; if(!out && !padOut) return {ok: true};
  return {ok: false, sqft: out * cell, padSqft: padOut * cell, side: out ? compass(sx / out, sy / out) : null};
}

function source(){
  const L0 = S.lidar;
  if(S.coarse || !L0) return `Estimate from public USGS 3DEP elevation data. The public ground model here is a coarser grid of about 10 m${L0 && L0.year ? `, flown ${L0.year}` : ""}, so these yards are rough. A topographic survey gives a true surface.`;
  return `Estimate from public lidar (USGS 3DEP, ${L0.project}${L0.year ? `, flown ${L0.year}` : ""}, ${L0.gsd ? fmt(L0.gsd, 0) + " m" : "1 m"} grid). A topographic survey sets final quantities.`;
}
function drawResult(res){
  const p = res.params, net = res.netCY, balanced = isBalanced(res);
  const head = balanced ? `<div class="big bal">Balanced<small>cut and fill about even</small></div>`
    : net > 0 ? `<div class="big imp">Import about ${yards(net)} CY<small>in-place yards brought to the site</small></div>`
    : `<div class="big exp">Export about ${yards(-net)} CY<small>in-place yards hauled off</small></div>`;
  const truck = num("truckCY", 14), loads = Math.ceil(res.looseCY / truck);
  const pc = propertyCheck(res), soil = S.soil, notes = [];
  if(pc && !pc.ok){
    if(pc.padSqft > 50) notes.push(`<li class="warn">Part of the outline sits outside the mapped appraisal parcel.</li>`);
    if(pc.sqft > 50) notes.push(`<li class="warn">At ${p.cutH}:1 and ${p.fillH}:1, the side slopes reach about ${fmt(sig(pc.sqft, 2), 0)} sq ft past the parcel line${pc.side ? `, mostly on the ${pc.side} side` : ""}. That usually means a retaining wall, steeper slopes or grading rights from the neighbor.</li>`);
  } else if(pc && pc.ok) notes.push(`<li>The pad and its side slopes stay inside the mapped appraisal parcel.</li>`);
  if(soil){
    const f = E.SOIL_FACTORS[soil.cls];
    notes.push(`<li>Mapped soil: ${esc(soil.name)} (NRCS SSURGO). Shrink and swell were set to ${Math.round(f.shrink * 100)}% and ${Math.round(f.swell * 100)}%, typical for ${f.label}.</li>`);
    if((soil.lep != null && soil.lep >= 6) || (soil.pi != null && soil.pi >= 35))
      notes.push(`<li class="warn">This soil is mapped as high shrink-swell clay${soil.pi != null ? ` (plasticity index about ${fmt(soil.pi, 0)})` : ""}. Pads on it often call for select fill or treatment; the geotechnical report sets that.</li>`);
  }
  if(res.slopesClipped) notes.push(`<li class="warn">The side slopes run past the edge of the area read, so the slope yards are low. Steepen the slopes or draw a smaller area.</li>`);
  if(res.padNoDataShare > 0.05) notes.push(`<li class="warn">About ${fmt(res.padNoDataShare * 100, 0)}% of the outline has no public ground data and isn't counted.</li>`);
  $("#result").innerHTML = `${head}
  <table class="nums">
    <tr><th>Cut (in place)</th><td>${yards(res.cutCY)} CY</td></tr>
    <tr><th>Fill (compacted)</th><td>${yards(res.fillCY)} CY</td></tr>
    ${res.stripCY > 0.5 ? `<tr><th>Topsoil strip</th><td>${yards(res.stripCY)} CY</td></tr>` : ""}
    <tr><th>Loose yards to haul</th><td>${yards(res.looseCY)} CY &middot; ${fmt(loads, 0)} load${loads === 1 ? "" : "s"} at ${fmt(truck, 0)} CY</td></tr>
    <tr><th>Finished grade at center</th><td>${fmt(res.finishAtCenter, 1)} ft${p.slopePct ? `, falling ${fmt(p.slopePct, 1)}% to the ${COMPASS[Math.round(p.slopeAz / 45) % 8]}` : ", flat"}${p.mode === "balance" ? " (balance)" : ""}</td></tr>
    <tr><th>Ground inside the outline</th><td>${fmt(res.ground.min, 1)} to ${fmt(res.ground.max, 1)} ft (${fmt(res.ground.relief, 1)} ft of relief)${(f => f && f.pct > 0.3 ? `; falls about ${fmt(f.pct, 1)}% to the ${compass(f.ux, f.uy)}` : "; nearly level")(groundFall(res))}</td></tr>
    <tr><th>Area</th><td>${fmt(res.padSqft, 0)} sq ft outline; ${fmt(res.disturbedSqft / SQFT_AC, 2)} acres worked with slopes</td></tr>
  </table>
  <p class="src-line">${esc(source())}</p>
  <ul class="notes">${notes.join("")}</ul>
  <div class="ctas">
    <a class="btn red" href="#" data-cta="topo">Request a topographic survey</a>
    <a class="btn" href="#" data-cta="stake">Stake this pad</a>
    <a class="btn" href="#" data-cta="verify">Verify the grading or get an as-built</a>
    <a class="btn ghost" href="#" data-cta="email">Email me this result</a>
  </div>
  <p class="hint tiny">Cut is in-place yards; fill is compacted yards. Import or export = fill &divide; (1 &minus; ${fmt(p.shrink * 100, 0)}% shrink) &minus; cut. Loose yards add ${fmt(p.swell * 100, 0)}% swell.</p>`;
}

const isBalanced = r => Math.abs(r.netCY) < Math.max(25, 0.03 * Math.max(r.cutCY, r.fillCY));

/* section A-A' along the fall line, or along the outline's longest side */
function drawSection(res){
  const pad = res.prep.pad, c = res.center, p = res.params; let ux, uy;
  if(p.slopePct){ const a = p.slopeAz * Math.PI / 180; ux = Math.sin(a); uy = Math.cos(a); }
  else {
    const f = groundFall(res);
    if(f && f.pct > 0.5){ ux = f.ux; uy = f.uy; }
    else { let best = 0; for(let i = 0; i < pad.length; i++){ const [x1, y1] = pad[i], [x2, y2] = pad[(i + 1) % pad.length], L0 = Math.hypot(x2 - x1, y2 - y1); if(L0 > best){ best = L0; ux = (x2 - x1) / L0; uy = (y2 - y1) / L0; } } }
  }
  let lo = Infinity, hi = -Infinity; for(const [x, y] of pad){ const t = (x - c[0]) * ux + (y - c[1]) * uy; lo = Math.min(lo, t); hi = Math.max(hi, t); }
  const ext = (hi - lo) * 0.3 + 20, g = S.grid, xmin = g.x0, xmax = g.x0 + g.nx * g.dx, ymin = g.ytop - g.ny * g.dy, ymax = g.ytop;
  const clamp = t => { const x = c[0] + ux * t, y = c[1] + uy * t; return x > xmin + g.dx && x < xmax - g.dx && y > ymin + g.dy && y < ymax - g.dy; };
  let t0 = lo - ext, t1 = hi + ext; while(!clamp(t0) && t0 < lo) t0 += 2; while(!clamp(t1) && t1 > hi) t1 -= 2;
  const A = [c[0] + ux * t0, c[1] + uy * t0], B = [c[0] + ux * t1, c[1] + uy * t1], P = S.frame.P;
  layers.section.clearLayers();
  const a = P.i(A), b = P.i(B); L.polyline([[a[1], a[0]], [b[1], b[0]]], {color: "#fff", weight: 2, dashArray: "6 6"}).addTo(layers.section);
  [[a, "A"], [b, "A′"]].forEach(([q, t]) => L.marker([q[1], q[0]], {icon: L.divIcon({className: "sec-lbl", html: t, iconSize: [22, 22]})}).addTo(layers.section));
  const pts = E.section(res, A, B, 240);
  const vals = pts.flatMap(q => [q.ground, q.grade]).filter(v => v != null && isFinite(v));
  let zmin = Math.min(...vals), zmax = Math.max(...vals); const padZ = Math.max(1, (zmax - zmin) * 0.15); zmin -= padZ; zmax += padZ;
  const W = 900, H = 260, ml = 54, mr = 14, mt = 14, mb = 34, Lx = pts[pts.length - 1].s;
  const sx = s => ml + s / Lx * (W - ml - mr), sy = z => mt + (zmax - z) / (zmax - zmin) * (H - mt - mb);
  const path = key => { let d = "", pen = false; for(const q of pts){ const v = q[key]; if(v == null || !isFinite(v)){ pen = false; continue; } d += (pen ? "L" : "M") + sx(q.s).toFixed(1) + " " + sy(v).toFixed(1); pen = true; } return d; };
  let shade = "";
  for(let i = 0; i < pts.length - 1; i++){ const q = pts[i], r = pts[i + 1]; if(q.grade == null || r.grade == null || q.ground == null || r.ground == null) continue;
    const fill = (q.grade + r.grade) > (q.ground + r.ground);
    shade += `<path d="M${sx(q.s)} ${sy(q.ground)}L${sx(r.s)} ${sy(r.ground)}L${sx(r.s)} ${sy(r.grade)}L${sx(q.s)} ${sy(q.grade)}Z" fill="${fill ? "rgba(214,72,60,.35)" : "rgba(60,120,214,.35)"}"/>`; }
  const ticks = []; const step = niceStep((zmax - zmin) / 4); for(let z = Math.ceil(zmin / step) * step; z <= zmax; z += step) ticks.push(`<line x1="${ml}" x2="${W - mr}" y1="${sy(z)}" y2="${sy(z)}" class="gl"/><text x="${ml - 6}" y="${sy(z) + 4}" text-anchor="end">${fmt(z, step < 1 ? 1 : 0)}</text>`);
  const xt = []; const xs = niceStep(Lx / 5); for(let s = 0; s <= Lx; s += xs) xt.push(`<text x="${sx(s)}" y="${H - 12}" text-anchor="middle">${fmt(s, 0)} ft</text>`);
  const exag = ((H - mt - mb) / (zmax - zmin)) / ((W - ml - mr) / Lx);
  $("#sectionPlot").innerHTML = `<svg viewBox="0 0 ${W} ${H}" class="sec" role="img" aria-label="Section A to A prime: existing ground and finished grade">
    ${ticks.join("")}${xt.join("")}${shade}
    <path d="${path("ground")}" class="ground"/><path d="${path("grade")}" class="grade"/>
    <text x="${ml + 4}" y="${mt + 12}" class="lbl">A</text><text x="${W - mr - 4}" y="${mt + 12}" text-anchor="end" class="lbl">A′</text>
  </svg><p class="hint tiny"><span class="k ground"></span> Existing ground (public lidar) &nbsp; <span class="k grade"></span> Finished grade and side slopes &nbsp; Vertical scale exaggerated about ${fmt(Math.max(1, exag), 0)}&times;.</p>`;
}
// least-squares plane through the ground inside the outline: which way and how steeply it falls
function groundFall(res){
  const g = S.grid, ins = res.prep.inside; let n = 0, sx = 0, sy = 0, sz = 0, sxx = 0, syy = 0, sxy = 0, sxz = 0, syz = 0;
  for(let j = 0; j < g.ny; j++) for(let i = 0; i < g.nx; i++){ const k = j * g.nx + i, z = g.z[k]; if(!ins[k] || !(z === z)) continue;
    const x = g.x0 + (i + .5) * g.dx, y = g.ytop - (j + .5) * g.dy; n++; sx += x; sy += y; sz += z; sxx += x * x; syy += y * y; sxy += x * y; sxz += x * z; syz += y * z; }
  if(n < 6) return null;
  const mx = sx / n, my = sy / n, mz = sz / n, Cxx = sxx / n - mx * mx, Cyy = syy / n - my * my, Cxy = sxy / n - mx * my, Cxz = sxz / n - mx * mz, Cyz = syz / n - my * mz, D = Cxx * Cyy - Cxy * Cxy;
  if(!D) return null; const a = (Cxz * Cyy - Cyz * Cxy) / D, b = (Cyz * Cxx - Cxz * Cxy) / D, m = Math.hypot(a, b); if(!m) return null;
  return {pct: m * 100, ux: -a / m, uy: -b / m};
}
const niceStep = v => { const p = Math.pow(10, Math.floor(Math.log10(v || 1))), m = v / p; return (m < 1.5 ? 1 : m < 3 ? 2 : m < 7 ? 5 : 10) * p; };

/* haul planner */
["truckCY", "trucks", "miles", "hours", "price"].forEach(id => $("#" + id).addEventListener("input", () => { if(S.res){ drawHaul(); drawResult(S.res); } }));
function drawHaul(){
  const r = S.res; if(!r) return; const bank = Math.abs(r.netCY);
  if(isBalanced(r)){ $("#haulOut").innerHTML = `<p>The site balances, so no trucks cross the gate. Dirt still moves on site from cut to fill.</p>`; return; }
  const h = E.haul(r.looseCY, {truckCY: num("truckCY", 14), trucks: num("trucks", 2), miles: num("miles", 5), hours: num("hours", 9), pricePerCY: num("price", 0), bankCY: bank});
  $("#haulOut").innerHTML = `<table class="nums">
    <tr><th>${r.netCY > 0 ? "Import" : "Export"}</th><td>${yards(bank)} in-place CY &middot; ${yards(r.looseCY)} loose CY</td></tr>
    <tr><th>Loads</th><td>${fmt(h.loads, 0)}</td></tr>
    <tr><th>Round trip</th><td>about ${fmt(h.cycleMin, 0)} min (${fmt(num("miles", 5), 1)} mi each way, 25 mph average, 15 min to load and dump)</td></tr>
    <tr><th>Trips per truck a day</th><td>${fmt(h.tripsPerTruckDay, 0)}</td></tr>
    <tr><th>Working days</th><td>about ${fmt(h.days, 1)} with ${fmt(num("trucks", 2), 0)} truck${num("trucks", 2) > 1 ? "s" : ""}</td></tr>
    ${h.cost ? `<tr><th>At your price</th><td>about $${fmt(sig(h.cost, 3), 0)}</td></tr>` : ""}
  </table>`;
}

/* ===== Downloads ===== */
function citation(kind){
  const L0 = S.lidar, d = new Date().toISOString().slice(0, 10), zone = ZONES[$("#zone").value];
  const src = S.coarse || !L0 ? "USGS 3DEP seamless elevation (coarser public grid, about 10 m, at this site)" : `USGS 3DEP lidar, project ${L0.project}${L0.year ? `, flown ${L0.year}` : ""}${L0.ql ? `, ${L0.ql}` : ""}, ${L0.gsd || 1} m DEM`;
  return [`Existing ground from public lidar: ${src}. Agency: U.S. Geological Survey, 3D Elevation Program. Public domain.`,
    `Read from the 3DEP dynamic elevation service at about a ${fmt(S.frame.resM, 1)} m grid on ${d}. ${kind}.`,
    `Horizontal: ${zone.name}. Vertical: NAVD88, US survey feet.`,
    `Prepared by ASC Site Grade Check (txasc.com). This is public data, not a field survey.`,
    `ASC flies current data and checks it on the ground against field shots and benchmarks. Request a field-verified topo at txasc.com.`];
}
function toSP(){ const P = S.frame.P, code = "EPSG:" + $("#zone").value; return (x, y) => { const [lng, lat] = P.i([x, y]); return proj4("EPSG:4326", code, [lng, lat]); }; }
function save(name, text, type){ const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], {type})); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); }
const fileBase = () => "ASC-grade-check-" + (S.center ? `${S.center[1].toFixed(4)}_${S.center[0].toFixed(4)}` : "site");
$("#dlDxf").addEventListener("click", () => {
  if(!S.gridUS) return; const ci = parseFloat($("#cint").value) || 1, major = ci >= 2 ? 10 : 5, f = toSP();
  const lines = E.contours(S.gridUS, ci).map(l => Object.assign(l, {major: Math.abs(l.z / major - Math.round(l.z / major)) < 1e-6}));
  const g = S.grid, [ex, ny] = f(g.x0, g.ytop - g.ny * g.dy - 20);
  save(fileBase() + "-contours.dxf", X.dxf(lines, f, {lines: citation(`${ci} ft contours`), outline: S.pad, noteAt: [ex, ny], textH: 3}), "application/dxf");
});
$("#dlXml").addEventListener("click", () => { if(!S.gridUS) return; save(fileBase() + "-surface.xml", X.landxml(S.gridUS, toSP(), {lines: citation("TIN surface"), zoneName: ZONES[$("#zone").value].name, epsg: $("#zone").value, date: new Date().toISOString().slice(0, 10)}, 60000), "application/xml"); });
$("#dlCsv").addEventListener("click", () => { if(!S.gridUS) return; save(fileBase() + "-points.csv", X.csv(S.gridUS, toSP(), {lines: citation("Grid points, P,N,E,Z,D")}, 60000), "text/csv"); });
$("#printBtn").addEventListener("click", () => window.print());

/* ===== Requests (demo: shown, never sent) ===== */
const CTA = {topo: "Request a topographic survey", stake: "Stake this pad", verify: "Verify the grading or get an as-built", email: "Email me this result"};
document.addEventListener("click", e => {
  const a = e.target.closest("[data-cta]"); if(!a) return; e.preventDefault(); const kind = a.dataset.cta, r = S.res;
  const packet = r ? {tool: "site_grade_check", request: kind, kind_of_area: $("#kind").value, place: S.pt ? S.pt.label : null,
    outline_geojson: {type: "Polygon", coordinates: [S.outline.concat([S.outline[0]]).map(([x, y]) => [+x.toFixed(7), +y.toFixed(7)])]},
    inputs: Object.assign({}, r.params, {section_in: r.params.section * 12, topsoil_in: r.params.topsoil * 12}),
    results: {finish_ft: +r.finishAtCenter.toFixed(2), cut_cy: Math.round(r.cutCY), fill_cy: Math.round(r.fillCY), net_cy: Math.round(r.netCY), loose_cy: Math.round(r.looseCY), strip_cy: Math.round(r.stripCY)},
    source: source(), parcel: S.parcel ? {county: S.parcel.county, prop_id: S.parcel.propId} : null, soil: S.soil ? S.soil.name : null} : null;
  $("#modalH").textContent = CTA[kind] || "Request";
  $("#modalBody").innerHTML = `<form class="req" onsubmit="return false">
    <div class="grid2"><label class="lab">Name<input autocomplete="name"></label><label class="lab">Company<input autocomplete="organization"></label>
    <label class="lab">Email<input type="email" autocomplete="email"></label><label class="lab">Phone<input type="tel" autocomplete="tel"></label></div>
    <label class="lab">Anything we should know<textarea rows="3"></textarea></label>
    <button class="btn red" type="button" disabled>Send (turned off in the demo)</button>
  </form>
  <p class="hint">In the live tool, this goes to ASC with the outline, inputs, results and source line already filled in:</p>
  <pre>${esc(JSON.stringify(packet, null, 2))}</pre>`;
  $("#modal").hidden = false;
});
$("#modalX").addEventListener("click", () => $("#modal").hidden = true);
$("#modal").addEventListener("click", e => { if(e.target.id === "modal") $("#modal").hidden = true; });

/* ?ll=lat,lng opens straight to a place (handy for demos) */
const ll = new URLSearchParams(location.search).get("ll"); if(ll){ const p = parseCoords(ll); if(p){ $("#q").value = ll; goTo(p); } }
window.__grade = S; // for testing in the console
window.__gradeOutline = ring => { setDrawing(false); clearOutline(); S.outline = ring.slice(); S.closed = true; updDraw(); map.fitBounds(L.polygon(ring.map(([x, y]) => [y, x])).getBounds(), {padding: [40, 40]}); };
})();

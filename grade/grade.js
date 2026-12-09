/* ASC Site Grade Check (demo). Static page: every lookup goes from the visitor's browser to a public service.
   Rules kept: no prices from ASC, no turnaround times, no equipment brands, no client names, every number labeled
   approximate, and every result names its elevation source (lidar only where it really is lidar). */
"use strict";
(function(){
const E = window.GradeEngine, X = window.GradeExport;
if(!window.L){ // the map library didn't load: say so instead of showing an empty box
  const m = document.getElementById("map");
  if(m) m.innerHTML = '<p class="maperr">The map couldn\'t load. Check your connection and reload the page.</p>';
  return;
}
const CONFIG = {
  geocoder: "https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer",
  parcels: "https://feature.geographic.texas.gov/arcgis/rest/services/Parcels/stratmap_land_parcels_48_most_recent/MapServer",
  dem: "https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer",
  lidarIndex: "https://index.nationalmap.gov/arcgis/rest/services/3DEPElevationIndex/MapServer/8",
  sda: "https://SDMDataAccess.sc.egov.usda.gov/Tabular/post.rest",
  imagery: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
  labels: "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}",
  maxAcres: 25, minSqft: 400, minWidthFt: 8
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
// yards: 3 significant figures on lidar, 2 on the coarse 10 m model (it can't support more)
const yards = v => { v = Math.abs(v); if(v < 10) return fmt(v, 0); return fmt(sig(v, S.src === "lidar" && v >= 1000 ? 3 : 2), 0); };
const isPhone = () => window.matchMedia("(max-width: 980px)").matches;

/* fetch with a timeout per try, retries with backoff, and an outside signal that cancels everything */
class Timeout extends Error { constructor(){ super("timeout"); this.name = "Timeout"; } }
async function fetchTry(url, opt, ms, outer){
  const ctl = new AbortController(); let timedOut = false;
  const t = setTimeout(() => { timedOut = true; ctl.abort(); }, ms), stop = () => ctl.abort();
  if(outer){ if(outer.aborted) ctl.abort(); else outer.addEventListener("abort", stop); }
  try { const r = await fetch(url, Object.assign({}, opt || {}, {signal: ctl.signal})); if(!r.ok){ const e = new Error("HTTP " + r.status); e.status = r.status; throw e; } return r; }
  catch(e){ if(outer && outer.aborted){ const a = new Error("cancelled"); a.name = "Cancelled"; throw a; } if(timedOut) throw new Timeout(); throw e; }
  finally { clearTimeout(t); if(outer) outer.removeEventListener("abort", stop); }
}
async function fetchRetry(url, opt, times, outer, onTry){
  let last;
  for(let k = 0; k < times.length; k++){
    if(onTry) onTry(k);
    try { return await fetchTry(url, opt, times[k], outer); }
    catch(e){ last = e; if(e.name === "Cancelled" || (e.status && e.status < 500)) throw e; if(k < times.length - 1) await sleep(1000 * Math.pow(2, k)); }
  }
  throw last;
}
const getJSON = async (url, opt, ms, outer) => (await fetchRetry(url, opt, [ms || 15000, (ms || 15000) * 1.5], outer)).json();

/* ===== State ===== */
const S = {pt: null, parcel: null, outline: [], closed: false, drawing: false, res: null, grid: null, gridUS: null, frame: null, lidar: null,
  src: "lidar", soil: null, soilFailed: false, edited: {}, overlay: null, findId: 0, runId: 0, ctl: null, running: false, parcelDownUntil: 0};

/* ===== Map ===== */
const map = L.map("map", {zoomControl: true, attributionControl: true, keyboard: true}).setView([31.2, -99.3], 6);
L.tileLayer(CONFIG.imagery, {maxZoom: 21, maxNativeZoom: 19, attribution: "Imagery: Esri, Maxar, Earthstar Geographics"}).addTo(map);
L.tileLayer(CONFIG.labels, {maxZoom: 21, maxNativeZoom: 19, opacity: 0.8}).addTo(map);
const layers = {parcel: L.layerGroup().addTo(map), draw: L.layerGroup().addTo(map), section: L.layerGroup().addTo(map), pin: L.layerGroup().addTo(map)};
map.getContainer().setAttribute("aria-label", "Map. While drawing: arrow keys move, plus and minus zoom, Enter adds a corner at the crosshair, Backspace undoes, Escape finishes.");

let busyTimer = null;
function busy(on, msg){
  $("#busy").hidden = !on; clearInterval(busyTimer);
  if(!on) return;
  const t0 = Date.now(), base = msg || "Working";
  const tick = () => { const s = Math.round((Date.now() - t0) / 1000); $("#busyMsg").textContent = base + (s >= 3 ? ` (${s} s)` : "");
    $("#busyNote").textContent = s >= 8 ? "The USGS service is often slow the first time an area is read. It usually answers within 30 seconds." : ""; };
  tick(); busyTimer = setInterval(tick, 1000);
}
function busyText(msg){ if(!$("#busy").hidden) busy(true, msg); }

/* ===== Texas ===== */
const inTexas = (lat, lng) => window.TEXAS_RING ? E.inPoly(lng, lat, window.TEXAS_RING) : (lat >= 25.8 && lat <= 36.6 && lng >= -106.7 && lng <= -93.5);
// another state named at the end ("Austin, MN", "Dallas, Georgia"); two-letter codes only after a comma, so "Elm Ct" still passes
const OTHER_STATES = /((^|[,\s])(alabama|alaska|arizona|arkansas|california|colorado|connecticut|delaware|florida|georgia|hawaii|idaho|illinois|indiana|iowa|kansas|kentucky|louisiana|maine|maryland|massachusetts|michigan|minnesota|mississippi|missouri|montana|nebraska|nevada|new hampshire|new jersey|new mexico|new york|north carolina|north dakota|ohio|oklahoma|oregon|pennsylvania|rhode island|south carolina|south dakota|tennessee|utah|vermont|virginia|washington|west virginia|wisconsin|wyoming|mexico)|,\s*(AL|AK|AZ|AR|CA|CO|CT|DE|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|UT|VT|VA|WA|WV|WI|WY))\.?(\s+\d{5}(-\d{4})?)?\s*$/i;
const OUTSIDE = "Site Grade Check covers Texas. That point is outside the state.";

/* ===== Step 1: find ===== */
function parseCoords(s){
  const m = s.match(/^\s*(-?\d{1,3}(?:\.\d+)?)\s*[, ]\s*(-?\d{1,3}(?:\.\d+)?)\s*$/); if(!m) return null;
  let a = +m[1], b = +m[2]; if(Math.abs(a) > 90) [a, b] = [b, a]; if(b > 0 && a < 40) b = -b;
  if(Math.abs(a) > 90 || Math.abs(b) > 180) return null;
  return {lat: a, lng: b, label: `${a.toFixed(5)}, ${b.toFixed(5)}`};
}
async function geocode(text){
  const j = await getJSON(CONFIG.geocoder + "/findAddressCandidates?" + qs({SingleLine: text, f: "json", maxLocations: 3, countryCode: "USA", outFields: "Match_addr,Addr_type,Region", searchExtent: "-106.7,25.8,-93.5,36.6"}), null, 12000);
  const oneWord = !/[\s,\d]/.test(text.trim());
  const c = (j.candidates || []).filter(x => x.score >= (oneWord ? 95 : 80) && (!x.attributes || !x.attributes.Region || x.attributes.Region === "Texas"))[0];
  if(!c) return null;
  return {lat: c.location.y, lng: c.location.x, label: (c.attributes || {}).Match_addr || c.address};
}
async function parcelAt(p){
  const d = 0.003, ext = [p.lng - d, p.lat - d, p.lng + d, p.lat + d].join(",");
  const r0 = await fetchTry(CONFIG.parcels + "/identify?" + qs({geometry: p.lng + "," + p.lat, geometryType: "esriGeometryPoint", sr: 4326, layers: "all:0", tolerance: 0,
    mapExtent: ext, imageDisplay: "600,600,96", returnGeometry: true, maxAllowableOffset: 0.000002, f: "json"}), null, 8000);
  const j = await r0.json(); if(j.error) throw new Error("parcel service error");
  const r = (j.results || [])[0]; if(!r) return null;
  const a = {}; for(const [k, v] of Object.entries(r.attributes || {})) a[k.toUpperCase()] = (v === "Null" || v === "") ? null : v;
  return {county: a.COUNTY, situs: a.SITUS_ADDR, acres: +a.LEGAL_AREA || null, propId: a.PROP_ID, rings: (r.geometry && r.geometry.rings) || []};
}
$("#findForm").addEventListener("submit", async e => {
  e.preventDefault(); const q = $("#q").value.trim(); if(!q) return;
  const id = ++S.findId; $("#findMsg").textContent = "Looking it up";
  try {
    let p = parseCoords(q);
    if(!p){
      if(OTHER_STATES.test(q)){ $("#findMsg").textContent = "Site Grade Check covers Texas. That address names another state."; return; }
      p = await geocode(q);
    }
    if(id !== S.findId) return;
    if(!p){ $("#findMsg").textContent = "That place didn't come up. Try a fuller address with the city, or paste coordinates."; return; }
    if(!inTexas(p.lat, p.lng)){ $("#findMsg").textContent = OUTSIDE; return; }
    await goTo(p);
  } catch(err){ if(id === S.findId) $("#findMsg").textContent = "The address service didn't answer. Try again, or paste coordinates."; }
});
function zoneFor(lat){ return lat >= 34.4 ? 2275 : lat >= 32.0 ? 2276 : lat >= 30.1 ? 2277 : lat >= 28.2 ? 2278 : 2279; }
async function goTo(p){
  const id = ++S.findId; cancelRun();
  S.pt = p; setDrawing(false); clearOutline(); layers.pin.clearLayers(); layers.parcel.clearLayers(); S.parcel = null;
  $("#parcelBox").hidden = true; $("#parcelBtn").disabled = true; $("#parcelWhy").textContent = "";
  L.circleMarker([p.lat, p.lng], {radius: 5, color: "#fff", weight: 2, fillColor: "#d0312d", fillOpacity: 1}).addTo(layers.pin);
  map.setView([p.lat, p.lng], 18); $("#findMsg").textContent = p.label; $("#zone").value = zoneFor(p.lat);
  $("#drawMsg").textContent = "Draw an outline on the map, place a box, or use the parcel. Up to 25 acres.";
  if(isPhone()) $("#map").scrollIntoView({behavior: "smooth", block: "start"});
  if(Date.now() < S.parcelDownUntil){ parcelDown(); return; }
  $("#parcelWhy").textContent = "Looking up the parcel";
  try {
    const pc = await parcelAt(p); if(id !== S.findId) return; // a newer Find won
    $("#parcelWhy").textContent = "";
    if(!pc || !pc.rings.length){ $("#parcelWhy").textContent = "No mapped parcel at that point. Draw the outline by hand."; return; }
    S.parcel = pc; const ring = largestRing(pc.rings);
    L.polygon(ring.map(([x, y]) => [y, x]), {color: "#ffd166", weight: 2, fill: false, dashArray: "6 4"}).addTo(layers.parcel);
    const acres = ringAcres(ring);
    $("#parcelBox").innerHTML = `<b>Appraisal parcel</b> ${pc.county ? esc(titleCase(pc.county)) + " County" : ""}${pc.propId ? " &middot; ID " + esc(pc.propId) : ""}<br>About ${fmt(acres, acres < 10 ? 2 : 1)} acres mapped. <span class="src">Source: TxGIO StratMap land parcels</span>`;
    $("#parcelBox").hidden = false; $("#parcelBtn").disabled = acres > CONFIG.maxAcres;
    if(acres > CONFIG.maxAcres) $("#parcelWhy").textContent = `The parcel is over ${CONFIG.maxAcres} acres. Draw the part you want to grade.`;
  } catch(_){ if(id === S.findId){ S.parcelDownUntil = Date.now() + 5 * 60000; parcelDown(); } }
}
function parcelDown(){ $("#parcelWhy").textContent = "The state parcel map isn't answering right now, so there's no parcel outline or property-line check. Draw the outline by hand."; }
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
const ringCenter = ringLL => ringLL.reduce((s, p) => [s[0] + p[0] / ringLL.length, s[1] + p[1] / ringLL.length], [0, 0]);
function ringFt(ringLL){ const c = ringCenter(ringLL), P = plane(c[1], c[0]); return ringLL.map(P.f); }
function ringAcres(ringLL){ return E.polyArea(ringFt(ringLL)) / SQFT_AC; }

/* ===== Step 2: draw ===== */
function setDrawing(on){
  S.drawing = on; $("#drawBtn").textContent = on ? "Finish the outline" : (S.outline.length ? "Redraw" : "Draw an outline");
  $("#drawBtn").classList.toggle("on", on); map.getContainer().style.cursor = on ? "crosshair" : "";
  $("#cross").hidden = !on;
  if(on) map.doubleClickZoom.disable(); else map.doubleClickZoom.enable();
}
function clearOutline(){ cancelRun(); S.outline = []; S.closed = false; layers.draw.clearLayers(); clearResult(); $("#runMsg").textContent = ""; updDraw(); }
// what's wrong with the outline, or null when it can be graded ("open" while it isn't closed yet)
function outlineProblem(){
  if(!S.closed || S.outline.length < 3) return "open";
  const ft = ringFt(S.outline), area = E.polyArea(ft), ac = area / SQFT_AC;
  if(E.selfIntersects(ft)) return "The outline crosses itself. Clear it and click the corners in order around the edge.";
  if(area < CONFIG.minSqft) return `That outline is about ${fmt(area, 0)} sq ft. Draw at least ${CONFIG.minSqft} sq ft.`;
  if(E.meanWidth(ft) < CONFIG.minWidthFt) return "That outline is too narrow to grade. Make it wider.";
  if(ac > CONFIG.maxAcres) return `About ${fmt(ac, 1)} acres. That's over the ${CONFIG.maxAcres}-acre limit for one check. Draw a smaller area.`;
  const c = ringCenter(S.outline); if(!inTexas(c[1], c[0])) return OUTSIDE;
  return null;
}
function updDraw(){
  layers.draw.clearLayers(); const ll = S.outline.map(([lng, lat]) => [lat, lng]);
  if(ll.length) (S.closed ? L.polygon(ll, {color: "#5ed1ff", weight: 2, fillOpacity: 0.06}) : L.polyline(ll, {color: "#5ed1ff", weight: 2, dashArray: "4 4"})).addTo(layers.draw);
  if(!S.closed) S.outline.forEach(([lng, lat], i) => L.circleMarker([lat, lng], {radius: i ? 4 : 7, color: "#5ed1ff", weight: 2, fillColor: i ? "#0a0f14" : "#5ed1ff", fillOpacity: 1})
    .on("click", ev => { if(i === 0 && S.drawing && S.outline.length >= 3){ L.DomEvent.stop(ev); closeOutline(); } }).addTo(layers.draw));
  $("#undoBtn").disabled = !S.outline.length || S.closed; $("#clearBtn").disabled = !S.outline.length;
  const bad = outlineProblem();
  $("#drawMsg").classList.toggle("bad", S.closed && !!bad);
  if(S.closed){ const ac = ringAcres(S.outline); $("#drawMsg").textContent = bad || `Outline closed: about ${fmt(ac * SQFT_AC, 0)} sq ft (${fmt(ac, 2)} acres).`; }
  else if(S.outline.length){ const ac = S.outline.length >= 3 ? ringAcres(S.outline) : 0;
    $("#drawMsg").textContent = `${S.outline.length} corner${S.outline.length > 1 ? "s" : ""}${ac ? `, about ${fmt(ac, 2)} acres so far` : ""}. Click the first corner, double-click, or press Escape to close.`; }
  $("#runBtn").disabled = !!bad || S.running;
}
function closeOutline(){
  if(S.outline.length < 3){ setDrawing(false); updDraw(); return; }
  S.closed = true; setDrawing(false); updDraw();
  if(isPhone() && !outlineProblem()) $("#s3").scrollIntoView({behavior: "smooth", block: "start"});
}
function addCorner(lng, lat){
  const n = S.outline.length;
  if(n){ // a double-click sends two clicks first: skip a corner on top of the last one
    const a = map.latLngToContainerPoint([S.outline[n - 1][1], S.outline[n - 1][0]]), b = map.latLngToContainerPoint([lat, lng]);
    if(a.distanceTo(b) < 6) return;
  }
  S.outline.push([lng, lat]); updDraw();
}
map.on("click", e => { if(S.drawing) addCorner(e.latlng.lng, e.latlng.lat); });
map.on("dblclick", e => { if(!S.drawing) return; L.DomEvent.stop(e); closeOutline(); });
// keyboard drawing: the crosshair sits at the map center
map.getContainer().addEventListener("keydown", e => {
  if(!S.drawing) return;
  if(e.key === "Enter" || e.key === " "){ e.preventDefault(); const c = map.getCenter(); addCorner(c.lng, c.lat); $("#drawLive").textContent = `Corner ${S.outline.length} added.`; }
  else if(e.key === "Backspace"){ e.preventDefault(); S.outline.pop(); updDraw(); $("#drawLive").textContent = `${S.outline.length} corners.`; }
  else if(e.key === "Escape"){ e.preventDefault(); closeOutline(); $("#drawLive").textContent = S.closed ? "Outline closed." : "Drawing stopped."; }
});
$("#drawBtn").addEventListener("click", () => {
  if(S.drawing){ closeOutline(); return; }
  clearOutline(); setDrawing(true);
  $("#drawMsg").textContent = "Click the corners on the map. With a keyboard: Tab to the map, move with the arrow keys, and press Enter to add a corner at the crosshair.";
});
$("#undoBtn").addEventListener("click", () => { S.outline.pop(); updDraw(); });
$("#clearBtn").addEventListener("click", () => { setDrawing(false); clearOutline(); $("#drawMsg").textContent = "Cleared. Draw an outline, place a box, or use the parcel."; });
$("#parcelBtn").addEventListener("click", () => {
  if(!S.parcel) return; setDrawing(false); clearOutline(); const r = largestRing(S.parcel.rings).slice();
  if(r.length > 1 && r[0][0] === r[r.length - 1][0] && r[0][1] === r[r.length - 1][1]) r.pop();
  setOutline(r);
});
// place a box of a set size at the found point, or the map center
$("#boxBtn").addEventListener("click", () => {
  const w = parseFloat($("#boxW").value), l = parseFloat($("#boxL").value);
  if(!(w >= 10 && w <= 2000 && l >= 10 && l <= 2000)){ $("#drawMsg").textContent = "Box sides run from 10 to 2,000 ft."; $("#drawMsg").classList.add("bad"); return; }
  const c = S.pt && map.getBounds().contains([S.pt.lat, S.pt.lng]) ? [S.pt.lng, S.pt.lat] : [map.getCenter().lng, map.getCenter().lat];
  const P = plane(c[1], c[0]), hw = w / 2, hl = l / 2;
  setDrawing(false); clearOutline();
  setOutline([[-hw, -hl], [hw, -hl], [hw, hl], [-hw, hl]].map(P.i));
});
function setOutline(ring){ S.outline = ring; S.closed = true; updDraw(); map.fitBounds(L.polygon(ring.map(([x, y]) => [y, x])).getBounds(), {padding: [40, 40]}); }

/* ===== Step 3: inputs ===== */
$("#kind").addEventListener("change", () => {
  const k = $("#kind").value, pond = k === "pond";
  if(pond){ if(!S.edited.cutH) $("#cutH").value = 4; if(!S.edited.fillH) $("#fillH").value = 4; }
  else { if(!S.edited.cutH) $("#cutH").value = 3; if(!S.edited.fillH) $("#fillH").value = 3; }
  if(k === "drive" && !S.edited.section) $("#section").value = 8;
  $("#pondRow").hidden = !pond; $("#gradeRows").hidden = pond; $("#sectionLab").hidden = pond; $("#fillLab").hidden = pond;
  $("#cutLabT").textContent = pond ? "Side slope (H:1)" : "Cut slope (H:1)";
  clearResult();
});
function setMode(m){ document.querySelectorAll('input[name="mode"]').forEach(r => r.checked = r.value === m); $("#elevRow").hidden = m !== "elev"; }
document.querySelectorAll('input[name="mode"]').forEach(r => r.addEventListener("change", () => setMode(r.value)));
$("#slopeKind").addEventListener("change", () => { const on = $("#slopeKind").value === "slope"; $("#slopeRow1").hidden = !on; $("#slopeRow2").hidden = !on; });
["shrink", "swell", "cutH", "fillH", "section"].forEach(id => $("#" + id).addEventListener("input", () => S.edited[id] = true));
const raw = id => { const s = $("#" + id).value.trim(); return s === "" ? null : parseFloat(s); };
// read and check every input: {p} when good, {err} with a plain line when not
function params(){
  const pond = $("#kind").value === "pond", mode = pond ? "elev" : document.querySelector('input[name="mode"]:checked').value, sloped = !pond && $("#slopeKind").value === "slope";
  const v = {shrink: raw("shrink"), swell: raw("swell"), section: pond ? 0 : raw("section"), topsoil: raw("topsoil"), cutH: raw("cutH"), fillH: pond ? 4 : raw("fillH"),
    slopePct: sloped ? raw("slopePct") : 0, target: pond ? raw("pondBottom") : (mode === "elev" ? raw("target") : null), depth: pond ? raw("pondDepth") : null};
  const need = (val, lo, hi, what) => (val == null || !isFinite(val) || val < lo || val > hi) ? `${what} runs from ${fmt(lo, 0)} to ${fmt(hi, 0)}.` : null;
  const slopeOk = (val, what) => (val == null || !isFinite(val) || (val !== 0 && (val < 0.5 || val > 20))) ? `${what} is 0 (a vertical edge) or from 0.5:1 to 20:1.` : null;
  const err = need(v.shrink, -10, 50, "Shrink (%)") || need(v.swell, 0, 100, "Swell (%)") || need(v.section, 0, 48, "Slab or paving section (in)")
    || need(v.topsoil, 0, 24, "Topsoil strip (in)") || slopeOk(v.cutH, pond ? "Side slope" : "Cut slope") || slopeOk(v.fillH, "Fill slope")
    || (sloped ? need(v.slopePct, 0, 20, "Slope (%)") : null)
    || (pond && v.target == null ? need(v.depth, 1, 40, "Pond depth (ft)") : null)
    || (pond && !(v.cutH > 0) ? "A pond needs a side slope from 0.5:1 to 20:1." : null)
    || (!pond && mode === "elev" && v.target == null ? "Enter a finished grade elevation, or choose Balance the dirt." : null)
    || (v.target != null && !isFinite(v.target) ? "That elevation isn't a number." : null);
  if(err) return {err};
  return {p: {mode, pond, depth: v.depth, target: v.target, slopePct: v.slopePct || 0, slopeAz: parseFloat($("#slopeAz").value) || 180,
    section: v.section / 12, topsoil: v.topsoil / 12, cutH: v.cutH, fillH: v.fillH, shrink: v.shrink / 100, swell: v.swell / 100}};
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
// cellM: the grid to read at. 1 m on lidar; 3 m on the 10 m model (the service interpolates; downloads thin back to 10 m)
async function fetchGround(outline, cellM, signal){
  const lngs = outline.map(p => p[0]), lats = outline.map(p => p[1]);
  const c = [(Math.min(...lngs) + Math.max(...lngs)) / 2, (Math.min(...lats) + Math.max(...lats)) / 2], P = plane(c[1], c[0]);
  const wM = (Math.max(...lngs) - Math.min(...lngs)) * P.mLng, hM = (Math.max(...lats) - Math.min(...lats)) * P.mLat;
  const margin = Math.min(150, Math.max(35, 0.4 * Math.max(wM, hM)));
  const west = Math.min(...lngs) - margin / P.mLng, east = Math.max(...lngs) + margin / P.mLng, south = Math.min(...lats) - margin / P.mLat, north = Math.max(...lats) + margin / P.mLat;
  const W = (east - west) * P.mLng, H = (north - south) * P.mLat, res = Math.max(cellM, Math.max(W, H) / 1400);
  const nx = Math.max(8, Math.round(W / res)), ny = Math.max(8, Math.round(H / res));
  const url = CONFIG.dem + "/exportImage?" + qs({bbox: [west, south, east, north].join(","), bboxSR: 4326, imageSR: 4326, size: nx + "," + ny, format: "tiff", pixelType: "F32",
    noData: -9999, interpolation: "RSP_BilinearInterpolation", compression: "None", f: "image"});
  const r = await fetchRetry(url, null, [30000, 45000, 45000], signal, k => { if(k) busyText(`Asking USGS again (try ${k + 1} of 3)`); });
  const tif = parseTiff(await r.arrayBuffer()), N = tif.W * tif.H, z = new Float32Array(N), zUS = new Float32Array(N);
  let valid = 0;
  // -9999 is the no-data value asked for. An exact 0.0 only comes back as fill outside coverage (or flattened sea), so it's dropped too.
  for(let i = 0; i < N; i++){ const v = tif.data[i]; const bad = v < -1000 || v > 9000 || v === 0; z[i] = bad ? NaN : v * M_FT; zUS[i] = bad ? NaN : v * M_USFT; if(!bad) valid++; }
  if(valid < N * 0.5) throw new Error("no elevation coverage here");
  const geo = {nx: tif.W, ny: tif.H, x0: (west - c[0]) * P.fLng, ytop: (north - c[1]) * P.fLat, dx: (east - west) * P.fLng / tif.W, dy: (north - south) * P.fLat / tif.H};
  return {P, bounds: [[south, west], [north, east]], resM: (east - west) * P.mLng / tif.W, grid: Object.assign({z}, geo), gridUS: Object.assign({z: zUS}, geo)};
}
// which lidar covers the point: {project, year, gsd, ql}; null when none (the 10 m model); {failed:true} when the index didn't answer
async function fetchLidar(c, signal){
  try {
    const j = await getJSON(CONFIG.lidarIndex + "/query?" + qs({geometry: c[0] + "," + c[1], geometryType: "esriGeometryPoint", inSR: 4326, spatialRel: "esriSpatialRelIntersects",
      outFields: "project,collect_start,collect_end,dem_gsd_meters,ql", returnGeometry: false, orderByFields: "collect_end DESC", f: "json"}), null, 10000, signal);
    if(j.error) return {failed: true};
    const f = j.features && j.features[0] && j.features[0].attributes; if(!f) return null;
    return {project: f.project, year: f.collect_end ? new Date(f.collect_end).getUTCFullYear() : null, gsd: f.dem_gsd_meters, ql: f.ql};
  } catch(e){ if(e.name === "Cancelled") throw e; return {failed: true}; }
}
async function fetchSoil(outline, signal){
  const ring = outline.concat([outline[0]]), wkt = "POLYGON((" + ring.map(p => p[0].toFixed(6) + " " + p[1].toFixed(6)).join(",") + "))";
  const q = `~DeclareGeometry(@aoi)~
select @aoi = geometry::STGeomFromText('${wkt}', 4326).MakeValid()
select top 4 P.mukey, mu.muname, sum(P.mupolygongeo.STIntersection(@aoi).STArea()) as a,
 (select top 1 ch.lep_r from component c join chorizon ch on ch.cokey=c.cokey where c.mukey=P.mukey and c.majcompflag='Yes' order by c.comppct_r desc, ch.hzdept_r asc) as lep,
 (select top 1 ch.pi_r from component c join chorizon ch on ch.cokey=c.cokey where c.mukey=P.mukey and c.majcompflag='Yes' order by c.comppct_r desc, ch.hzdept_r asc) as pi
from mupolygon P join mapunit mu on mu.mukey=P.mukey where P.mupolygongeo.STIntersects(@aoi)=1 group by P.mukey, mu.muname order by a desc`;
  const j = await getJSON(CONFIG.sda, {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify({format: "JSON+COLUMNNAME", query: q})}, 15000, signal);
  const rows = (j.Table || []).slice(1).map(r => ({name: r[1], area: +r[2] || 0, lep: r[3] == null ? null : +r[3], pi: r[4] == null ? null : +r[4]}));
  if(!rows.length) return null;
  const tot = rows.reduce((s, r) => s + r.area, 0) || 1, top = rows[0], withData = rows.find(r => r.lep != null || r.pi != null);
  return {name: top.name, share: top.area / tot, cls: E.soilClass(top.name), lep: withData ? withData.lep : null, pi: withData ? withData.pi : null, dataFrom: withData ? withData.name : null};
}

/* the elevation source, in words: lidar only where the USGS index says lidar */
const SRC = {
  lidar: {legend: "Existing ground (USGS 3DEP lidar)", surface: "Existing ground (USGS 3DEP lidar)", code: "LIDAR", what: "public lidar"},
  coarse: {legend: "Existing ground (USGS 10 m model, not lidar)", surface: "Existing ground (USGS 10 m model, not lidar)", code: "DEM10M", what: "the USGS 10 m elevation model, not lidar"},
  unknown: {legend: "Existing ground (USGS 3DEP)", surface: "Existing ground (USGS 3DEP, source grid not confirmed)", code: "DEM", what: "USGS 3DEP elevation data, source grid not confirmed"}
};

/* ===== Step 4: run ===== */
$("#runBtn").addEventListener("click", run);
$("#cancelBtn").addEventListener("click", () => { cancelRun(); $("#runMsg").textContent = "Stopped. Press Check the grade to try again."; updDraw(); });
function cancelRun(){ S.runId++; if(S.ctl){ S.ctl.abort(); S.ctl = null; } if(S.running){ S.running = false; busy(false); } }
async function run(){
  if(S.running || outlineProblem()) return;
  const chk = params(); if(chk.err){ $("#runMsg").innerHTML = `<span class="bad">${esc(chk.err)}</span>`; if(!/elevation|depth|Pond/.test(chk.err)) $("#more").open = true; return; }
  const id = ++S.runId, ctl = new AbortController(); S.ctl = ctl; S.running = true; $("#runBtn").disabled = true;
  $("#runMsg").textContent = "";
  try {
    const key = JSON.stringify(S.outline);
    if(S.frameKey !== key){
      const lngs = S.outline.map(p => p[0]), lats = S.outline.map(p => p[1]), c = [(Math.min(...lngs) + Math.max(...lngs)) / 2, (Math.min(...lats) + Math.max(...lats)) / 2];
      busy(true, "Checking which public elevation data covers the site");
      const lidar = await fetchLidar(c, ctl.signal); if(id !== S.runId) return;
      const src = lidar && lidar.failed ? "unknown" : (!lidar || (lidar.gsd && lidar.gsd > 1.5)) ? "coarse" : "lidar";
      busy(true, src === "lidar" ? "Reading the public lidar" : "Reading the USGS elevation model");
      let soilFailed = false;
      const [ground, soil] = await Promise.all([fetchGround(S.outline, src === "coarse" ? 3 : 1, ctl.signal),
        fetchSoil(S.outline, ctl.signal).catch(e => { if(e.name === "Cancelled") throw e; soilFailed = true; return null; })]);
      if(id !== S.runId) return;
      Object.assign(S, {frame: ground, grid: ground.grid, gridUS: ground.gridUS, lidar, src, soil, soilFailed, frameKey: key, center: c});
      setSoilFactors();
    }
    const again = params(); if(again.err) throw new Error("input:" + again.err);
    const P = S.frame.P, pad = S.outline.map(P.f), p = again.p;
    // the finished grade has to sit somewhere near the ground
    if(!p.pond && p.mode === "elev"){ const g = E.groundStats(E.prepare(S.grid, pad));
      if(g && (p.target < g.min - 100 || p.target > g.max + 100)) throw new Error(`input:The ground here runs ${fmt(g.min, 1)} to ${fmt(g.max, 1)} ft. Enter a finished grade within 100 ft of that.`); }
    if(p.pond && p.target != null){ const rim = E.rimLow(S.grid, pad);
      if(rim != null && (p.target > rim - 1 || p.target < rim - 60)) throw new Error(`input:The low point on the rim is about ${fmt(rim, 1)} ft. Set a bottom 1 to 60 ft below it, or leave it blank and use the depth.`); }
    busy(true, "Working out the yards"); await sleep(30); if(id !== S.runId) return;
    const res = E.run(S.grid, pad, p);
    if(!res.ok){ $("#runMsg").innerHTML = `<span class="bad">${/ground/.test(res.reason) ? "There's no public elevation data inside that outline." : "Enter a finished grade elevation."}</span>`; return; }
    S.res = res; S.pad = pad;
    $("#groundHere").textContent = fmt(E.sample(S.grid, res.center[0], res.center[1]), 1) + " ft";
    drawHeat(res); drawResult(res); drawSection(res); drawHaul(); $("#s4").hidden = false; $("#detail").hidden = false;
    $("#s4").scrollIntoView({behavior: "smooth", block: "nearest"});
  } catch(e){
    if(id !== S.runId || e.name === "Cancelled") return;
    const input = /^input:/.test(e.message), cover = /coverage/.test(e.message);
    const msg = input ? esc(e.message.slice(6))
      : cover ? "Public elevation data doesn't cover enough of this area to work out yards."
      : e.name === "Timeout" ? "The USGS elevation service didn't answer in time. It's often slow the first time an area is read, and a second try usually works."
      : e.status ? `The USGS elevation service returned an error (${e.status}). Try again in a minute.`
      : "The USGS elevation service couldn't be reached. Check your connection and try again.";
    $("#runMsg").innerHTML = `<span class="bad">${msg}</span>${input || cover ? "" : ' <button class="btn small" type="button" id="retryBtn">Try again</button>'}`;
    const rb = $("#retryBtn"); if(rb) rb.addEventListener("click", run);
  } finally {
    if(id === S.runId){ S.running = false; S.ctl = null; busy(false); updDraw(); }
  }
}
function setSoilFactors(){
  if(S.soil){ const f = E.SOIL_FACTORS[S.soil.cls]; if(!S.edited.shrink) $("#shrink").value = Math.round(f.shrink * 100); if(!S.edited.swell) $("#swell").value = Math.round(f.swell * 100);
    $("#soilNote").textContent = `Set from the mapped soil (${S.soil.name}; typical for ${f.label}). Change them if you know better.`; }
  else $("#soilNote").textContent = S.soilFailed ? "The NRCS soil map didn't answer, so shrink and swell are typical values. Change them if you know the soil."
    : "No mapped soil here, so shrink and swell are typical values. Change them if you know the soil.";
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
  if(S.src === "unknown") return "Rough estimate from public USGS 3DEP elevation data. The USGS lidar index didn't answer, so the source grid isn't confirmed. A topographic survey gives a true surface.";
  if(S.src === "coarse") return "Rough estimate from the USGS 10 m elevation model, not lidar. The USGS index shows no public lidar at this site, so small grade changes don't show. A topographic survey gives a true surface.";
  return `Estimate from public lidar (USGS 3DEP, ${L0.project}${L0.year ? `, flown ${L0.year}` : ""}, ${L0.gsd ? fmt(L0.gsd, 0) + " m" : "1 m"} grid). A topographic survey sets final quantities.`;
}
const rough = () => S.src !== "lidar" ? `<span class="rough">Rough</span> ` : "";
function drawResult(res){
  const p = res.params, net = res.netCY, balanced = !p.pond && isBalanced(res);
  const hv = haulVals(), truck = hv.err ? 14 : hv.truckCY, loads = balanced ? 0 : Math.ceil(res.looseCY / truck);
  let head;
  if(p.pond) head = `<div class="big exp">${rough()}Dig about ${yards(res.cutCY)} CY<small>in-place yards excavated and hauled off</small></div>`;
  else if(balanced) head = `<div class="big bal">${rough()}Import and export cancel<small>the cut, after ${fmt(p.shrink * 100, 0)}% shrink, about makes the compacted fill</small></div>`;
  else if(net > 0) head = `<div class="big imp">${rough()}Import about ${yards(net)} CY<small>in-place yards brought to the site</small></div>`;
  else head = `<div class="big exp">${rough()}Export about ${yards(-net)} CY<small>in-place yards hauled off</small></div>`;
  const pc = propertyCheck(res), soil = S.soil, notes = [];
  if(pc && !pc.ok){
    if(pc.padSqft > 50) notes.push(`<li class="warn">Part of the outline sits outside the mapped appraisal parcel.</li>`);
    if(pc.sqft > 50) notes.push(`<li class="warn">At ${p.cutH}:1 and ${p.fillH}:1, the side slopes reach about ${fmt(sig(pc.sqft, 2), 0)} sq ft past the parcel line${pc.side ? `, mostly on the ${pc.side} side` : ""}. That usually means a retaining wall, steeper slopes or grading rights from the neighbor.</li>`);
  } else if(pc && pc.ok) notes.push(`<li>${p.pond ? "The pond stays" : "The pad and its side slopes stay"} inside the mapped appraisal parcel.</li>`);
  else if(Date.now() < S.parcelDownUntil) notes.push(`<li>The state parcel map didn't answer, so there's no property-line check on this run.</li>`);
  if(soil){
    const f = E.SOIL_FACTORS[soil.cls];
    notes.push(`<li>Mapped soil: ${esc(soil.name)} (NRCS SSURGO). Shrink and swell were set to ${Math.round(f.shrink * 100)}% and ${Math.round(f.swell * 100)}%, typical for ${f.label}.</li>`);
    if((soil.lep != null && soil.lep >= 6) || (soil.pi != null && soil.pi >= 35))
      notes.push(`<li class="warn">This soil is mapped as high shrink-swell clay${soil.pi != null ? ` (plasticity index about ${fmt(soil.pi, 0)})` : ""}. Pads on it often call for select fill or treatment; the geotechnical report sets that.</li>`);
  } else if(S.soilFailed) notes.push(`<li class="warn">The NRCS soil map didn't answer, so shrink and swell are typical values, not set from the soil.</li>`);
  if(!p.pond && (p.cutH === 0 || p.fillH === 0)) notes.push(`<li>A 0 slope means a vertical edge, as with a retaining wall. The wall itself isn't in these yards.</li>`);
  if(res.slopesClipped) notes.push(`<li class="warn">The side slopes run past the edge of the area read, so the slope yards are low. Steepen the slopes or draw a smaller area.</li>`);
  if(res.padNoDataShare > 0.05) notes.push(`<li class="warn">About ${fmt(res.padNoDataShare * 100, 0)}% of the outline has no public ground data and isn't counted.</li>`);
  const fall = groundFall(res);
  const groundRow = `<tr><th>Ground inside the outline</th><td>${fmt(res.ground.min, 1)} to ${fmt(res.ground.max, 1)} ft (${fmt(res.ground.relief, 1)} ft of relief)${fall && fall.pct > 0.3 ? `; falls about ${fmt(fall.pct, 1)}% to the ${compass(fall.ux, fall.uy)}` : fall ? "; nearly level" : ""}</td></tr>`;
  const areaRow = `<tr><th>Area</th><td>${fmt(res.padSqft, 0)} sq ft outline; ${fmt(res.disturbedSqft / SQFT_AC, 2)} acres worked${p.pond ? "" : " with slopes"}</td></tr>`;
  const haulRow = balanced ? `<tr><th>Trucks at the gate</th><td>None. Dirt moves on site from cut to fill.</td></tr>`
    : `<tr><th>Loose yards to haul</th><td>${yards(res.looseCY)} CY &middot; ${fmt(loads, 0)} load${loads === 1 ? "" : "s"} at ${fmt(truck, 0)} CY</td></tr>`;
  const strip = res.stripCY > 0.5 ? `<tr><th>Topsoil strip</th><td>${yards(res.stripCY)} CY</td></tr>` : "";
  const acft = res.storageCF / SQFT_AC;
  const rows = p.pond ? `
    <tr><th>Excavation (in place)</th><td>${yards(res.cutCY)} CY</td></tr>${strip}${haulRow}
    <tr><th>Bottom elevation</th><td>${fmt(res.finishAtCenter, 1)} ft, ${fmt(p.rim - res.finishAtCenter, 1)} ft below the low point on the rim (${fmt(p.rim, 1)} ft)</td></tr>
    <tr><th>Storage to the low rim</th><td>about ${fmt(sig(acft, 2), acft < 1 ? 2 : 1)} acre-feet (${fmt(sig(res.storageCF, 2), 0)} cu ft)</td></tr>
    ${groundRow}${areaRow}` : `
    <tr><th>Cut (in place)</th><td>${yards(res.cutCY)} CY</td></tr>
    <tr><th>Fill (compacted)</th><td>${yards(res.fillCY)} CY</td></tr>${strip}${haulRow}
    <tr><th>Finished grade at center</th><td>${fmt(res.finishAtCenter, 1)} ft${p.slopePct ? `, falling ${fmt(p.slopePct, 1)}% to the ${COMPASS[Math.round(p.slopeAz / 45) % 8]}` : ", flat"}${p.mode === "balance" ? " (balance)" : ""}</td></tr>
    ${groundRow}${areaRow}`;
  $("#result").innerHTML = `${head}
  <table class="nums">${rows}</table>
  <p class="src-line">${esc(source())}</p>
  <ul class="notes">${notes.join("")}</ul>
  <div class="ctas">
    <a class="btn red" href="#" data-cta="topo">Request a topographic survey</a>
    <a class="btn" href="#" data-cta="stake">${p.pond ? "Stake this pond" : "Stake this pad"}</a>
    <a class="btn" href="#" data-cta="verify">Verify the grading or get an as-built</a>
    <a class="btn ghost" href="#" data-cta="email">Email me this result</a>
  </div>
  <p class="hint tiny">${p.pond ? `Excavation is in-place yards. The bottom is flat, with ${p.cutH}:1 side slopes down from the outline. Loose yards add ${fmt(p.swell * 100, 0)}% swell.`
    : `Cut is in-place yards; fill is compacted yards. Import or export = fill &divide; (1 &minus; ${fmt(p.shrink * 100, 0)}% shrink) &minus; cut. Loose yards add ${fmt(p.swell * 100, 0)}% swell.`}</p>`;
  $("#printHead").textContent = `Site Grade Check · ${S.pt ? S.pt.label : "Texas site"} · ${new Date().toLocaleDateString("en-US", {year: "numeric", month: "long", day: "numeric"})}`;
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
  [[a, "A"], [b, "A′"]].forEach(([q, t]) => L.marker([q[1], q[0]], {icon: L.divIcon({className: "sec-lbl", html: t, iconSize: [22, 22]}), keyboard: false}).addTo(layers.section));
  const pts = E.section(res, A, B, 240);
  const vals = pts.flatMap(q => [q.ground, q.grade]).filter(v => v != null && isFinite(v));
  let zmin = Math.min(...vals), zmax = Math.max(...vals); const padZ = Math.max(1, (zmax - zmin) * 0.15); zmin -= padZ; zmax += padZ;
  // a narrower drawing on a phone keeps the labels readable once it's scaled to the screen
  const W = isPhone() ? 330 : 900, H = isPhone() ? 260 : 260, ml = isPhone() ? 46 : 54, mr = 14, mt = 14, mb = 34, Lx = pts[pts.length - 1].s;
  const sx = s => ml + s / Lx * (W - ml - mr), sy = z => mt + (zmax - z) / (zmax - zmin) * (H - mt - mb);
  const path = key => { let d = "", pen = false; for(const q of pts){ const v = q[key]; if(v == null || !isFinite(v)){ pen = false; continue; } d += (pen ? "L" : "M") + sx(q.s).toFixed(1) + " " + sy(v).toFixed(1); pen = true; } return d; };
  let shade = "";
  for(let i = 0; i < pts.length - 1; i++){ const q = pts[i], r = pts[i + 1]; if(q.grade == null || r.grade == null || q.ground == null || r.ground == null) continue;
    const fill = (q.grade + r.grade) > (q.ground + r.ground);
    shade += `<path d="M${sx(q.s)} ${sy(q.ground)}L${sx(r.s)} ${sy(r.ground)}L${sx(r.s)} ${sy(r.grade)}L${sx(q.s)} ${sy(q.grade)}Z" fill="${fill ? "rgba(214,72,60,.35)" : "rgba(60,120,214,.35)"}"/>`; }
  const ticks = []; const step = niceStep((zmax - zmin) / 4); for(let z = Math.ceil(zmin / step) * step; z <= zmax; z += step) ticks.push(`<line x1="${ml}" x2="${W - mr}" y1="${sy(z)}" y2="${sy(z)}" class="gl"/><text x="${ml - 6}" y="${sy(z) + 4}" text-anchor="end">${fmt(z, step < 1 ? 1 : 0)}</text>`);
  const xt = []; const xs = niceStep(Lx / (isPhone() ? 3 : 5)); for(let s = 0; s <= Lx; s += xs) xt.push(`<text x="${sx(s)}" y="${H - 12}" text-anchor="middle">${fmt(s, 0)} ft</text>`);
  const exag = ((H - mt - mb) / (zmax - zmin)) / ((W - ml - mr) / Lx);
  $("#sectionPlot").innerHTML = `<svg viewBox="0 0 ${W} ${H}" class="sec" role="img" aria-label="Section A to A prime: existing ground and ${p.pond ? "pond excavation" : "finished grade"}">
    ${ticks.join("")}${xt.join("")}${shade}
    <path d="${path("ground")}" class="ground"/><path d="${path("grade")}" class="grade"/>
    <text x="${ml + 4}" y="${mt + 12}" class="lbl">A</text><text x="${W - mr - 4}" y="${mt + 12}" text-anchor="end" class="lbl">A′</text>
  </svg><p class="hint tiny"><span class="k ground"></span> ${SRC[S.src].legend} &nbsp; <span class="k grade"></span> ${p.pond ? "Pond bottom and side slopes" : "Finished grade and side slopes"} &nbsp; Vertical scale exaggerated about ${fmt(Math.max(1, exag), 0)}&times;.</p>`;
}
// least-squares plane through the ground inside the outline: which way and how steeply it falls (null when it can't be read)
function groundFall(res){
  const g = S.grid, ins = res.prep.inside; let n = 0, sx = 0, sy = 0, sz = 0, sxx = 0, syy = 0, sxy = 0, sxz = 0, syz = 0;
  for(let j = 0; j < g.ny; j++) for(let i = 0; i < g.nx; i++){ const k = j * g.nx + i, z = g.z[k]; if(!ins[k] || !(z === z)) continue;
    const x = g.x0 + (i + .5) * g.dx, y = g.ytop - (j + .5) * g.dy; n++; sx += x; sy += y; sz += z; sxx += x * x; syy += y * y; sxy += x * y; sxz += x * z; syz += y * z; }
  if(n < 20) return null;
  const mx = sx / n, my = sy / n, mz = sz / n, Cxx = sxx / n - mx * mx, Cyy = syy / n - my * my, Cxy = sxy / n - mx * my, Cxz = sxz / n - mx * mz, Cyz = syz / n - my * mz, D = Cxx * Cyy - Cxy * Cxy;
  if(!(D > 1e-3 * Math.max(Cxx, Cyy) * Math.max(Cxx, Cyy))) return null; // cells nearly in a line: no plane to fit
  const a = (Cxz * Cyy - Cyz * Cxy) / D, b = (Cyz * Cxx - Cxz * Cxy) / D, m = Math.hypot(a, b); if(!m || m > 2) return null;
  return {pct: m * 100, ux: -a / m, uy: -b / m};
}
const niceStep = v => { const p = Math.pow(10, Math.floor(Math.log10(v || 1))), m = v / p; return (m < 1.5 ? 1 : m < 3 ? 2 : m < 7 ? 5 : 10) * p; };

/* haul planner */
function haulVals(){
  const v = {truckCY: raw("truckCY"), trucks: raw("trucks"), miles: raw("miles"), hours: raw("hours"), price: raw("price")};
  const bad = (x, lo, hi) => x == null || !isFinite(x) || x < lo || x > hi;
  v.err = bad(v.truckCY, 1, 40) ? "Truck size runs from 1 to 40 CY." : bad(v.trucks, 1, 100) ? "Trucks run from 1 to 100." : bad(v.miles, 0, 200) ? "One-way miles run from 0 to 200."
    : bad(v.hours, 1, 24) ? "Hours a day run from 1 to 24." : (v.price != null && bad(v.price, 0, 1000)) ? "Price per yard runs from 0 to 1,000." : null;
  return v;
}
["truckCY", "trucks", "miles", "hours", "price"].forEach(id => $("#" + id).addEventListener("input", () => { if(S.res){ drawHaul(); if(!haulVals().err) drawResult(S.res); } }));
function drawHaul(){
  const r = S.res; if(!r) return; const bank = Math.abs(r.netCY), v = haulVals();
  if(v.err){ $("#haulOut").innerHTML = `<p class="bad">${esc(v.err)}</p>`; return; }
  if(!r.params.pond && isBalanced(r)){ $("#haulOut").innerHTML = `<p>The site balances, so no trucks cross the gate. Dirt still moves on site from cut to fill.</p>`; return; }
  const h = E.haul(r.looseCY, {truckCY: v.truckCY, trucks: v.trucks, miles: v.miles, hours: v.hours, pricePerCY: v.price || 0, bankCY: bank});
  $("#haulOut").innerHTML = `<table class="nums">
    <tr><th>${r.netCY > 0 ? "Import" : "Export"}</th><td>${yards(bank)} in-place CY &middot; ${yards(r.looseCY)} loose CY</td></tr>
    <tr><th>Loads</th><td>${fmt(h.loads, 0)}</td></tr>
    <tr><th>Round trip</th><td>about ${fmt(h.cycleMin, 0)} min (${fmt(v.miles, 1)} mi each way, 25 mph average, 15 min to load and dump)</td></tr>
    <tr><th>Trips per truck a day</th><td>${fmt(h.tripsPerTruckDay, 0)}</td></tr>
    <tr><th>Working days</th><td>about ${fmt(h.days, 1)} with ${fmt(v.trucks, 0)} truck${v.trucks > 1 ? "s" : ""}</td></tr>
    ${h.cost ? `<tr><th>At your price</th><td>about $${fmt(sig(h.cost, 3), 0)}</td></tr>` : ""}
  </table>`;
}

/* ===== Downloads ===== */
function citation(kind){
  const L0 = S.lidar, d = new Date().toISOString().slice(0, 10), zone = ZONES[$("#zone").value];
  const src = S.src === "lidar" ? `USGS 3DEP lidar, project ${L0.project}${L0.year ? `, flown ${L0.year}` : ""}${L0.ql ? `, ${L0.ql}` : ""}, ${L0.gsd || 1} m DEM`
    : S.src === "coarse" ? "USGS 3DEP 1/3 arc-second (about 10 m) elevation model. The USGS index shows no public lidar at this site; this is NOT lidar"
    : "USGS 3DEP elevation data. The lidar index didn't answer, so the source grid isn't confirmed";
  const how = S.src === "lidar" ? `Read at about a ${fmt(S.frame.resM, 1)} m grid` : "Points thinned to about the 10 m source spacing; contours interpolated from it";
  return [`Existing ground: ${src}. Agency: U.S. Geological Survey, 3D Elevation Program. Public domain.`,
    `${how}, from the 3DEP elevation service on ${d}. ${kind}.`,
    `Horizontal: ${zone.name}. Vertical: NAVD88, US survey feet.`,
    `Prepared by ASC Site Grade Check (txasc.com). This is public data, not a field survey.`];
}
// off lidar, hand out points at about the 10 m source spacing, not the interpolated read grid
function downloadGrid(){
  const g = S.gridUS; if(S.src === "lidar") return g;
  const st = Math.max(1, Math.round(10 / S.frame.resM)), h = st >> 1; if(st === 1) return g;
  const nx = Math.floor(g.nx / st), ny = Math.floor(g.ny / st), z = new Float32Array(nx * ny);
  for(let j = 0; j < ny; j++) for(let i = 0; i < nx; i++) z[j * nx + i] = g.z[(j * st + h) * g.nx + i * st + h];
  // new cell centers land on the sampled cells
  return {nx, ny, dx: g.dx * st, dy: g.dy * st, x0: g.x0 + (h + 0.5 - st / 2) * g.dx, ytop: g.ytop - (h + 0.5 - st / 2) * g.dy, z};
}
function toSP(){ const P = S.frame.P, code = "EPSG:" + $("#zone").value; return (x, y) => { const [lng, lat] = P.i([x, y]); return proj4("EPSG:4326", code, [lng, lat]); }; }
function save(name, text, type){ const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], {type})); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); }
const fileBase = () => "ASC-grade-check-" + (S.src === "lidar" ? "lidar-" : S.src === "coarse" ? "usgs10m-" : "usgs-") + (S.center ? `${S.center[1].toFixed(4)}_${S.center[0].toFixed(4)}` : "site");
function canDownload(){
  if(!S.gridUS) return false;
  if(!window.proj4){ $("#dlMsg").textContent = "The coordinate library didn't load, so files can't be made. Reload the page and try again."; return false; }
  $("#dlMsg").textContent = ""; return true;
}
$("#dlDxf").addEventListener("click", () => {
  if(!canDownload()) return; const ci = parseFloat($("#cint").value) || 1, major = ci >= 2 ? 10 : 5, f = toSP();
  const lines = E.contours(S.gridUS, ci).map(l => Object.assign(l, {major: Math.abs(l.z / major - Math.round(l.z / major)) < 1e-6}));
  const g = S.grid, [ex, ny] = f(g.x0, g.ytop - g.ny * g.dy - 20);
  save(fileBase() + "-contours.dxf", X.dxf(lines, f, {lines: citation(`${ci} ft contours`), outline: S.pad, noteAt: [ex, ny], textH: 3}), "application/dxf");
});
$("#dlXml").addEventListener("click", () => { if(!canDownload()) return; save(fileBase() + "-surface.xml", X.landxml(downloadGrid(), toSP(), {lines: citation("TIN surface"), surfaceName: SRC[S.src].surface, zoneName: ZONES[$("#zone").value].name, epsg: $("#zone").value, date: new Date().toISOString().slice(0, 10)}, 60000), "application/xml"); });
$("#dlCsv").addEventListener("click", () => { if(!canDownload()) return; save(fileBase() + "-points.csv", X.csv(downloadGrid(), toSP(), {code: SRC[S.src].code}, 60000), "text/csv"); });
$("#dlTxt").addEventListener("click", () => {
  if(!canDownload()) return;
  save(fileBase() + "-source.txt", citation("Source note for the contour, surface and point files").concat(["", `Point file columns: P,N,E,Z,D. D is ${SRC[S.src].code}: ${SRC[S.src].what}.`]).join("\r\n") + "\r\n", "text/plain");
});
$("#printBtn").addEventListener("click", () => window.print());

/* ===== Requests (demo: shown, never sent) ===== */
const CTA = {topo: "Request a topographic survey", stake: "Stake this pad", verify: "Verify the grading or get an as-built", email: "Email me this result"};
let lastFocus = null;
document.addEventListener("click", e => {
  const a = e.target.closest("[data-cta]"); if(!a) return; e.preventDefault(); const kind = a.dataset.cta, r = S.res;
  const packet = r ? {tool: "site_grade_check", request: kind, kind_of_area: $("#kind").value, place: S.pt ? S.pt.label : null,
    outline_geojson: {type: "Polygon", coordinates: [S.outline.concat([S.outline[0]]).map(([x, y]) => [+x.toFixed(7), +y.toFixed(7)])]},
    inputs: Object.assign({}, r.params, {section_in: r.params.section * 12, topsoil_in: r.params.topsoil * 12}),
    results: {finish_ft: +r.finishAtCenter.toFixed(2), cut_cy: Math.round(r.cutCY), fill_cy: Math.round(r.fillCY), net_cy: Math.round(r.netCY), loose_cy: Math.round(r.looseCY), strip_cy: Math.round(r.stripCY),
      storage_acft: r.params.pond ? +(r.storageCF / SQFT_AC).toFixed(2) : undefined},
    elevation_source: S.src, source: source(), parcel: S.parcel ? {county: S.parcel.county, prop_id: S.parcel.propId} : null, soil: S.soil ? S.soil.name : null} : null;
  $("#modalH").textContent = (kind === "stake" && r && r.params.pond) ? "Stake this pond" : (CTA[kind] || "Request");
  $("#modalBody").innerHTML = `<form class="req" onsubmit="return false">
    <div class="grid2"><label class="lab">Name<input autocomplete="name"></label><label class="lab">Company<input autocomplete="organization"></label>
    <label class="lab">Email<input type="email" autocomplete="email"></label><label class="lab">Phone<input type="tel" autocomplete="tel"></label></div>
    <label class="lab">Anything we should know<textarea rows="3"></textarea></label>
    <button class="btn red" type="button" disabled>Send (turned off in the demo)</button>
  </form>
  ${packet ? `<details class="more"><summary>What the live tool sends with the request</summary>
  <p class="hint">The outline, inputs, results and source line, already filled in:</p>
  <pre>${esc(JSON.stringify(packet, null, 2))}</pre></details>` : ""}`;
  lastFocus = a; $("#modal").hidden = false; $("#modalX").focus();
});
function closeModal(){ $("#modal").hidden = true; if(lastFocus && document.body.contains(lastFocus)) lastFocus.focus(); lastFocus = null; }
$("#modalX").addEventListener("click", closeModal);
$("#modal").addEventListener("click", e => { if(e.target.id === "modal") closeModal(); });
$("#modal").addEventListener("keydown", e => {
  if(e.key === "Escape"){ e.preventDefault(); closeModal(); return; }
  if(e.key !== "Tab") return;
  const f = [...$("#modal").querySelectorAll("button:not([disabled]), input, textarea, select, summary, a[href]")].filter(el => el.offsetParent !== null);
  if(!f.length) return; const first = f[0], last = f[f.length - 1];
  if(e.shiftKey && document.activeElement === first){ e.preventDefault(); last.focus(); }
  else if(!e.shiftKey && document.activeElement === last){ e.preventDefault(); first.focus(); }
});

/* ?ll=lat,lng opens straight to a place (handy for demos) */
const q0 = new URLSearchParams(location.search), ll = q0.get("ll");
if(ll){ const p = parseCoords(ll); if(p){ $("#q").value = ll; if(inTexas(p.lat, p.lng)) goTo(p); else $("#findMsg").textContent = OUTSIDE; } }
if(q0.get("test") === "1"){ // hooks for automated tests only
  window.__grade = S;
  window.__gradeOutline = ring => { setDrawing(false); clearOutline(); setOutline(ring.slice()); };
}
})();

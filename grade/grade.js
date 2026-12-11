/* ASC Site Grade Check (demo). Static page: every lookup goes from the visitor's browser to a public service.
   Rules kept: no prices from ASC, no turnaround times, no equipment brands, no client names, every number labeled
   approximate, and every answer names its elevation source (lidar only where it really is lidar).
   Layout: the map leads; the rail shows one step at a time (Find, Outline, Plan, Answer). */
"use strict";
(function(){
const E = window.GradeEngine, X = window.GradeExport, G = window.GradeSite;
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
  structures: "https://services2.arcgis.com/FiaPA4ga0iQKduv3/arcgis/rest/services/USA_Structures_View/FeatureServer/0",
  water: "https://services.arcgis.com/P3ePLMYs2RVChkJx/arcgis/rest/services/USA_Detailed_Water_Bodies/FeatureServer/0",
  flood: "https://hazards.fema.gov/arcgis/rest/services/public/NFHL/MapServer/28",
  imageryExport: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/export",
  // "How close is it?": one real ASC field check, e.g. {text: "On a 2.1 acre pad near ..., this check came within ... CY (...%) of ASC's field shots."}.
  // null shows a marked placeholder until ASC supplies its own numbers.
  proof: null,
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
const netYards = v => Math.abs(v) < .1 && Math.abs(v) > 1e-8 ? "&lt;0.1" : Math.abs(v) < 10 ? fmt(Math.abs(v), 1) : yards(v);
const isPhone = () => window.matchMedia("(max-width: 900px)").matches;
const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const scrollTo = el => { if(el) el.scrollIntoView({behavior: calm() ? "auto" : "smooth", block: "start"}); };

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
const S = {step: "find", pt: null, parcel: null, outline: [], closed: false, drawing: false, res: null, grid: null, gridUS: null, frame: null, lidar: null,
  src: "lidar", hist: [], soil: null, soilFailed: false, feat: null, edited: {}, overlay: null, findId: 0, finding: false, runId: 0, ctl: null, running: false, parcelDownUntil: 0,
  areas: [], flood: null, picking: false, tour: false, conf: null, heatURL: null, secAnim: 0};

/* ===== Steps: one at a time in the rail ===== */
const ORDER = ["find", "outline", "plan", "answer"];
function reachable(st){
  if(st === "find") return true;
  if(st === "outline") return !!S.pt || S.outline.length > 0;
  if(st === "plan") return S.closed && !outlineProblem();
  return !!S.res;
}
function go(st, focus){
  if(!reachable(st)) return;
  S.step = st;
  document.querySelectorAll(".rail .step").forEach(el => el.hidden = el.dataset.step !== st);
  document.querySelectorAll("#progress button").forEach(b => {
    const k = ORDER.indexOf(b.dataset.go), cur = ORDER.indexOf(st);
    b.disabled = !reachable(b.dataset.go); b.classList.toggle("cur", b.dataset.go === st); b.classList.toggle("done", k < cur);
    if(b.dataset.go === st) b.setAttribute("aria-current", "step"); else b.removeAttribute("aria-current");
  });
  $("#rail").classList.toggle("wide", st === "answer");
  $("#phoneBar").hidden = st !== "answer" || !S.res; $("#mapwrap").dataset.step = st;
  $("#rail").scrollTop = 0;
  if(focus !== false){ const h = st === "answer" ? $("#result .answer-line") : document.querySelector(`.rail .step[data-step="${st}"] h2`); if(h){ h.setAttribute("tabindex", "-1"); h.focus({preventScroll: true}); } }
  // phone: the map comes first on the page. Outline needs the map in view; the answer brings its sheet up.
  if(isPhone()){ if(st === "outline") scrollTo($("#mapwrap")); else if(st === "answer") scrollTo($("#rail")); }
  setTimeout(() => map.invalidateSize(), 60);
}
function refreshProgress(){ document.querySelectorAll("#progress button").forEach(b => b.disabled = !reachable(b.dataset.go)); }
document.addEventListener("click", e => { const b = e.target.closest("[data-go]"); if(b && !b.disabled){ e.preventDefault(); go(b.dataset.go); } });

/* ===== Map ===== */
const map = L.map("map", {zoomControl: false, attributionControl: true, keyboard: true, zoomAnimation: !calm(), fadeAnimation: !calm(), markerZoomAnimation: !calm()}).setView([31.2, -99.3], 6);
L.control.zoom({position: "bottomright"}).addTo(map);
L.tileLayer(CONFIG.imagery, {maxZoom: 21, maxNativeZoom: 19, attribution: "Imagery: Esri, Maxar, Earthstar Geographics"}).addTo(map);
L.tileLayer(CONFIG.labels, {maxZoom: 21, maxNativeZoom: 19, opacity: 0.8}).addTo(map);
const layers = {parcel: L.layerGroup().addTo(map), areas: L.layerGroup().addTo(map), draw: L.layerGroup().addTo(map), section: L.layerGroup().addTo(map), labels: L.layerGroup().addTo(map), pin: L.layerGroup().addTo(map)};
map.getContainer().setAttribute("aria-label", "Map. While drawing: arrow keys move, plus and minus zoom, Enter adds a corner at the crosshair, Backspace undoes, Escape finishes.");
// clicks on the map overlays must not reach the map (no stray corners)
["#findForm", "#maptools", "#legend", "#busy", "#phoneBar", "#tourCap"].forEach(s => { L.DomEvent.disableClickPropagation($(s)); L.DomEvent.disableScrollPropagation($(s)); });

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

/* ===== Texas, and its State Plane zones (zones follow county lines) ===== */
const inRings = (lat, lng, rings) => rings.some(r => E.inPoly(lng, lat, r));
const inTexas = (lat, lng) => window.TEXAS_RING ? E.inPoly(lng, lat, window.TEXAS_RING) : (lat >= 25.8 && lat <= 36.6 && lng >= -106.7 && lng <= -93.5);
function zoneFor(lat, lng){
  for(const z of window.TX_ZONES || []) if(inRings(lat, lng, z.rings)) return z.epsg;
  return lat >= 34.4 ? 2275 : lat >= 32.0 ? 2276 : lat >= 30.1 ? 2277 : lat >= 28.2 ? 2278 : 2279; // off the generalized edge: nearest band
}
// another state named at the end ("Austin, MN", "Dallas, Georgia"). Two-letter codes only after a comma, so "Elm Ct" passes; "Gulf of Mexico" goes to the geocoder.
const OTHER_STATES = /((^|[,\s])(alabama|alaska|arizona|arkansas|california|colorado|connecticut|delaware|florida|georgia|hawaii|idaho|illinois|indiana|iowa|kansas|kentucky|louisiana|maine|maryland|massachusetts|michigan|minnesota|mississippi|missouri|montana|nebraska|nevada|new hampshire|new jersey|new mexico|new york|north carolina|north dakota|ohio|oklahoma|oregon|pennsylvania|rhode island|south carolina|south dakota|tennessee|utah|vermont|virginia|washington|west virginia|wisconsin|wyoming)|(^|[,\s])(washington,?\s+)?d\.?\s?c\.?|district of columbia|,\s*(AL|AK|AZ|AR|CA|CO|CT|DE|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|UT|VT|VA|WA|WV|WI|WY))\.?(\s+\d{5}(-\d{4})?)?\s*$/i;
const OUTSIDE = "Site Grade Check covers Texas. That point is outside the state.";

/* ===== Step 1: find ===== */
function parseCoords(s){
  const t = s.replace(/[°º]/g, " ").trim();
  const m = t.match(/^(-?\d{1,3}(?:\.\d+)?)\s*([NS])?\s*[, ]\s*(-?\d{1,3}(?:\.\d+)?)\s*([EW])?$/i); if(!m) return null;
  let a = +m[1], b = +m[3];
  if(m[2] && /s/i.test(m[2])) a = -Math.abs(a); if(m[4] && /w/i.test(m[4])) b = -Math.abs(b);
  if(Math.abs(a) > 90) [a, b] = [b, a]; if(b > 0 && a < 40 && !m[4]) b = -b;
  if(Math.abs(a) > 90 || Math.abs(b) > 180) return null;
  return {lat: a, lng: b, label: `${a.toFixed(5)}, ${b.toFixed(5)}`};
}
async function geocode(text){
  const j = await getJSON(CONFIG.geocoder + "/findAddressCandidates?" + qs({SingleLine: text, f: "json", maxLocations: 3, countryCode: "USA", outFields: "Match_addr,Addr_type,Region", searchExtent: "-106.7,25.8,-93.5,36.6"}), null, 12000);
  const oneWord = !/[\s,\d]/.test(text.trim());
  // business listings (POI) aren't sites: "Abc, TX" would land on a shop called Abc
  const c = (j.candidates || []).filter(x => x.score >= (oneWord ? 95 : 80) && (!x.attributes || ((!x.attributes.Region || x.attributes.Region === "Texas") && x.attributes.Addr_type !== "POI")))[0];
  if(!c) return null;
  let label = (c.attributes || {}).Match_addr || c.address;
  if(!label || /^Y:/.test(label)) label = `${c.location.y.toFixed(5)}, ${c.location.x.toFixed(5)}`; // the geocoder's raw "Y:.. X:.." label
  return {lat: c.location.y, lng: c.location.x, label};
}
async function parcelAt(p){
  const d = 0.003, ext = [p.lng - d, p.lat - d, p.lng + d, p.lat + d].join(",");
  const r0 = await fetchTry(CONFIG.parcels + "/identify?" + qs({geometry: p.lng + "," + p.lat, geometryType: "esriGeometryPoint", sr: 4326, layers: "all:0", tolerance: 0,
    mapExtent: ext, imageDisplay: "600,600,96", returnGeometry: true, maxAllowableOffset: 0.000002, f: "json"}), null, 3000);
  const j = await r0.json(); if(j.error) throw new Error("parcel service error");
  const r = (j.results || [])[0]; if(!r) return null;
  const a = {}; for(const [k, v] of Object.entries(r.attributes || {})) a[k.toUpperCase()] = (v === "Null" || v === "") ? null : v;
  return {county: a.COUNTY, situs: a.SITUS_ADDR, acres: +a.LEGAL_AREA || null, propId: a.PROP_ID, rings: (r.geometry && r.geometry.rings) || []};
}
function findSay(t){ $("#findMsg").textContent = t; $("#findMsg").classList.add("bad"); go("find", false); }
$("#findForm").addEventListener("submit", async e => {
  e.preventDefault(); const q = $("#q").value.trim(); if(!q || S.finding) return; // one lookup at a time
  const id = ++S.findId; S.finding = true; $("#findBtn").disabled = true; $("#findMsg").classList.remove("bad"); $("#findMsg").textContent = "Looking it up";
  try {
    let p = parseCoords(q);
    if(!p){
      if(OTHER_STATES.test(q)) return findSay("Site Grade Check covers Texas, and that address is outside it.");
      if(q.length < 4) return findSay("Type a fuller address, with the street and city.");
      p = await geocode(q);
    }
    if(id !== S.findId) return;
    if(!p) return findSay("That place didn't come up. Try a fuller address with the city, or paste coordinates.");
    if(!inTexas(p.lat, p.lng)) return findSay(OUTSIDE);
    $("#findMsg").classList.remove("bad"); $("#findMsg").textContent = p.label;
    goTo(p); // the parcel lookup carries on; Find is free again
  } catch(err){ if(id === S.findId) findSay("The address service didn't answer. Try again, or paste coordinates."); }
  finally { S.finding = false; $("#findBtn").disabled = false; }
});
async function goTo(p){
  const id = ++S.findId; cancelRun();
  S.pt = p; setDrawing(false); clearOutline(); S.hist = []; layers.pin.clearLayers(); layers.parcel.clearLayers(); S.parcel = null;
  $("#parcelBox").hidden = true; $("#parcelBtn").hidden = true; $("#parcelWhy").textContent = "";
  L.circleMarker([p.lat, p.lng], {radius: 6, color: "#fff", weight: 2, fillColor: "#d0312d", fillOpacity: 1}).addTo(layers.pin);
  map.setView([p.lat, p.lng], 18); $("#zone").value = zoneFor(p.lat, p.lng);
  $("#placeLine").textContent = p.label;
  go("outline");
  if(Date.now() < S.parcelDownUntil){ parcelDown(); return; }
  $("#parcelWhy").textContent = "Looking up the parcel";
  try {
    const pc = await parcelAt(p); if(id !== S.findId) return; // a newer Find won
    $("#parcelWhy").textContent = "";
    if(!pc || !pc.rings.length){ $("#parcelWhy").textContent = "No mapped parcel at that point."; return; }
    S.parcel = pc; const ring = largestRing(pc.rings);
    L.polygon(ring.map(([x, y]) => [y, x]), {color: "#ffd166", weight: 2, fill: false, dashArray: "6 4"}).addTo(layers.parcel);
    const acres = ringAcres(ring);
    $("#parcelBox").innerHTML = `<b>Appraisal parcel</b> ${pc.county ? esc(titleCase(pc.county)) + " County" : ""}${pc.propId ? " &middot; ID " + esc(pc.propId) : ""}<br>About ${fmt(acres, acres < 10 ? 2 : 1)} acres mapped. <span class="src">Source: TxGIO StratMap land parcels</span>`;
    $("#parcelBox").hidden = false; $("#parcelBtn").hidden = acres > CONFIG.maxAcres;
    if(acres > CONFIG.maxAcres) $("#parcelWhy").textContent = `The parcel is over ${CONFIG.maxAcres} acres. Draw the part you want to grade.`;
  } catch(_){ if(id === S.findId){ S.parcelDownUntil = Date.now() + 5 * 60000; parcelDown(); } }
}
function parcelDown(){ $("#parcelWhy").textContent = "The state parcel map isn't answering right now. Draw the outline on the map instead; there's no property-line check on this run."; }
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

/* ===== Step 2: outline ===== */
function setDrawing(on){
  S.drawing = on; map.getContainer().style.cursor = on ? "crosshair" : "";
  $("#cross").hidden = !on; $("#drawBtn").textContent = on ? "Drawing: click the corners" : (S.outline.length ? "Redraw" : "Draw on the map");
  if(on) map.doubleClickZoom.disable(); else map.doubleClickZoom.enable();
  updDraw();
}
function clearOutline(){ cancelRun(); if(S.outline.length) remember(); S.outline = []; S.closed = false; layers.draw.clearLayers(); clearResult(); $("#runMsg").textContent = ""; updDraw(); }
// what's wrong with the outline, or null when it can be graded ("open" while it isn't closed yet)
function outlineProblem(){
  if(!S.closed || S.outline.length < 3) return "open";
  const ft = ringFt(S.outline), area = E.polyArea(ft), ac = area / SQFT_AC;
  if(E.selfIntersects(ft)) return "The outline crosses itself. Clear it and click the corners in order around the edge.";
  if(area < CONFIG.minSqft) return `That outline is about ${fmt(area, 0)} sq ft. Draw at least ${CONFIG.minSqft} sq ft.`;
  if(E.meanWidth(ft) < CONFIG.minWidthFt) return "That outline is too narrow to grade. Make it wider.";
  if(ac > CONFIG.maxAcres) return `About ${fmt(ac, 1)} acres. That's over the ${CONFIG.maxAcres}-acre limit for one check. Draw a smaller area.`;
  if(!outlineInTexas(S.outline)) return "Part of that outline is outside Texas (another state, Mexico or the Gulf). Keep the outline inside the state.";
  return null;
}
// every corner, and points every few feet along each side, must be in Texas
function outlineInTexas(ring){
  for(let i = 0; i < ring.length; i++){
    const a = ring[i], b = ring[(i + 1) % ring.length], m = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.0002));
    for(let t = 0; t < m; t++){ const lng = a[0] + (b[0] - a[0]) * t / m, lat = a[1] + (b[1] - a[1]) * t / m; if(!inTexas(lat, lng)) return false; }
  }
  const c = ringCenter(ring); return inTexas(c[1], c[0]);
}
function updDraw(){
  layers.draw.clearLayers(); const ll = S.outline.map(([lng, lat]) => [lat, lng]);
  if(ll.length) (S.closed ? L.polygon(ll, {color: "#5ed1ff", weight: 2, fillOpacity: 0.06}) : L.polyline(ll, {color: "#5ed1ff", weight: 2, dashArray: "4 4"})).addTo(layers.draw);
  const shape = layers.draw.getLayers()[0];
  // corners: drag to move (open or closed); click the first one to close while drawing
  S.outline.forEach(([lng, lat], i) => {
    const first = i === 0 && !S.closed;
    const m = L.marker([lat, lng], {draggable: !S.running, keyboard: false, title: `Corner ${i + 1}: drag to move`,
      icon: L.divIcon({className: "corner" + (first ? " first" : ""), iconSize: [22, 22]})}).addTo(layers.draw);
    m.on("click", ev => { L.DomEvent.stop(ev); if(i === 0 && S.drawing && S.outline.length >= 3) closeOutline(); });
    m.on("dragstart", () => remember());
    m.on("drag", ev => { const q = ev.target.getLatLng(), ll2 = S.outline.map(([x, y]) => [y, x]); ll2[i] = [q.lat, q.lng]; if(shape) shape.setLatLngs(ll2); });
    m.on("dragend", ev => { const q = ev.target.getLatLng(); S.outline[i] = [q.lng, q.lat]; clearResult(); updDraw(); if(S.closed && !outlineProblem() && S.step !== "plan") go("plan", false); });
  });
  const bad = outlineProblem(), n = S.outline.length, ac = n >= 3 ? ringAcres(S.outline) : 0;
  // on-map count: corners and acres
  $("#maptools").hidden = !(S.drawing || n);
  $("#mapBadge").textContent = S.closed ? `${fmt(ac * SQFT_AC, 0)} sq ft · ${fmt(ac, 2)} ac` : `${n} corner${n === 1 ? "" : "s"}${ac ? ` · ${fmt(ac, 2)} ac` : ""}`;
  $("#undoBtn").hidden = !S.hist.length; $("#doneBtn").hidden = !S.drawing; $("#clearBtn").hidden = !n;
  $("#drawMsg").classList.toggle("bad", S.closed && !!bad);
  if(S.closed) $("#drawMsg").textContent = bad || `Outline closed: about ${fmt(ac * SQFT_AC, 0)} sq ft (${fmt(ac, 2)} acres).`;
  else if(n) $("#drawMsg").textContent = `${n} corner${n > 1 ? "s" : ""}. ${n < 3 ? "Add at least 3, then click" : "Click"} the first corner, double-click, or press Finish to close it.`;
  else if(S.drawing) $("#drawMsg").textContent = "Click the corners on the map. With a keyboard: Tab to the map, move with the arrow keys, and press Enter to add a corner at the crosshair.";
  const ok = !bad;
  $("#toPlan").disabled = !ok; $("#toPlan").classList.toggle("red", ok); $("#drawBtn").classList.toggle("red", !ok && !S.drawing); $("#drawBtn").classList.toggle("ghost", ok || S.drawing);
  $("#runBtn").disabled = !ok || S.running;
  refreshProgress();
}
// undo history: each change to the outline saves the shape before it
function remember(){ S.hist.push({outline: S.outline.map(p => p.slice()), closed: S.closed}); if(S.hist.length > 100) S.hist.shift(); }
function undo(){
  const h = S.hist.pop(); if(!h) return; cancelRun(); clearResult();
  S.outline = h.outline; S.closed = h.closed; if(!S.closed && !S.drawing) setDrawing(true);
  updDraw(); if(S.closed && !outlineProblem()) go("plan", false); else if(S.step !== "outline") go("outline", false);
  $("#drawLive").textContent = `${S.outline.length} corner${S.outline.length === 1 ? "" : "s"}.`;
}
function closeOutline(){
  if(S.outline.length < 3){
    if(S.drawing){ $("#drawMsg").textContent = "An outline needs at least 3 corners. Add another, or press Clear."; $("#drawMsg").classList.add("bad"); $("#drawLive").textContent = "An outline needs at least 3 corners."; return; }
    setDrawing(false); return;
  }
  remember(); S.closed = true; setDrawing(false);
  if(!outlineProblem()) go("plan");
}
function addCorner(lng, lat){
  const n = S.outline.length;
  if(n){ // a double-click sends two clicks first: skip a corner on top of the last one
    const a = map.latLngToContainerPoint([S.outline[n - 1][1], S.outline[n - 1][0]]), b = map.latLngToContainerPoint([lat, lng]);
    if(a.distanceTo(b) < 6) return;
  }
  remember(); S.outline.push([lng, lat]); updDraw();
}
map.on("click", e => { if(S.drawing && !S.picking) addCorner(e.latlng.lng, e.latlng.lat); });
map.on("dblclick", e => { if(!S.drawing) return; L.DomEvent.stop(e); closeOutline(); });
// keyboard drawing: the crosshair sits at the map center
map.getContainer().addEventListener("keydown", e => {
  if(!S.drawing) return;
  if(e.key === "Enter" || e.key === " "){ e.preventDefault(); const c = map.getCenter(); addCorner(c.lng, c.lat); $("#drawLive").textContent = `Corner ${S.outline.length} added.`; }
  else if(e.key === "Backspace"){ e.preventDefault(); undo(); }
  else if(e.key === "Escape"){ e.preventDefault(); closeOutline(); $("#drawLive").textContent = S.closed ? "Outline closed." : "Drawing stopped."; }
});
$("#drawBtn").addEventListener("click", () => {
  if(S.drawing){ closeOutline(); return; }
  clearOutline(); setDrawing(true);
  $("#drawMsg").textContent = "Click the corners on the map. With a keyboard: Tab to the map, move with the arrow keys, and press Enter to add a corner at the crosshair.";
  if(isPhone()) scrollTo($("#mapwrap"));
});
$("#undoBtn").addEventListener("click", undo);
$("#doneBtn").addEventListener("click", closeOutline);
$("#clearBtn").addEventListener("click", () => { setDrawing(false); clearOutline(); if(S.pt) go("outline", false); $("#drawMsg").textContent = "Cleared. Draw on the map, place a box, or use the parcel."; });
$("#parcelBtn").addEventListener("click", () => {
  if(!S.parcel) return; setDrawing(false); clearOutline(); const r = largestRing(S.parcel.rings).slice();
  if(r.length > 1 && r[0][0] === r[r.length - 1][0] && r[0][1] === r[r.length - 1][1]) r.pop();
  setOutline(r);
});
// place a box of a set size at the found point, or the map center
$("#boxBtn").addEventListener("click", () => {
  const w = raw("boxW"), l = raw("boxL");
  if(!(w >= 10 && w <= 2000 && l >= 10 && l <= 2000)){ $("#drawMsg").textContent = "Box sides run from 10 to 2,000 ft."; $("#drawMsg").classList.add("bad"); return; }
  const c = S.pt && map.getBounds().contains([S.pt.lat, S.pt.lng]) ? [S.pt.lng, S.pt.lat] : [map.getCenter().lng, map.getCenter().lat];
  const P = plane(c[1], c[0]), hw = w / 2, hl = l / 2;
  setDrawing(false); clearOutline();
  setOutline([[-hw, -hl], [hw, -hl], [hw, hl], [-hw, hl]].map(P.i));
});
function setOutline(ring){
  remember(); S.outline = ring; S.closed = true; updDraw(); map.fitBounds(L.polygon(ring.map(([x, y]) => [y, x])).getBounds(), {padding: [40, 40]});
  if(!outlineProblem()) go("plan"); else go("outline");
}

/* ===== Step 3: plan ===== */
$("#kind").addEventListener("change", () => {
  const k = $("#kind").value, pond = k === "pond";
  if(pond){ if(!S.edited.cutH) $("#cutH").value = 4; if(!S.edited.fillH) $("#fillH").value = 4; }
  else { if(!S.edited.cutH) $("#cutH").value = 3; if(!S.edited.fillH) $("#fillH").value = 3; }
  if(k === "drive" && !S.edited.section) $("#section").value = 8;
  $("#pondRow").hidden = !pond; $("#gradeRows").hidden = pond; $("#sectionLab").hidden = pond; $("#fillLab").hidden = pond;
  $("#cutLabT").textContent = pond ? "Side slope (H:1)" : "Cut slope (H:1)";
  clearResult();
});
function setMode(m){
  document.querySelectorAll('input[name="mode"]').forEach(r => r.checked = r.value === m); $("#elevRow").hidden = m !== "elev"; $("#limitRow").hidden = m !== "balance";
  $("#modeHint").textContent = m === "elev" ? "Cut and fill are worked out to the elevation you set; the difference comes in or goes out by truck."
    : "The grade is set where the cut, after shrink, makes the fill, so no dirt comes in or goes out.";
}
document.querySelectorAll('input[name="mode"]').forEach(r => r.addEventListener("change", () => setMode(r.value)));
$("#slopeKind").addEventListener("change", () => { const on = $("#slopeKind").value === "slope"; $("#slopeRow1").hidden = !on; $("#slopeRow2").hidden = !on; });
$("#moreBtn").addEventListener("click", () => setMore($("#moreBox").hidden));
function setMore(open){ $("#moreBox").hidden = !open; $("#moreBtn").setAttribute("aria-expanded", String(open)); $("#moreBtn").classList.toggle("on", open); }
["shrink", "swell", "cutH", "fillH", "section"].forEach(id => $("#" + id).addEventListener("input", () => S.edited[id] = true));
// any change to the plan makes the old answer stale
$("#stPlan").addEventListener("input", () => { if(S.res){ clearResult(); refreshProgress(); } });
$("#stPlan").addEventListener("change", () => { if(S.res){ clearResult(); refreshProgress(); } });
// strict: "1,5", "0x10" or "12 ft" are errors, not 15, 0 or 12. Blank is null.
const raw = id => { const el = $("#" + id); if(el.validity && el.validity.badInput) return NaN; const s = el.value.trim();
  return s === "" ? null : /^[-+]?(\d+\.?\d*|\.\d+)$/.test(s) ? parseFloat(s) : NaN; };
// read and check every input: {p} when good, {err} with a plain line when not
function params(){
  const pond = $("#kind").value === "pond", mode = pond ? "elev" : document.querySelector('input[name="mode"]:checked').value, sloped = !pond && $("#slopeKind").value === "slope";
  const v = {shrink: raw("shrink"), swell: raw("swell"), section: pond ? 0 : raw("section"), topsoil: raw("topsoil"), cutH: raw("cutH"), fillH: pond ? 4 : raw("fillH"),
    slopePct: sloped ? raw("slopePct") : 0, target: pond ? raw("pondBottom") : (mode === "elev" ? raw("target") : null), depth: pond ? raw("pondDepth") : null,
    minT: !pond && mode === "balance" ? raw("minT") : null, maxT: !pond && mode === "balance" ? raw("maxT") : null, setback: pond ? null : raw("setback")};
  const need = (val, lo, hi, what) => val != null && !isFinite(val) ? `${what} has to be a plain number, like 6 or 1.5.`
    : (val == null || val < lo || val > hi) ? `${what} runs from ${fmt(lo, 0)} to ${fmt(hi, 0)}.` : null;
  const slopeOk = (val, what) => (val == null || !isFinite(val) || (val !== 0 && (val < 0.5 || val > 20))) ? `${what} is 0 (a vertical edge) or from 0.5:1 to 20:1.` : null;
  const err = need(v.shrink, -10, 50, "Shrink (%)") || need(v.swell, 0, 100, "Swell (%)") || need(v.section, 0, 48, "Slab or paving section (in)")
    || need(v.topsoil, 0, 24, "Topsoil strip (in)") || slopeOk(v.cutH, pond ? "Side slope" : "Cut slope") || slopeOk(v.fillH, "Fill slope")
    || (sloped ? need(v.slopePct, 0, 20, "Slope (%)") : null)
    || (pond && v.target == null ? need(v.depth, 1, 40, "Pond depth (ft)") : null)
    || (pond && !(v.cutH > 0) ? "A pond needs a side slope from 0.5:1 to 20:1." : null)
    || (!pond && mode === "elev" && v.target == null ? "Enter the finished elevation, or choose Use the dirt on site." : null)
    || (v.target != null && !isFinite(v.target) ? "That elevation isn't a number." : null)
    || (v.minT != null && !isFinite(v.minT) ? "The lowest finish has to be a plain number, like 612.5." : null)
    || (v.maxT != null && !isFinite(v.maxT) ? "The highest finish has to be a plain number, like 615." : null)
    || (v.minT != null && v.maxT != null && v.minT > v.maxT ? "The lowest finish is above the highest. Swap them or clear one." : null)
    || (v.setback != null && (!isFinite(v.setback) || v.setback < 0 || v.setback > 500) ? "Room for side slopes runs from 0 to 500 ft." : null);
  if(err) return {err, more: !/elevation|depth|Pond/.test(err)};
  return {p: {mode, pond, depth: v.depth, target: v.target, slopePct: v.slopePct || 0, slopeAz: parseFloat($("#slopeAz").value) || 180,
    section: v.section / 12, topsoil: v.topsoil / 12, cutH: v.cutH, fillH: v.fillH, shrink: v.shrink / 100, swell: v.swell / 100,
    minT: v.minT, maxT: v.maxT, setback: v.setback}};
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
async function fetchGround(outline, cellM, signal, wide){
  const lngs = outline.map(p => p[0]), lats = outline.map(p => p[1]);
  const c = [(Math.min(...lngs) + Math.max(...lngs)) / 2, (Math.min(...lats) + Math.max(...lats)) / 2], P = plane(c[1], c[0]);
  const wM = (Math.max(...lngs) - Math.min(...lngs)) * P.mLng, hM = (Math.max(...lats) - Math.min(...lats)) * P.mLat;
  // room for the side slopes; a second, wider read happens when they run off the first one
  const margin = wide ? Math.min(600, Math.max(150, 1.2 * Math.max(wM, hM))) : Math.min(150, Math.max(35, 0.4 * Math.max(wM, hM)));
  const west = Math.min(...lngs) - margin / P.mLng, east = Math.max(...lngs) + margin / P.mLng, south = Math.min(...lats) - margin / P.mLat, north = Math.max(...lats) + margin / P.mLat;
  const W = (east - west) * P.mLng, H = (north - south) * P.mLat, res = Math.max(cellM, Math.max(W, H) / 1400);
  const nx = Math.max(8, Math.round(W / res)), ny = Math.max(8, Math.round(H / res));
  const url = CONFIG.dem + "/exportImage?" + qs({bbox: [west, south, east, north].join(","), bboxSR: 4326, imageSR: 4326, size: nx + "," + ny, format: "tiff", pixelType: "F32",
    noData: -9999, interpolation: "RSP_BilinearInterpolation", compression: "None", f: "image"});
  const r = await fetchRetry(url, null, [30000, 45000, 45000], signal, k => { if(k) busyText(`Asking USGS again (try ${k + 1} of 3)`); });
  const tif = parseTiff(await r.arrayBuffer()), N = tif.W * tif.H, z = new Float32Array(N), zUS = new Float32Array(N);
  let valid = 0;
  // -9999 is the no-data value asked for. Ground at exactly 0.0 (sea level) is kept.
  for(let i = 0; i < N; i++){ const v = tif.data[i]; const bad = !(v > -1000 && v < 9000); z[i] = bad ? NaN : v * M_FT; zUS[i] = bad ? NaN : v * M_USFT; if(!bad) valid++; }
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
  const pi = withData ? withData.pi : null, lep = withData ? withData.lep : null, fat = (lep != null && lep >= 6) || (pi != null && pi >= 35);
  return {name: top.name, share: top.area / tot, cls: fat ? "clay" : E.soilClass(top.name), fat, lep: withData ? withData.lep : null, pi: withData ? withData.pi : null, dataFrom: withData ? withData.name : null};
}
// buildings (FEMA/ORNL USA Structures) and mapped water (USGS NHD waterbodies) inside the outline: bare-earth lidar hides both
async function fetchFeatures(outline, signal){
  const geom = JSON.stringify({rings: [outline.concat([outline[0]])], spatialReference: {wkid: 4326}});
  const count = async url => { const r = await fetchTry(url + "/query", {method: "POST", headers: {"Content-Type": "application/x-www-form-urlencoded"},
    body: qs({geometry: geom, geometryType: "esriGeometryPolygon", inSR: 4326, spatialRel: "esriSpatialRelIntersects", where: "1=1", returnCountOnly: true, f: "json"})}, 12000, signal);
    const j = await r.json(); if(j.error || j.count == null) throw new Error("feature service error"); return j.count; };
  const [b, w] = await Promise.allSettled([count(CONFIG.structures), count(CONFIG.water)]);
  if(b.status === "rejected" && b.reason.name === "Cancelled") throw b.reason;
  return {buildings: b.status === "fulfilled" ? b.value : null, water: w.status === "fulfilled" ? w.value : null};
}

/* the elevation source, in words: lidar only where the USGS index says lidar */
const SRC = {
  lidar: {legend: "Existing ground (USGS 3DEP lidar)", surface: "Existing ground (USGS 3DEP lidar)", code: "LIDAR", what: "public lidar"},
  coarse: {legend: "Existing ground (USGS 10 m model, not lidar)", surface: "Existing ground (USGS 10 m model, not lidar)", code: "DEM10M", what: "the USGS 10 m elevation model, not lidar"},
  unknown: {legend: "Existing ground (USGS 3DEP)", surface: "Existing ground (USGS 3DEP, source grid not confirmed)", code: "DEM", what: "USGS 3DEP elevation data, source grid not confirmed"}
};

/* ===== Run ===== */
$("#runBtn").addEventListener("click", run);
// a worked example: Fort Worth, a 100 by 150 ft pad, balanced, all the way to the answer
$("#tryExample").addEventListener("click", async () => {
  if(S.tour || S.running) return;
  const until = async (ok, ms) => { const t0 = Date.now(); while(Date.now() - t0 < ms){ if(ok()) return true; await sleep(120); } return false; };
  $("#q").value = "32.7505, -97.3340"; S.step = "find"; $("#findForm").requestSubmit();
  if(!await until(() => S.step === "outline" && S.pt, 15000)) return;
  $("#boxW").value = "100"; $("#boxL").value = "150"; $("#boxBtn").click();
  if(!await until(() => S.step === "plan", 5000)) return;
  setMode("balance"); $("#runBtn").click();
});
const compare = window.GradeCompare;
let scenarioCache, comparisonBase, selectedGrade = "Base";
// Incomplete: any ground missing in the grading area (the outline plus the band a side slope could reach), or a
// band that runs past the area read. Totals and haul are held back; no elevation is guessed for the missing ground.
const completeGrade = r => r?.ok && !r.slopesClipped && !r.incomplete;
const declinedRes = r => !!(r && r.ok && (r.slopesClipped || r.incomplete));
function renderCompare(res){
  const panel = $("#compareGrades"), impact = $("#compareImpact");
  panel.hidden = !res || res.params.pond || declinedRes(res);
  impact.hidden = true;
  if(panel.hidden){ scenarioCache = comparisonBase = null; selectedGrade = "Base"; return; }
  comparisonBase ??= res;
  const offset = raw("gradeOffset");
  if(!Number.isInteger(offset) || offset < 1 || offset > 24){
    $("#compareNote").textContent = "Enter a change from 1 to 24 whole inches.";
    $("#compareRows").replaceChildren(); $("#compareCards").replaceChildren(); $("#compareAssumptions").textContent = ""; $("#printBrief").disabled = true; return;
  }
  if(scenarioCache?.base !== comparisonBase || scenarioCache.offset !== offset)
    scenarioCache = {base: comparisonBase, offset, rows: compare.scenarios(E, S.grid, S.pad, comparisonBase, offset)};
  const cap = raw("truckCY"), truck = cap >= 1 && cap <= 40 ? cap : null;
  const qty = x => Math.abs(x) < .1 ? "<0.1" : fmt(sig(Math.abs(x), S.src === "lidar" ? 2 : 1), Math.abs(x) < 10 ? 1 : 0);
  const loadCount = r => !completeGrade(r) || truck === null ? null : isBalanced(r) ? 0 : Math.ceil(r.looseCY / truck);
  const rows = scenarioCache.rows.map(({name, result:r})=>{
    const current = name === selectedGrade;
    const option = r.ok ? `<button type="button" class="gradePick" data-grade="${name}" aria-pressed="${current}" aria-label="Preview ${name.toLowerCase()} grade">${name}</button>` : name;
    if(!r.ok)return `<tr><th scope="row">${option}</th><td colspan="3">Not available</td></tr>`;
    const haul = !completeGrade(r) ? "Incomplete" : isBalanced(r) ? "None" : `${esc(qty(r.netCY))} CY ${r.netCY > 0 ? "in" : "out"}`;
    const loads = loadCount(r);
    return `<tr class="${current ? "gradeActive" : ""}"><th scope="row">${option}</th><td>${fmt(r.finishAtCenter, 2)} ft</td><td>${haul}</td><td>${loads === null ? "—" : fmt(loads, 0)}</td></tr>`;
  });
  $("#compareRows").innerHTML = rows.join("");
  // the same options as cards: a thumbnail of each cut/fill map on one shared scale, the haul, loads and days
  const hv = haulVals(), top = Math.max(1, niceCeil(Math.max(...scenarioCache.rows.map(x => maxAbs(x.result)))));
  $("#compareCards").innerHTML = scenarioCache.rows.map(({name, result:r}) => {
    if(!r.ok) return `<div class="gradeCard off"><span class="gc-name">${name}</span><span class="gc-haul">Not available</span></div>`;
    const cur = name === selectedGrade, done = completeGrade(r), bal = isBalanced(r), loads = loadCount(r);
    const haul = !done ? "Incomplete" : bal ? "No haul" : `${qty(r.netCY)} CY ${r.netCY > 0 ? "in" : "out"}`;
    let extra = "";
    if(done && bal) extra = "No hauling days";
    else if(done && !hv.err){ const h = E.haul(r.looseCY, {truckCY: hv.truckCY, trucks: hv.trucks, miles: hv.miles, hours: hv.hours, pricePerCY: hv.price || 0, bankCY: Math.abs(r.netCY)});
      extra = `About ${fmt(h.days, h.days < 10 ? 1 : 0)} hauling day${h.days === 1 ? "" : "s"}` + (h.cost ? ` · about $${fmt(sig(h.cost, 2), 0)} at your price` : ""); }
    const lp = res.params; if(lp.minT != null && r.finishAtCenter < lp.minT - 1e-6) extra = "Below your lowest finish";
    else if(lp.maxT != null && r.finishAtCenter > lp.maxT + 1e-6) extra = "Above your highest finish";
    const say = `${name} grade, ${fmt(r.finishAtCenter, 2)} feet at center, ${haul}${loads === null ? "" : `, ${loads} truckloads`}${extra ? ", " + extra : ""}. ${cur ? "Shown now." : "Show it."}`;
    return `<button type="button" class="gradeCard${cur ? " on" : ""}" data-grade="${name}" aria-pressed="${cur}" aria-label="${esc(say)}">
      <canvas width="120" height="84" data-thumb="${name}" aria-hidden="true"></canvas><span class="gc-name">${name}</span><span class="gc-grade">${fmt(r.finishAtCenter, 2)} ft</span>
      <span class="gc-haul">${esc(haul)}</span><span class="gc-loads">${loads === null ? "—" : `${fmt(loads, 0)} load${loads === 1 ? "" : "s"}`}</span><span class="gc-extra">${esc(extra)}</span></button>`;
  }).join("");
  scenarioCache.rows.forEach(({name, result:r}) => { const c = $(`#compareCards canvas[data-thumb="${name}"]`); if(c && r.ok) thumb(c, r, top); });
  const allLoads = scenarioCache.rows.map(x => loadCount(x.result));
  if(allLoads.length === 3 && allLoads.every(n => n !== null)){
    const lo = Math.min(...allLoads), hi = Math.max(...allLoads);
    if(lo !== hi){
      impact.textContent = `${fmt(lo, 0)}–${fmt(hi, 0)} truckloads across these grades`;
      impact.hidden = false;
    }
  }
  $("#compareNote").textContent = S.src === "lidar" ? "Pick an option to preview its map and section." : "Public terrain is coarse or unconfirmed. Small grade changes may not be reliable.";
  $("#compareAssumptions").textContent = truck === null ? "Set a truck size from 1 to 40 CY to see loads." :
    `Net haul is in-place volume. Loads use loose volume at ${fmt(truck, 1)} CY per truck.`;
  $("#printBrief").disabled = !completeGrade(res);
}
function previewGrade(name, focus){
  const next = scenarioCache?.rows.find(x => x.name === name)?.result;
  if(!next?.ok) return;
  const prev = S.res; selectedGrade = name; S.res = next;
  drawHeat(next, false); drawResult(next); drawSection(next, prev); drawHaul(); renderCompare(next);
  $("#compareLive").textContent = `${name} grade shown: ${fmt(next.finishAtCenter, 2)} feet at center.`;
  if(focus) $(`#compareCards [data-grade="${name}"]`).focus();
}
$("#compareForm").addEventListener("submit", e => {
  e.preventDefault();
  const name = selectedGrade;
  renderCompare(S.res);
  if(name !== "Base") previewGrade(name, false);
});
$("#compareCards").addEventListener("click", e => {
  const b = e.target.closest("[data-grade]");
  if(b) previewGrade(b.dataset.grade, true);
});
async function buildBrief(){
  const r = S.res, p = r.params;
  if(!completeGrade(r) || p.pond) return false;
  const place = S.pt?.label && !/^-?[0-9.]+,\s*-?[0-9.]+$/.test(S.pt.label) ? S.pt.label : "Selected site";
  const center = S.center ? `${S.center[1].toFixed(6)}, ${S.center[0].toFixed(6)}` : "";
  const dir = p.slopePct ? `${fmt(p.slopePct, 1)}% toward ${COMPASS[Math.round(p.slopeAz / 45) % 8]}` : "Flat";
  const assumptions = `Topsoil ${fmt(p.topsoil * 12, 0)} in · Section ${fmt(p.section * 12, 0)} in · Cut ${p.cutH}:1 · Fill ${p.fillH}:1 · Shrink ${fmt(p.shrink * 100, 0)}% · Swell ${fmt(p.swell * 100, 0)}%`;
  const table = $("#compareGrades table").cloneNode(true);
  for(const node of table.querySelectorAll("[id]")) node.removeAttribute("id");
  for(const b of table.querySelectorAll("button")){
    b.replaceWith(document.createTextNode(b.textContent + (b.getAttribute("aria-pressed") === "true" ? " (shown)" : "")));
  }
  const xs = S.pad.map(([x]) => x), ys = S.pad.map(([, y]) => y);
  const x0 = (Math.min(...xs)+Math.max(...xs))/2, y0 = (Math.min(...ys)+Math.max(...ys))/2;
  const k = 80/Math.max(1, Math.max(...xs)-Math.min(...xs), Math.max(...ys)-Math.min(...ys));
  const polygon = S.pad.map(([x, y]) => `${(55+(x-x0)*k).toFixed(2)},${(49-(y-y0)*k).toFixed(2)}`).join(" ");
  const checks = S.flags || [];
  const cf = S.conf, site = S.areas.length && $("#siteTable table") ? $("#siteTable table").cloneNode(true).outerHTML : "";
  $("#decisionBrief").innerHTML = `<p class="briefBrand">ADAMS SURVEYING COMPANY</p><h1>Grade Brief</h1>
    <p class="briefSite">${esc(place)}<br>${esc(center)} · ${esc(new Date().toLocaleDateString("en-US"))}</p>
    <div class="briefFacts"><svg viewBox="0 0 110 98" role="img" aria-label="Outline, north at top"><rect x="1" y="1" width="108" height="96" rx="4" fill="#f7f3ec"/><polygon points="${polygon}" fill="#ead9c0" stroke="#8d2126" stroke-width="2"/><text x="91" y="13" font-size="8">N ↑</text></svg><p><b>${selectedGrade} grade</b><br>${fmt(r.finishAtCenter, 2)} ft · ${esc(dir)}</p>
    <p><b>Outline</b><br>${fmt(r.padSqft, 0)} sq ft</p><p><b>Cut / Fill</b><br>${yards(r.cutCY)} / ${yards(r.fillCY)} CY</p></div>
    ${cf ? `<p class="briefConf"><b>Confidence: ${cf.level}.</b> ${esc(cf.why.join(" "))}</p>` : ""}
    <div id="briefAerialSlot"></div>
    <h2>Grade Options</h2>${table.outerHTML}
    ${site ? `<h2>Whole Site</h2>${site}` : ""}
    ${S.surfCompare ? `<h2>Surface Comparison</h2><p><b>${esc(S.surfCompare.status)}.</b> ${S.surfCompare.status !== S.surfCompare.alignment ? esc(S.surfCompare.alignment) + ". " : ""}${esc(S.surfCompare.file)} against the public lidar: above reference on ${fmt(S.surfCompare.aboveSqft / SQFT_AC, 2)} ac${S.surfCompare.above != null ? ` (about ${yards(S.surfCompare.above)} CY)` : ""}, below on ${fmt(S.surfCompare.belowSqft / SQFT_AC, 2)} ac${S.surfCompare.below != null ? ` (about ${yards(S.surfCompare.below)} CY)` : ""}.${S.surfCompare.withhold ? " Quantity withheld until the comparison is verified." : ""}</p>` : ""}
    <p>${esc($("#compareAssumptions").textContent)} Cut is in-place; fill is compacted.</p>
    <h2>Assumptions</h2><p>${esc(assumptions)}</p>
    <h2>Verify First</h2><p>Confirm the site elevations, limits, soil factors and proposed grades before bidding final quantities.</p>
    ${checks.length ? `<ul class="briefChecks">${checks.slice(0, 5).map(c => `<li>${esc(c)}</li>`).join("")}</ul>` : ""}
    <p class="briefSource">${esc(source())}</p><p><b>Planning only. Not a survey.</b> · txasc.com</p>`;
  const aerial = await briefAerial(); if(aerial) $("#briefAerialSlot").outerHTML = aerial;
  return true;
}
$("#printBrief").addEventListener("click", async () => {
  const off = raw("gradeOffset"); if(!S.res || !Number.isInteger(off) || off < 1 || off > 24){ renderCompare(S.res); return; }
  // Keep the printout tied to the rows and the currently displayed map/section.
  if(off !== scenarioCache?.offset) $("#compareForm").requestSubmit();
  $("#printBrief").disabled = true; const ok = await buildBrief(); $("#printBrief").disabled = false; if(!ok) return;
  document.body.classList.add("briefPrint");
  try { window.print(); } finally { document.body.classList.remove("briefPrint"); }
});
$("#cancelBtn").addEventListener("click", () => { cancelRun(); $("#runMsg").textContent = "Stopped. Press Get the dirt numbers to try again."; updDraw(); });
function cancelRun(){ S.runId++; if(S.ctl){ S.ctl.abort(); S.ctl = null; } if(S.running){ S.running = false; busy(false); } }
function planError(msg, more){ clearResult(); $("#runMsg").innerHTML = `<span class="bad">${esc(msg)}</span>`; if(more) setMore(true); go("plan", false); refreshProgress(); }
async function run(){
  if(S.running || outlineProblem()) return;
  const chk = params(); if(chk.err) return planError(chk.err, chk.more);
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
      // buildings and water: asked for now, shown when they arrive (they never hold up the dirt numbers)
      S.feat = "pending"; S.featKey = key; const outline = S.outline.map(q => q.slice());
      fetchFeatures(outline, ctl.signal).then(f => f, e => e.name === "Cancelled" ? null : {buildings: null, water: null}).then(f => {
        if(!f || S.featKey !== key) return; S.feat = f; if(S.res && !S.running && S.frameKey === key) drawResult(S.res);
      });
      S.flood = "pending";
      fetchFlood(outline, ctl.signal).then(f => f, e => e.name === "Cancelled" ? null : {failed: true}).then(f => {
        if(!f || S.featKey !== key) return; S.flood = f; if(S.res && !S.running && S.frameKey === key) drawResult(S.res);
      });
      const [ground, soil] = await Promise.all([fetchGround(S.outline, src === "coarse" ? 3 : 1, ctl.signal),
        fetchSoil(S.outline, ctl.signal).catch(e => { if(e.name === "Cancelled") throw e; soilFailed = true; return null; })]);
      if(id !== S.runId) return;
      Object.assign(S, {frame: ground, grid: ground.grid, gridUS: ground.gridUS, lidar, src, soil, soilFailed, frameKey: key, center: c, wide: false});
      setSoilFactors();
    }
    const again = params(); if(again.err) throw Object.assign(new Error("input:" + again.err), {more: again.more});
    const P = S.frame.P, p = again.p; let pad = S.outline.map(P.f);
    // the finished grade has to sit somewhere near the ground
    if(!p.pond && p.mode === "elev"){ const g = E.groundStats(E.prepare(S.grid, pad));
      if(g && (p.target < g.min - 100 || p.target > g.max + 100)) throw new Error(`input:The ground here runs ${fmt(g.min, 1)} to ${fmt(g.max, 1)} ft. Enter a finished elevation within 100 ft of that.`); }
    if(!p.pond && p.mode === "balance" && (p.minT != null || p.maxT != null)){ const g = E.groundStats(E.prepare(S.grid, pad)), far = v => v != null && g && (v < g.min - 100 || v > g.max + 100);
      if(far(p.minT) || far(p.maxT)) throw new Error(`input:The ground here runs ${fmt(g.min, 1)} to ${fmt(g.max, 1)} ft. Keep the lowest and highest finish within 100 ft of that.`); }
    if(p.pond && p.target != null){ const rim = E.rimLow(S.grid, pad);
      if(rim != null && (p.target > rim - 1 || p.target < rim - 60)) throw new Error(`input:The low point on the rim is about ${fmt(rim, 1)} ft. Set a bottom 1 to 60 ft below it, or leave it blank and use the depth.`); }
    busy(true, "Working out the yards"); await sleep(30); if(id !== S.runId) return;
    let res = E.run(S.grid, pad, p);
    if(res.ok && (res.slopesClipped || res.gradingAreaPastRead) && !S.wide){ // the side slopes ran off the area read: read a wider area once
      busy(true, "The side slopes run long here. Reading a wider area");
      const g2 = await fetchGround(S.outline, S.src === "coarse" ? 3 : 1, ctl.signal, true); if(id !== S.runId) return;
      Object.assign(S, {frame: g2, grid: g2.grid, gridUS: g2.gridUS, wide: true});
      pad = S.outline.map(g2.P.f); res = E.run(S.grid, pad, p);
    }
    if(!res.ok) throw new Error("input:" + (/ground/.test(res.reason) ? "There's no public elevation data inside that outline." : "Enter the finished elevation."));
    S.res = res; S.pad = pad; comparisonBase = res; selectedGrade = "Base";
    $("#groundHere").textContent = fmt(E.sample(S.grid, res.center[0], res.center[1]), 1) + " ft";
    drawHeat(res); drawResult(res); renderCompare(res); drawSection(res); drawHaul(); $("#detail").hidden = false;
    go("answer");
  } catch(e){
    if(id !== S.runId || e.name === "Cancelled") return;
    const input = /^input:/.test(e.message), cover = /coverage/.test(e.message);
    if(input) return planError(e.message.slice(6), e.more);
    clearResult();
    const msg = cover ? "Public elevation data doesn't cover enough of this area to work out yards."
      : e.name === "Timeout" ? "The USGS elevation service didn't answer in time. It's often slow the first time an area is read, and a second try usually works."
      : e.status ? `The USGS elevation service returned an error (${e.status}). Try again in a minute.`
      : navigator.onLine === false ? "You look to be offline. Check your connection and try again."
      : "The USGS elevation service dropped the connection. That happens now and then; a second try usually works.";
    $("#runMsg").innerHTML = `<span class="bad">${msg}</span>${cover ? "" : ' <button class="btn small" type="button" id="retryBtn">Try again</button>'}`;
    const rb = $("#retryBtn"); if(rb) rb.addEventListener("click", run);
  } finally {
    if(id === S.runId){ S.running = false; S.ctl = null; busy(false); updDraw(); }
  }
}
function setSoilFactors(){
  if(S.soil){ const f = E.SOIL_FACTORS[S.soil.cls]; if(!S.edited.shrink) $("#shrink").value = Math.round(f.shrink * 100); if(!S.edited.swell) $("#swell").value = Math.round(f.swell * 100);
    $("#soilNote").textContent = `Set from the mapped soil (${S.soil.name}; typical for ${f.label}${S.soil.fat && E.soilClass(S.soil.name) !== "clay" ? ", from its mapped plasticity" : ""}). Change them if you know better.`; }
  else $("#soilNote").textContent = S.soilFailed ? "The NRCS soil map didn't answer, so shrink and swell are typical values. Change them if you know the soil."
    : "No mapped soil here, so shrink and swell are typical values. Change them if you know the soil.";
}
function clearResult(){
  S.surfLoaded = null; S.surfCompare = null; if($("#surfOut")) $("#surfOut").innerHTML = ""; // a loaded surface belongs to the old run
  if(S.overlay){ map.removeLayer(S.overlay); S.overlay = null; } layers.section.clearLayers(); layers.labels.clearLayers(); S.heatURL = null; S.secAnim++;
  $("#phoneBar").hidden = true; $("#sitePanel").hidden = true; $("#surfOut").innerHTML = ""; $("#balanceOut").textContent = "";
  $("#detail").hidden = true; $("#legend").hidden = true; $("#result").innerHTML = ""; $("#resultDetails").innerHTML = ""; $("#answerLive").textContent = ""; S.res = null; renderCompare(null);
  if(S.step === "answer") go(S.closed && !outlineProblem() ? "plan" : "outline", false);
}

/* heat map: blue cut, red fill */
function drawHeat(res, fit = true){
  const g = S.grid, d = res.depth, cv = document.createElement("canvas"); cv.width = g.nx; cv.height = g.ny;
  const ctx = cv.getContext("2d"), img = ctx.createImageData(g.nx, g.ny); let mx = 0;
  for(const v of d) if(v === v && Math.abs(v) > mx) mx = Math.abs(v);
  const top = Math.max(1, niceCeil(mx));
  for(let k = 0; k < d.length; k++) heatPx(img.data, k * 4, d[k], top);
  ctx.putImageData(img, 0, 0);
  if(S.overlay) map.removeLayer(S.overlay);
  const url = cv.toDataURL(); if(res.ok) S.heatURL = url;
  S.overlay = L.imageOverlay(url, S.frame.bounds, {opacity: 0.85, interactive: false}).addTo(map);
  S.view = "cut"; drawLabels(res);
  $("#legend").innerHTML = (res.ok ? viewSwitch() : "") + `<div class="lg-h">Depth (ft)</div><div class="lg-bar"></div><div class="lg-s"><span>${fmt(top, 0)} dig</span><span>0</span><span>${fmt(top, 0)} fill</span></div>`;
  $("#legend").hidden = false;
  if(fit) map.fitBounds(L.polygon(S.outline.map(([x, y]) => [y, x])).getBounds(), {padding: [60, 60]});
}
const niceCeil = v => { const s = [1, 2, 3, 5, 10, 15, 20, 30, 50, 100]; return s.find(x => x >= v) || Math.ceil(v / 50) * 50; };
// one color ramp for the map and the option thumbnails: blue cut, red fill, stronger with depth
function heatPx(px, o, v, top){
  if(!(v === v) || Math.abs(v) < 0.05) return; const t = Math.min(1, Math.abs(v) / top);
  if(v > 0){ px[o] = 220; px[o + 1] = Math.round(200 - 170 * t); px[o + 2] = Math.round(170 - 150 * t); }
  else { px[o] = Math.round(170 - 150 * t); px[o + 1] = Math.round(200 - 120 * t); px[o + 2] = 235; }
  px[o + 3] = Math.round(120 + 110 * t);
}
const maxAbs = r => { let m = 0; if(r && r.depth) for(const v of r.depth) if(v === v && Math.abs(v) > m) m = Math.abs(v); return m; };
/* map labels: the deepest cut, the highest fill, and where water leaves (three at most) */
function drawLabels(res){
  layers.labels.clearLayers(); if(!res || !res.depth || !S.frame) return; const g = S.grid, d = res.depth, P = S.frame.P;
  let ci = -1, cv = 0, fi = -1, fv = 0;
  for(let k = 0; k < d.length; k++){ const v = d[k]; if(!(v === v)) continue; if(v < cv){ cv = v; ci = k; } if(v > fv){ fv = v; fi = k; } }
  const at = k => { const i = k % g.nx, j = (k - i) / g.nx, [lng, lat] = P.i([g.x0 + (i + 0.5) * g.dx, g.ytop - (j + 0.5) * g.dy]); return [lat, lng]; };
  // keep labels off the corner handles and off each other: nudge them toward the middle of the outline on screen
  const corners = (S.outline || []).map(([lng, lat]) => map.latLngToContainerPoint([lat, lng])), placed = [];
  const mid = corners.length ? corners.reduce((a, q) => a.add(q), L.point(0, 0)).divideBy(corners.length) : null;
  const spot = ll => {
    let pt = map.latLngToContainerPoint(ll);
    for(let n = 0; n < 6; n++){
      const near = corners.some(q => q.distanceTo(pt) < 44) || placed.some(q => Math.abs(q.x - pt.x) < 120 && Math.abs(q.y - pt.y) < 30);
      if(!near) break;
      if(mid && mid.distanceTo(pt) > 30){ const v = mid.subtract(pt); pt = pt.add(v.multiplyBy(Math.min(1, 36 / v.distanceTo(L.point(0, 0))))); }
      else pt = pt.add(L.point(0, 30));
    }
    placed.push(pt); return map.containerPointToLatLng(pt);
  };
  const tag = (ll, cls, html) => L.marker(spot(ll), {interactive: false, keyboard: false, icon: L.divIcon({className: "mlabel " + cls, html, iconSize: null})}).addTo(layers.labels);
  if(ci >= 0 && -cv >= 0.3) tag(at(ci), "cut", `Deepest cut ${fmt(-cv, 1)} ft`);
  if(fi >= 0 && fv >= 0.3) tag(at(fi), "fill", `Highest fill ${fmt(fv, 1)} ft`);
  const dr = res.ok ? G.drainage(res) : null;
  if(dr && dr.outlet){ const [lng, lat] = P.i([dr.outlet.x, dr.outlet.y]), deg = Math.atan2(dr.outlet.x - res.center[0], dr.outlet.y - res.center[1]) * 180 / Math.PI;
    tag([lat, lng], "water", `<span class="arr" style="transform:rotate(${(deg - 90).toFixed(0)}deg)">&#10140;</span> Water leaves here`); }
}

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
// steep ground and dead-flat ground (lidar reads water flat) inside the outline, as shares of the cells
function terrainFlags(res){
  // slope over about 20 ft either side, so lot terraces and lidar noise don't count as steep ground
  const g = S.grid, ins = res.prep.inside, h = Math.max(1, Math.round(10 / g.dx)); let n = 0, steep = 0, flat = 0, low = 0;
  for(let j = h; j < g.ny - h; j++) for(let i = h; i < g.nx - h; i++){
    const k = j * g.nx + i; if(!ins[k]) continue;
    const zl = g.z[k - h], zr = g.z[k + h], zu = g.z[k - h * g.nx], zd = g.z[k + h * g.nx]; if(!(zl === zl && zr === zr && zu === zu && zd === zd)) continue;
    const s = Math.hypot((zr - zl) / (2 * h * g.dx), (zu - zd) / (2 * h * g.dy)); n++;
    if(s > 0.15) steep++; if(Math.max(zl, zr, zu, zd) - Math.min(zl, zr, zu, zd) < 0.02) flat++; if(g.z[k] < 2) low++;
  }
  return n ? {steep: steep / n, flat: flat / n, low: low / n} : {steep: 0, flat: 0, low: 0};
}
function source(){
  if(S.src === "unknown") return "Rough estimate from public USGS 3DEP elevation data. The USGS lidar index didn't answer, so the source grid isn't confirmed. A topographic survey gives a true surface.";
  if(S.src === "coarse") return "Rough estimate from the USGS 10 m elevation model, not lidar. The USGS index shows no public lidar at this site, so small grade changes don't show. A topographic survey gives a true surface.";
  // cite the lidar project the USGS index names here; the elevation service blends sources, so say that too
  const L0 = S.lidar;
  return `Estimate from public lidar: the USGS 3DEP index shows ${L0.project}${L0.year ? `, flown ${L0.year}` : ""}, ${L0.gsd ? fmt(L0.gsd, 0) + " m" : "1 m"} grid, here. Read from the 3DEP elevation service at about ${fmt(S.frame.resM, 1)} m, which can blend in other sources at the edges. A topographic survey sets final quantities.`;
}
function drawResult(res){
  const p = res.params, net = res.netCY, balanced = !p.pond && isBalanced(res);
  const cap = raw("truckCY"), truck = cap >= 1 && cap <= 40 ? cap : null, loads = balanced ? 0 : truck === null ? null : Math.ceil(res.looseCY / truck);
  const partialHaul = res.slopesClipped || res.incomplete;
  const acft = res.storageCF / SQFT_AC, loadsTxt = loads === null ? "loads need a truck size" : `${fmt(loads, 0)} truckload${loads === 1 ? "" : "s"}`;
  // one plain sentence
  // ponds: the depth actually reached (the side slopes can meet before the bottom you set), and the average dig
  const asked = p.pond ? p.rim - res.finishAtCenter : 0, reached = p.pond && res.pondLowest != null ? p.rim - res.pondLowest : asked;
  const short = p.pond && reached < asked - 0.25, avgDig = p.pond ? res.cutCY * 27 / Math.max(1, res.padSqft) : 0, clipped = res.slopesClipped;
  let line;
  if(p.pond) line = `Dig about ${yards(res.cutCY)} CY for a pond that reaches about ${fmt(reached, 1)} ft below the low point on its rim and holds about ${fmt(sig(acft, 2), acft < 1 ? 2 : 1)} acre-feet. That's about ${loadsTxt} hauled off.`;
  else if(partialHaul) line = "Terrain coverage is incomplete. Don’t use these quantities as a haul total.";
  else if(balanced) line = `The dirt about balances. Dig ${yards(res.cutCY)} CY and you have the ${yards(res.fillCY)} CY of fill you need. No trucks in or out.`;
  else if(net > 0) line = `This site needs dirt brought in. Dig ${yards(res.cutCY)} CY, build up ${yards(res.fillCY)} CY, and bring in about ${netYards(net)} CY${loads === null ? "." : `: ${loadsTxt}.`}`;
  else line = `This site has dirt to spare. Dig ${yards(res.cutCY)} CY, build up ${yards(res.fillCY)} CY, and haul off about ${netYards(net)} CY${loads === null ? "." : `: ${loadsTxt}.`}`;
  const tf = terrainFlags(res), wet = tf.low > 0.25, declined = declinedRes(res);
  // when the public data can't cover the work, say so instead of printing a number that's off by an unknown amount
  if(declined) line = clipped ? "Public data can't size this one. A survey can." : "Incomplete. Public ground data is missing where this grading reaches, so the totals are held back.";
  const declineWhy = !declined ? "" : clipped
    ? "Even after reading the widest area the public data allows, the side slopes run off its edge, so the real yards are higher by an amount this data can't show."
    : `Within the grading area (the outline and ${fmt(res.gradingBandFt, 0)} ft around it, as far as a side slope could reach here) about ${fmt(sig(res.coverageGapSqft, 2), 0)} sq ft has no public ground data${res.coverageGapInsideSqft ? `, ${fmt(sig(res.coverageGapInsideSqft, 2), 0)} sq ft of it inside the outline` : ""}${res.gradingAreaPastRead ? ", and the area runs past what the public data could read" : ""}. Missing ground can hide cut or fill of any size, so this check won't total the yards or the trucks.`;
  const tiles = p.pond
    ? [["Dirt to dig out", `${yards(res.cutCY)} CY`, `in place, about ${fmt(avgDig, 1)} ft deep on average`], ["Storage", `${fmt(sig(acft, 2), acft < 1 ? 2 : 1)} ac-ft`, "to the low rim"], ["Truckloads", loads === null ? "—" : fmt(loads, 0), truck === null ? "truck size needed" : `out, at ${fmt(truck, 1)} CY`]]
    : [["Dirt to dig out (cut)", `${yards(res.cutCY)} CY`, "in place"], ["Dirt to build up (fill)", `${yards(res.fillCY)} CY`, "compacted"],
       ["Truckloads", partialHaul || loads === null ? "—" : balanced ? "0" : fmt(loads, 0), partialHaul ? "coverage incomplete" : balanced ? "none in or out" : truck === null ? "truck size needed" : `${net > 0 ? "in" : "out"}, at ${fmt(truck, 1)} CY`]];
  // site checks: one line each with a status word; the full note opens under it
  const pc = propertyCheck(res), soil = S.soil, checks = [], feat = S.feat, pct = v => fmt(v * 100, 0) + "%";
  const ck = (k, s, t, cls) => checks.push({k, s, t, cls: cls || ""});
  const padWord = p.pond ? "pond" : $("#kind").value === "drive" ? "paving" : "pad";
  if(declined) ck("Coverage", clipped ? "slopes run past the data" : "data gaps", declineWhy + (clipped ? " Steepen the side slopes or draw a smaller area for a rough number; a topographic survey sizes it properly." : ""), "warn");
  if(wet) ck("Water", `${pct(tf.low)} near sea level`, `About ${pct(tf.low)} of this outline sits within 2 ft of sea level: water, beach or marsh. Lidar can't see under water, so these yards don't hold here.`, "warn");
  else if(tf.low > 0.1) ck("Water", `${pct(tf.low)} near sea level`, `About ${pct(tf.low)} of the outline is within 2 ft of sea level. That's usually water, beach or marsh, which lidar can't see under, and coastal permits apply.`, "warn");
  if(short) ck("Pond depth", `slopes meet at ${fmt(reached, 1)} ft`, `At ${p.cutH}:1 the side slopes meet at about ${fmt(reached, 1)} ft deep, before the ${fmt(asked, 1)} ft bottom you set. Steepen the side slopes or widen the outline to go deeper.`, "warn");
  if(p.pond && res.storageCF < 0.3 * res.cutCY * 27) ck("Pond storage", "most of the dig sits above the rim", "Most of this dig sits above the low point on the rim, so it won't hold water. A pond on sloping ground needs a dam or berm on the low side; the storage shown counts only what sits below that low point.", "warn");
  if(p.pond && avgDig > reached + 0.5) ck("Pond depth", `dig averages ${fmt(avgDig, 1)} ft`, `Pond depth is measured from the low point on the rim. The ground inside sits higher than that, so the dig averages about ${fmt(avgDig, 1)} ft.`);
  if(feat === "pending") ck("Buildings and water", "checking", "", "pending");
  if(feat && feat.buildings) ck("Buildings", `${feat.buildings === 1 ? "one" : feat.buildings} mapped in the outline`, `The FEMA structures map shows ${feat.buildings === 1 ? "a building" : feat.buildings + " buildings"} in the outline. Public lidar removes buildings and fills in the ground under them, so these yards don't count slabs, basements or demolition.`, "warn");
  const soilWet = soil && /^water/i.test(soil.name);
  if((feat && feat.water) || soilWet || (S.src === "lidar" && tf.flat > 0.15)) ck("Water", feat && feat.water ? "pond or lake mapped" : soilWet ? "soil map shows water" : "part reads dead flat",
    `${feat && feat.water ? "The USGS water map shows a pond or lake in the outline." : soilWet ? "The NRCS soil map shows water in the outline." : "Part of the outline reads dead flat, which is how lidar shows water."} Lidar reads a water surface as ground, so the yards under the water are missing.`, "warn");
  if(tf.steep > 0.1) ck("Steep ground", `${pct(tf.steep)} steeper than 15%`, `About ${pct(tf.steep)} of the outline is steeper than 15%. Grading there usually takes benching or retaining walls, and the public model smooths sharp breaks.`, "warn");
  const fl = floodCheck(res); checks.push(...fl.checks);
  const dr = G.drainage(res);
  if(dr){
    const flat = dr.flat && $("#kind").value !== "drive", onto = dr.towardShare > 0.3, st = [], tx = [];
    if(flat){ st.push("flat finish"); tx.push("The finished surface is flat. Pads and lots usually need about 1% or more of fall to shed water: choose Sloped one way in the plan."); }
    if(onto){ st.push(`runs onto the ${padWord} on ${pct(dr.towardShare)} of the edge`); tx.push(`Along about ${pct(dr.towardShare)} of the outline's edge, the ground 25 ft out sits at least half a foot above the finished edge, so runoff from there drains toward the ${padWord}. Plan a swale or berm on that side.`); }
    if(dr.outlet){ const dir = compass(dr.outlet.x - res.center[0], dr.outlet.y - res.center[1]); if(!st.length) st.push(`sheds to the ${dir}`); tx.push(`Water leaving the area runs off lowest to the ${dir}, marked on the map.`); }
    if(st.length) ck("Drainage", st.join("; "), tx.join(" "), onto && dr.towardShare > 0.6 ? "warn" : "");
  }
  const wl = wallsFor(res), wallNote = wl && wl.w && wl.w.length > 1;
  if(wallNote) ck("Retaining walls", `about ${fmt(sig(wl.w.length, 2), 0)} ft, up to ${fmt(wl.w.maxH, 1)} ft tall`, `At ${p.cutH}:1 and ${p.fillH}:1 the side slopes don't fit inside the ${wl.by}. Expect about ${fmt(sig(wl.w.length, 2), 0)} ft of wall, up to about ${fmt(wl.w.maxH, 1)} ft tall (about ${fmt(sig(wl.w.faceSqft, 2), 0)} sq ft of wall face)${wl.w.side ? `, mostly on the ${wl.w.side} side` : ""}. That's retained height only; a wall design sets footings and drainage.`, "warn");
  if(res.limitHit) ck("Grade limit", res.limitHit === "min" ? "your lowest finish sets the grade" : res.limitHit === "max" ? "your highest finish sets the grade" : "your limits set the grade",
    res.limitHit === "min" ? `Your lowest finish (${fmt(p.minT, 1)} ft) sets the grade. The dirt would balance lower, so the difference comes in by truck.` : res.limitHit === "max" ? `Your highest finish (${fmt(p.maxT, 1)} ft) sets the grade. The dirt would balance higher, so the extra goes out by truck.` : "Your grade limits set the grade.");
  if(pc && !pc.ok){
    if(pc.padSqft > 50) ck("Property line", "outline crosses the parcel line", "Part of the outline sits outside the mapped appraisal parcel.", "warn");
    if(pc.sqft > 50 && !wallNote) ck("Property line", "side slopes cross it", `At ${p.cutH}:1 and ${p.fillH}:1, the side slopes reach about ${fmt(sig(pc.sqft, 2), 0)} sq ft past the parcel line${pc.side ? `, mostly on the ${pc.side} side` : ""}. That usually means a retaining wall, steeper slopes or grading rights from the neighbor.`, "warn");
  } else if(pc && pc.ok) ck("Property line", "inside the parcel", `${p.pond ? "The pond stays" : "The pad and its side slopes stay"} inside the mapped appraisal parcel.`);
  else if(Date.now() < S.parcelDownUntil) ck("Property line", "not checked", "The state parcel map didn't answer, so there's no property-line check on this run.");
  if(soil){
    const f = E.SOIL_FACTORS[soil.cls], byPI = soil.fat && E.soilClass(soil.name) !== "clay";
    const hiSS = (soil.lep != null && soil.lep >= 6) || (soil.pi != null && soil.pi >= 35);
    ck("Soil", hiSS ? "high shrink-swell clay" : f.label, `Mapped soil: ${esc(soil.name)} (NRCS SSURGO). ${byPI ? "Its mapped plasticity puts it with the high shrink-swell clays, so shrink" : "Shrink"} and swell were set to ${Math.round(f.shrink * 100)}% and ${Math.round(f.swell * 100)}%, typical for ${f.label}.`
      + (hiSS ? ` This soil is mapped as high shrink-swell clay${soil.pi != null ? ` (plasticity index about ${fmt(soil.pi, 0)})` : ""}. Pads on it often call for select fill or treatment; the geotechnical report sets that.` : ""), hiSS ? "warn" : "");
  } else if(S.soilFailed) ck("Soil", "typical values used", "The NRCS soil map didn't answer, so shrink and swell are typical values, not set from the soil.", "warn");
  if(!p.pond && (p.cutH === 0 || p.fillH === 0)) ck("Side slopes", "vertical edge", "A 0 slope means a vertical edge, as with a retaining wall. The wall itself isn't in these yards.");
  if(declined && !clipped) ck("Data gaps", `${fmt(sig(res.coverageGapSqft, 2), 0)} sq ft in the grading area`, `The grading area runs ${fmt(res.gradingBandFt, 0)} ft out from the outline here. Ground data is missing on about ${fmt(sig(res.coverageGapSqft, 2), 0)} sq ft of it, so the result is incomplete.`, "warn");
  if(!declined && res.padNoDataShare > 0.05) ck("Data gaps", `${pct(res.padNoDataShare)} of the outline`, `About ${pct(res.padNoDataShare)} of the outline has no public ground data and isn't counted.`, "warn");
  if(feat && feat !== "pending" && (feat.buildings == null || feat.water == null)) ck(feat.buildings == null && feat.water == null ? "Buildings and water" : feat.buildings == null ? "Buildings" : "Water", "not checked",
    `The ${feat.buildings == null && feat.water == null ? "building and water maps" : feat.buildings == null ? "FEMA building map" : "USGS water map"} didn't answer on this run, so ${feat.buildings == null && feat.water == null ? "they aren't" : "it isn't"} checked.`);
  const rank = c => c.cls === "warn" ? 0 : c.cls === "pending" ? 2 : 1;
  checks.sort((a, b) => rank(a) - rank(b));
  const plain = h => { const d = document.createElement("div"); d.innerHTML = h; return d.textContent; };
  S.flags = (declined ? [declineWhy] : []).concat(checks.filter(c => c.cls === "warn" && c.k !== "Coverage").map(c => `${c.k}: ${plain(c.t)}`));
  // details table
  const fall = groundFall(res), worked = res.disturbedSqft / SQFT_AC, outAc = res.padSqft / SQFT_AC;
  const rows = [
    ...(p.pond ? [] : [["Finished elevation at center", `${fmt(res.finishAtCenter, 1)} ft${p.slopePct ? `, falling ${fmt(p.slopePct, 1)}% to the ${COMPASS[Math.round(p.slopeAz / 45) % 8]}` : ", flat"}${p.mode === "balance" ? " (set to use the dirt on site)" : ""}`]]),
    ...(p.pond ? [["Pond bottom", `${fmt(res.finishAtCenter, 1)} ft set, ${fmt(asked, 1)} ft below the low point on the rim (${fmt(p.rim, 1)} ft)${short ? `; the side slopes meet at ${fmt(res.pondLowest, 1)} ft` : ""}`],
                  ["Storage to the low rim", `about ${fmt(sig(acft, 2), acft < 1 ? 2 : 1)} acre-feet (${fmt(sig(res.storageCF, 2), 0)} cu ft)`]] : []),
    ["Loose yards on trucks", balanced ? "None" : `${yards(res.looseCY)} CY (in-place yards plus ${fmt(p.swell * 100, 0)}% swell)`],
    ...(res.stripCY > 0.5 ? [["Topsoil strip", `${yards(res.stripCY)} CY, set aside and not used as fill`]] : []),
    ["Existing ground in the outline", `${fmt(res.ground.min, 1)} to ${fmt(res.ground.max, 1)} ft (${fmt(res.ground.relief, 1)} ft of relief)${fall && fall.pct > 0.3 ? `; falls about ${fmt(fall.pct, 1)}% to the ${compass(fall.ux, fall.uy)}` : fall ? "; nearly level" : ""}`],
    ["Area", p.pond ? `Outline (top of bank): ${fmt(res.padSqft, 0)} sq ft, ${fmt(outAc, 2)} acres.`
      : `Outline: ${fmt(res.padSqft, 0)} sq ft, ${fmt(outAc, 2)} acres. With the side slopes out to where they meet the ground, the work covers about ${fmt(worked, 2)} acres.`]
  ];
  const cf = G.confidence({src: S.src, year: S.lidar && S.lidar.year, now: new Date().getFullYear(), noData: res.padNoDataShare, clipped: res.slopesClipped, incomplete: !!res.incomplete, water: tf.low, steep: tf.steep, floodBelow: fl.below});
  S.conf = cf;
  const confHtml = `<details class="conf conf-${cf.level.toLowerCase()}"><summary><span class="conf-dot" aria-hidden="true"></span>Confidence: <b>${cf.level}</b><span class="conf-why">Why</span></summary><ul>${cf.why.map(w => `<li>${esc(w)}</li>`).join("")}</ul></details>`;
  const pr = CONFIG.proof;
  const proofHtml = `<details class="proof"><summary>How close is it?</summary>${pr
    ? `<p>${esc(pr.text)}</p>`
    : `<p class="placeholder"><b>Placeholder:</b> one Texas site where ASC compared this check with its own field shots goes here, with the difference in CY and percent. It waits on ASC's real numbers.</p>`}</details>`;
  $("#result").innerHTML = `
  <p class="answer-line">${line}</p>
  ${declined ? `<p class="declineWhy">${declineWhy} A topographic survey measures the ground the work actually reaches.</p>`
    : `<div class="tiles">${tiles.map(([h, v, s]) => `<div class="tile"><span class="t-h">${h}</span><b class="t-v">${v}</b><span class="t-s">${s}</span></div>`).join("")}</div>`}
  ${confHtml}
  <a class="btn red wide" href="#" data-cta="topo">Get a survey of this site</a>
  <ul class="more-ctas"><li><a href="#" data-cta="stake">${p.pond ? "Stake the pond" : "Stake the pad"}</a></li><li><a href="#" data-cta="verify">Verify the grading or get an as-built</a></li><li><a href="#" data-cta="email">Email me this answer</a></li></ul>
  ${proofHtml}`;
  $("#checksBox").innerHTML = checks.length ? `<h2 class="chkH">Site checks</h2><ul class="checks">${checks.map(c => c.cls === "pending"
    ? `<li class="pending"><span class="ck-k">${c.k}</span><span class="ck-s">${c.s}</span></li>`
    : `<li class="${c.cls}"><details><summary><span class="ck-k">${c.k}</span><span class="ck-s">${c.s}</span></summary><p>${c.t}</p></details></li>`).join("")}</ul>` : "";
  $("#moreResult").hidden = declined;
  $("#resultDetails").innerHTML = `
  <p class="src-line">${esc(source())}</p>
  <details class="det"><summary>Details</summary>
    <table class="nums">${rows.map(([a, b]) => `<tr><th>${a}</th><td>${b}</td></tr>`).join("")}</table>
    <p class="hint">${p.pond ? `Excavation is in-place yards. The bottom is flat, with ${p.cutH}:1 side slopes down from the outline.`
      : `Cut is in-place yards; fill is compacted yards. Import or export = fill &divide; (1 &minus; ${fmt(p.shrink * 100, 0)}% shrink) &minus; cut.`} Loose yards add ${fmt(p.swell * 100, 0)}% swell.</p>
  </details>
  <p class="jump"><a href="#detail">Section, trucks and CAD files</a></p>
  <p class="backs"><button class="linkbtn" type="button" data-go="plan">Change the plan</button> <button class="linkbtn" type="button" data-go="outline">Change the outline</button></p>`;
  if($("#answerLive").textContent !== line) $("#answerLive").textContent = line;
  $("#phoneBar").innerHTML = declined ? `<span>${clipped ? "Public data can't size this one" : "Incomplete: ground data missing"}</span><b>See why</b>` : `<span>${p.pond ? `Dig ${yards(res.cutCY)} CY` : `Cut ${yards(res.cutCY)} · Fill ${yards(res.fillCY)} CY`} · ${tiles[2][1] === "—" ? "no load count" : tiles[2][1] === "0" ? "no haul" : tiles[2][1] + " loads"}</span><b>See the answer</b>`;
  $("#phoneBar").hidden = S.step !== "answer";
  renderSite();
  $("#printText").textContent = `Site Grade Check · ${S.pt ? S.pt.label : "Texas site"} · ${new Date().toLocaleDateString("en-US", {year: "numeric", month: "long", day: "numeric"})}`;
}

const isBalanced = compare.isBalanced;

/* section A-A' along the fall line, or along the outline's longest side */
function drawSection(res, from){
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
  // switching options: the grade line moves from the old grade to the new one (off when motion is reduced)
  const prev = from && from !== res && from.ok && !calm() ? E.section(from, A, B, 240) : null;
  const vals = pts.concat(prev || []).flatMap(q => [q.ground, q.grade]).filter(v => v != null && isFinite(v));
  let zmin = Math.min(...vals), zmax = Math.max(...vals); const padZ = Math.max(1, (zmax - zmin) * 0.15); zmin -= padZ; zmax += padZ;
  // a narrower drawing on a phone keeps the labels readable once it's scaled to the screen
  const W = isPhone() ? 330 : 900, H = 260, ml = isPhone() ? 46 : 54, mr = 14, mt = 14, mb = 34, Lx = pts[pts.length - 1].s;
  const sx = s => ml + s / Lx * (W - ml - mr), sy = z => mt + (zmax - z) / (zmax - zmin) * (H - mt - mb);
  const ticks = []; const step = niceStep((zmax - zmin) / 4); for(let z = Math.ceil(zmin / step) * step; z <= zmax; z += step) ticks.push(`<line x1="${ml}" x2="${W - mr}" y1="${sy(z)}" y2="${sy(z)}" class="gl"/><text x="${ml - 6}" y="${sy(z) + 4}" text-anchor="end">${fmt(z, step < 1 ? 1 : 0)}</text>`);
  const xt = []; const xs = niceStep(Lx / (isPhone() ? 3 : 5)); for(let s = 0; s <= Lx; s += xs) xt.push(`<text x="${sx(s)}" y="${H - 12}" text-anchor="middle">${fmt(s, 0)} ft</text>`);
  const exag = ((H - mt - mb) / (zmax - zmin)) / ((W - ml - mr) / Lx);
  const render = mix => {
  const cur = mix >= 1 || !prev ? pts : pts.map((q, i) => { const a = prev[i] && prev[i].grade, b = q.grade; return {s: q.s, ground: q.ground, grade: a != null && b != null ? a + (b - a) * mix : b}; });
  const path = key => { let d = "", pen = false; for(const q of cur){ const v = q[key]; if(v == null || !isFinite(v)){ pen = false; continue; } d += (pen ? "L" : "M") + sx(q.s).toFixed(1) + " " + sy(v).toFixed(1); pen = true; } return d; };
  let shade = "";
  for(let i = 0; i < cur.length - 1; i++){ const q = cur[i], r = cur[i + 1]; if(q.grade == null || r.grade == null || q.ground == null || r.ground == null) continue;
    const fill = (q.grade + r.grade) > (q.ground + r.ground);
    shade += `<path d="M${sx(q.s)} ${sy(q.ground)}L${sx(r.s)} ${sy(r.ground)}L${sx(r.s)} ${sy(r.grade)}L${sx(q.s)} ${sy(q.grade)}Z" fill="${fill ? "rgba(214,72,60,.35)" : "rgba(60,120,214,.35)"}"/>`; }
  $("#sectionPlot").innerHTML = `<svg viewBox="0 0 ${W} ${H}" class="sec" role="img" aria-label="Section A to A prime: existing ground and ${p.pond ? "pond excavation" : "finished grade"}">
    ${ticks.join("")}${xt.join("")}${shade}
    <path d="${path("ground")}" class="ground"/><path d="${path("grade")}" class="grade"/>
    <text x="${ml + 4}" y="${mt + 12}" class="lbl">A</text><text x="${W - mr - 4}" y="${mt + 12}" text-anchor="end" class="lbl">A′</text>
  </svg><p class="hint"><span class="k ground"></span> ${SRC[S.src].legend} &nbsp; <span class="k grade"></span> ${p.pond ? "Pond bottom and side slopes" : "Finished grade and side slopes"} &nbsp; Vertical scale exaggerated about ${fmt(Math.max(1, exag), 0)}&times;.</p>`;
  };
  const id = ++S.secAnim;
  if(!prev){ render(1); return; }
  const start = performance.now(), tick = now => { if(id !== S.secAnim) return; const k = Math.min(1, (now - start) / 300); render(1 - Math.pow(1 - k, 3)); if(k < 1) requestAnimationFrame(tick); };
  render(0); requestAnimationFrame(tick);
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
["truckCY", "trucks", "miles", "hours", "price"].forEach(id => $("#" + id).addEventListener("input", () => { if(S.res){ drawHaul(); drawResult(S.res); renderCompare(S.res); } }));
function drawHaul(){
  const r = S.res; if(!r) return; const bank = Math.abs(r.netCY), v = haulVals();
  if(v.err){ $("#haulOut").innerHTML = `<p class="bad">${esc(v.err)}</p>`; return; }
  if(r.slopesClipped || r.incomplete){ $("#haulOut").innerHTML = "<p>Haul estimate unavailable: terrain coverage is incomplete.</p>"; return; }
  if(!r.params.pond && isBalanced(r)){ $("#haulOut").innerHTML = `<p>The site balances, so no trucks cross the gate. Dirt still moves on site from cut to fill.</p>`; return; }
  const h = E.haul(r.looseCY, {truckCY: v.truckCY, trucks: v.trucks, miles: v.miles, hours: v.hours, pricePerCY: v.price || 0, bankCY: bank});
  $("#haulOut").innerHTML = `<table class="nums">
    <tr><th>${r.netCY > 0 ? "Bring in" : "Haul off"}</th><td>${yards(bank)} in-place CY &middot; ${yards(r.looseCY)} loose CY</td></tr>
    <tr><th>Truckloads</th><td>${fmt(h.loads, 0)}</td></tr>
    <tr><th>Round trip</th><td>about ${fmt(h.cycleMin, 0)} min (${fmt(v.miles, 1)} mi each way, 25 mph average, 15 min to load and dump)</td></tr>
    <tr><th>Trips per truck a day</th><td>${fmt(h.tripsPerTruckDay, 0)}</td></tr>
    <tr><th>Working days</th><td>about ${fmt(h.days, 1)} with ${fmt(v.trucks, 0)} truck${v.trucks > 1 ? "s" : ""}</td></tr>
    ${h.cost ? `<tr><th>At your price</th><td>about $${fmt(sig(h.cost, 3), 0)}</td></tr>` : ""}
  </table>`;
}

/* ===== Downloads ===== */
function citation(kind){
  const d = new Date().toISOString().slice(0, 10), zone = ZONES[$("#zone").value];
  const L0 = S.lidar;
  const src = S.src === "lidar" ? `USGS 3DEP lidar; the 3DEP index names project ${L0.project}${L0.year ? `, flown ${L0.year}` : ""}${L0.ql ? `, ${L0.ql}` : ""}, ${L0.gsd || 1} m DEM, at this site. Read through the 3DEP elevation service, which can blend sources at tile edges`
    : S.src === "coarse" ? "USGS 3DEP 1/3 arc-second (about 10 m) elevation model. The USGS index shows no public lidar at this site; this is NOT lidar"
    : "USGS 3DEP elevation data. The lidar index didn't answer, so the source grid isn't confirmed";
  const g = exportGrid(), how = `Export vertex spacing about ${fmt(g.dx / M_FT, 1)} m. Interpolated grid, not native resolution`;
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
let exportCache;
function exportGrid(){
  if(exportCache?.source!==S.gridUS)exportCache={source:S.gridUS,grid:X.finalGrid(downloadGrid())};
  return exportCache.grid;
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
  const lines = X.tinContours(exportGrid(), ci, f).map(l => Object.assign(l, {major: Math.abs(l.z / major - Math.round(l.z / major)) < 1e-6}));
  const g = S.grid, [ex, ny] = f(g.x0, g.ytop - g.ny * g.dy - 20);
  save(fileBase() + "-contours.dxf", X.dxf(lines, (e,n)=>[e,n], {outlineTransform:f,lines: citation(`${ci} ft contours`), outline: S.pad, noteAt: [ex, ny], textH: 3}), "application/dxf");
});
$("#dlXml").addEventListener("click", () => { if(!canDownload()) return; save(fileBase() + "-surface.xml", X.landxml(exportGrid(), toSP(), {lines: citation("TIN surface"), surfaceName: SRC[S.src].surface, zoneName: ZONES[$("#zone").value].name, epsg: $("#zone").value, date: new Date().toISOString().slice(0, 10)}, 60000), "application/xml"); });
$("#dlCsv").addEventListener("click", () => { if(!canDownload()) return; save(fileBase() + "-points.csv", X.csv(exportGrid(), toSP(), {code: SRC[S.src].code}, 60000), "text/csv"); });
$("#dlTxt").addEventListener("click", () => {
  if(!canDownload()) return;
  save(fileBase() + "-source.txt", citation("Source note for the contour, surface and point files").concat(["", `Point file columns: P,N,E,Z,D. D is ${SRC[S.src].code}: ${SRC[S.src].what}.`]).join("\r\n") + "\r\n", "text/plain");
});
$("#printBtn").addEventListener("click", () => window.print());
// print: the map prints smaller, so fit it to the outline and its side slopes first
let printView = null;
window.addEventListener("beforeprint", () => { if(!S.res || document.body.classList.contains("briefPrint")) return; printView = [map.getCenter(), map.getZoom()]; map.invalidateSize();
  map.fitBounds(S.overlay ? S.overlay.getBounds() : L.polygon(S.outline.map(([x, y]) => [y, x])).getBounds(), {padding: [10, 10], animate: false}); });
window.addEventListener("afterprint", () => { if(!printView) return; map.invalidateSize(); map.setView(printView[0], printView[1], {animate: false}); printView = null; });

/* ===== v4: flood, walls, thumbnails, areas, sharing, imports, tour ===== */
// FEMA National Flood Hazard Layer, flood hazard zones touching the outline
async function fetchFlood(outline, signal){
  const geom = JSON.stringify({rings: [outline.concat([outline[0]])], spatialReference: {wkid: 4326}});
  const r = await fetchTry(CONFIG.flood + "/query", {method: "POST", headers: {"Content-Type": "application/x-www-form-urlencoded"},
    body: qs({geometry: geom, geometryType: "esriGeometryPolygon", inSR: 4326, spatialRel: "esriSpatialRelIntersects", where: "1=1",
      outFields: "FLD_ZONE,ZONE_SUBTY,STATIC_BFE,V_DATUM,SFHA_TF", returnGeometry: false, f: "json"})}, 15000, signal);
  const j = await r.json(); if(j.error) throw new Error("flood service error");
  const fs = (j.features || []).map(f => f.attributes || {}), withBfe = fs.filter(a => +a.STATIC_BFE > -9000 && isFinite(+a.STATIC_BFE));
  return {mapped: fs.length > 0, zones: [...new Set(fs.map(a => a.FLD_ZONE).filter(Boolean))], sfha: fs.some(a => a.SFHA_TF === "T"),
    bfe: withBfe.length ? Math.max(...withBfe.map(a => +a.STATIC_BFE)) : null, datum: withBfe.length ? withBfe[0].V_DATUM : null};
}
// the lowest point of the finished surface on the outline (a sloped pad is lowest at its downhill edge)
function lowFinish(res){
  const p = res.params, s = (p.slopePct || 0) / 100, az = (p.slopeAz || 0) * Math.PI / 180, ux = Math.sin(az), uy = Math.cos(az), [cx, cy] = res.center;
  return Math.min(...res.prep.pad.map(([x, y]) => res.finishAtCenter - s * ((x - cx) * ux + (y - cy) * uy)));
}
function floodCheck(res){
  const f = S.flood, p = res.params, out = {checks: [], below: false}, ck = (s, t, cls) => out.checks.push({k: "Flood", s, t, cls: cls || ""});
  if(f === "pending"){ ck("checking", "", "pending"); return out; }
  if(!f) return out;
  if(f.failed){ ck("not checked", "The FEMA flood map didn't answer on this run, so the flood zone isn't checked."); return out; }
  if(!f.mapped){ ck("no digital flood map", "FEMA's digital flood map (NFHL) has no flood zones here. Check the effective paper map or the local floodplain office."); return out; }
  const zs = esc(f.zones.join(", "));
  if(!f.sfha){ ck(`zone ${zs}`, `FEMA flood map: zone ${zs}, outside the 1% annual chance floodplain.`); return out; }
  if(f.bfe == null){ ck(`zone ${zs}, no published flood elevation`, `FEMA flood zone ${zs} (1% annual chance floodplain) with no published base flood elevation. Expect a floodplain permit, and often a flood study, before grading.`, "warn"); return out; }
  const dat = f.datum && !/NAVD/i.test(f.datum) ? ` The flood map uses ${esc(f.datum)}, not NAVD88, so convert before comparing.` : "";
  if(p.pond){ ck(`zone ${zs}, floodplain permit`, `FEMA flood zone ${zs}, base flood elevation ${fmt(f.bfe, 1)} ft. Digging in the floodplain needs a floodplain permit.${dat}`, "warn"); return out; }
  const low = lowFinish(res);
  if(low < f.bfe){ out.below = true; ck(`zone ${zs}, grade ${fmt(f.bfe - low, 1)} ft below flood level`, `FEMA flood zone ${zs}. The base flood elevation is ${fmt(f.bfe, 1)} ft and the lowest finished grade here is about ${fmt(low, 1)} ft, ${fmt(f.bfe - low, 1)} ft below it. Building there usually means filling to the local freeboard rule (often 1 to 2 ft above the base flood elevation) and a floodplain permit.${dat}`, "warn"); }
  else ck(`zone ${zs}, grade above flood level`, `FEMA flood zone ${zs}. The lowest finished grade here (about ${fmt(low, 1)} ft) is above the base flood elevation (${fmt(f.bfe, 1)} ft). Check the local freeboard rule and floodplain permit.${dat}`, "warn");
  return out;
}
// walls: against the mapped parcel line, or the room the user set
function wallsFor(res){
  if(res.params.pond || !S.frame) return null; const P = S.frame.P;
  if(S.parcel && S.parcel.rings.length) return {w: G.walls(res, largestRing(S.parcel.rings).map(P.f), null), by: "mapped parcel line"};
  const sb = res.params.setback; if(sb != null && isFinite(sb)) return {w: G.walls(res, null, sb), by: `${fmt(sb, 0)} ft of room you set`};
  return null;
}
// a small cut/fill map for an option card, on the scale shared by all three
function thumb(cv, r, top){
  const g = S.grid, d = r.depth; let i0 = g.nx, i1 = -1, j0 = g.ny, j1 = -1;
  for(let j = 0; j < g.ny; j++) for(let i = 0; i < g.nx; i++){ const v = d[j * g.nx + i]; if(v === v){ if(i < i0) i0 = i; if(i > i1) i1 = i; if(j < j0) j0 = j; if(j > j1) j1 = j; } }
  const ctx = cv.getContext("2d"); ctx.clearRect(0, 0, cv.width, cv.height); if(i1 < 0) return;
  const w = i1 - i0 + 1, h = j1 - j0 + 1, src = document.createElement("canvas"); src.width = w; src.height = h;
  const c2 = src.getContext("2d"), img = c2.createImageData(w, h);
  for(let j = 0; j < h; j++) for(let i = 0; i < w; i++) heatPx(img.data, (j * w + i) * 4, d[(j + j0) * g.nx + i + i0], top);
  c2.putImageData(img, 0, 0);
  const s = Math.min((cv.width - 8) / (w * g.dx), (cv.height - 8) / (h * g.dy)), ox = (cv.width - w * g.dx * s) / 2, oy = (cv.height - h * g.dy * s) / 2;
  ctx.drawImage(src, ox, oy, w * g.dx * s, h * g.dy * s);
  ctx.beginPath(); r.prep.pad.forEach(([x, y], k) => { const px = ox + ((x - g.x0) / g.dx - i0) * g.dx * s, py = oy + ((g.ytop - y) / g.dy - j0) * g.dy * s; k ? ctx.lineTo(px, py) : ctx.moveTo(px, py); });
  ctx.closePath(); ctx.lineWidth = 1.5; ctx.strokeStyle = getComputedStyle(cv).color || "#fff"; ctx.stroke();
}

/* several areas on one site */
const kindName = () => $("#kind").selectedOptions[0].textContent;
function saveArea(next){
  if(!S.res) return;
  if(S.areas.length >= 5){ $("#shareMsg").textContent = "Up to 6 areas in one check."; return; }
  S.areas.push({outline: S.outline.map(q => q.slice()), form: snapForm(), res: S.res, opt: selectedGrade, kind: kindName(), label: `Area ${S.areas.length + 1}`});
  drawAreas(); setDrawing(false); clearOutline(); S.hist = []; S.frameKey = null; updDraw();
  if(next !== false){ go("outline"); $("#drawMsg").textContent = `Area ${S.areas.length} is kept on the map. Outline the next area: draw it, place a box or import it.`; }
}
function drawAreas(){
  layers.areas.clearLayers();
  for(const a of S.areas) L.polygon(a.outline.map(([lng, lat]) => [lat, lng]), {color: "#ffd166", weight: 2, dashArray: "5 5", fillOpacity: 0.08, interactive: false})
    .bindTooltip(a.label, {permanent: true, direction: "center", className: "areaTip"}).addTo(layers.areas);
}
function siteRows(){
  return S.areas.map(a => ({label: a.label, kind: a.kind, r: a.res, opt: a.opt}))
    .concat(S.res ? [{label: `Area ${S.areas.length + 1}`, kind: kindName(), r: S.res, opt: selectedGrade, shown: true}] : []);
}
function renderSite(){
  const on = S.areas.length > 0 && !!S.res; $("#sitePanel").hidden = !on; if(!on) return; $("#moreResult").open = true;
  const rows = siteRows(), t = G.siteTotals(rows.map(a => a.r)), hv = haulVals(), sw = S.res.params.swell || 0;
  const netTxt = n => Math.abs(n) < 0.5 ? "None" : `${yards(n)} ${n > 0 ? "in" : "out"}`;
  const loads = hv.err || Math.abs(t.netCY) < 0.5 ? null : Math.ceil(Math.abs(t.netCY) * (1 + sw) / hv.truckCY);
  $("#siteTable").innerHTML = `<table class="nums siteT"><thead><tr><th scope="col">Area</th><th scope="col">Grade</th><th scope="col">Cut CY</th><th scope="col">Fill CY</th><th scope="col">Net CY</th></tr></thead><tbody>
    ${rows.map(a => `<tr${a.shown ? ' class="gradeActive"' : ""}><th scope="row">${esc(a.label)}${a.shown ? " (shown)" : ""}<span class="t-s">${esc(a.kind)}</span></th><td>${a.r.params.pond ? "pond" : `${esc(a.opt || "Base")} ${fmt(a.r.finishAtCenter, 1)}`}</td><td>${yards(a.r.cutCY)}</td><td>${yards(a.r.fillCY)}</td><td>${netTxt(a.r.netCY)}</td></tr>`).join("")}
    <tr class="tot"><th scope="row">Whole site</th><td>${fmt(t.padSqft / SQFT_AC, 2)} ac</td><td>${yards(t.cutCY)}</td><td>${yards(t.fillCY)}</td><td>${netTxt(t.netCY)}${loads ? ` · ${fmt(loads, 0)} loads` : ""}</td></tr></tbody></table>
    <p class="hint">Each area is worked out on its own${t.clipped ? ", and at least one has side slopes past the area read, so its yards are low" : ""}. Where areas touch, their side slopes overlap and the totals count that ground twice.</p>`;
}
$("#addArea").addEventListener("click", () => saveArea(true));
$("#clearAreas").addEventListener("click", () => { S.areas = []; drawAreas(); renderSite(); $("#balanceOut").textContent = ""; });
$("#balanceAll").addEventListener("click", () => {
  const all = siteRows(), movers = all.filter(a => !a.r.params.pond);
  if(!movers.length){ $("#balanceOut").textContent = "Only ponds here, and a pond's depth is set, not balanced."; return; }
  $("#balanceOut").textContent = "Working it out";
  setTimeout(() => {
    const netAt = dl => all.reduce((s, a) => s + (a.r.params.pond ? a.r.netCY : E.solveAt(a.r.prep, a.r.params, a.r.finishAtCenter + dl, false).netCY), 0);
    const d = G.balanceTogether(netAt, 30);
    if(d == null){ $("#balanceOut").textContent = "Raising or lowering every area by up to 30 ft doesn't balance this site. Change the plan for one of the areas."; return; }
    if(Math.abs(d) < 0.005){ $("#balanceOut").textContent = "The areas already balance together: the whole site needs no trucks in or out."; return; }
    $("#balanceOut").innerHTML = `To balance the whole site, ${d >= 0 ? "raise" : "lower"} every ${all.length > movers.length ? "pad and lot (ponds stay as set)" : "area"} by about ${fmt(Math.abs(d), 2)} ft: `
      + movers.map(a => `${esc(a.label)} to ${fmt(a.r.finishAtCenter + d, 2)} ft`).join(", ") + ". The site then needs no trucks in or out. Set those grades in each area's plan to see the details.";
  }, 30);
});

/* share links: the outline and every setting in the link itself */
const FORM_IDS = ["kind", "target", "slopeKind", "slopePct", "slopeAz", "section", "topsoil", "cutH", "fillH", "shrink", "swell", "pondDepth", "pondBottom", "minT", "maxT", "setback"];
const SET_IDS = ["truckCY", "trucks", "miles", "hours", "gradeOffset", "zone", "cint"]; // never the user's own price
function snapForm(){ const o = {mode: (document.querySelector('input[name="mode"]:checked') || {}).value || "balance", edited: Object.keys(S.edited)}; for(const id of FORM_IDS) o[id] = $("#" + id).value; return o; }
function applyForm(o){
  if(!o) return; S.edited = {}; (o.edited || []).forEach(k => S.edited[k] = true);
  if(o.kind){ $("#kind").value = o.kind; $("#kind").dispatchEvent(new Event("change")); }
  for(const id of FORM_IDS) if(o[id] != null && $("#" + id)) $("#" + id).value = String(o[id]).slice(0, 20);
  setMode(o.mode === "elev" ? "elev" : "balance"); $("#slopeKind").dispatchEvent(new Event("change"));
}
function shareState(){
  const areas = S.areas.map(a => ({outline: a.outline.map(([lng, lat]) => [lat, lng]), params: a.form}));
  if(S.closed && S.outline.length >= 3) areas.push({outline: S.outline.map(([lng, lat]) => [lat, lng]), params: snapForm()});
  const settings = {}; for(const id of SET_IDS) settings[id] = $("#" + id).value;
  return {areas, settings, option: selectedGrade};
}
const shareURL = () => location.origin + location.pathname + "#" + G.encodeShare(shareState());
$("#shareBtn").addEventListener("click", async () => {
  const u = shareURL(); history.replaceState(null, "", location.pathname + location.search + "#" + u.split("#")[1]);
  try { await navigator.clipboard.writeText(u); $("#shareMsg").textContent = "Link copied. It opens this same check, with every outline and setting. Your price per yard isn't in it."; }
  catch(_){ $("#shareMsg").innerHTML = `Copy this link: <input class="sharebox" readonly aria-label="Share link" value="${esc(u)}">`; const i = $("#shareMsg input"); i.focus(); i.select(); }
});
async function restoreShare(st){
  $("#findMsg").textContent = "Opening a shared check";
  for(const [k, v] of Object.entries(st.settings)) if(SET_IDS.includes(k) && $("#" + k)) $("#" + k).value = String(v).slice(0, 20);
  for(let i = 0; i < st.areas.length; i++){
    const ring = st.areas[i].outline.map(([lat, lng]) => [lng, lat]), c = ringCenter(ring);
    if(!inTexas(c[1], c[0])){ findSay("The shared outline isn't in Texas."); return; }
    if(i === 0){ S.pt = {lat: c[1], lng: c[0], label: "Shared site"}; if(!st.settings.zone) $("#zone").value = zoneFor(c[1], c[0]); $("#placeLine").textContent = "Shared site"; }
    applyForm(st.areas[i].params); setDrawing(false); clearOutline(); setOutline(ring);
    if(outlineProblem()){ $("#findMsg").textContent = "The shared outline couldn't be opened."; return; }
    await run(); if(!S.res) return;
    if(i < st.areas.length - 1) saveArea(false);
  }
  if(st.option !== "Base") previewGrade(st.option, false);
  $("#findMsg").textContent = "Shared site";
}

/* imports: an outline from KML, GeoJSON or a DXF in Texas State Plane feet */
function dxfToLL(sp){
  for(const k of Object.keys(ZONES)){ // the zone whose own area the drawing lands in
    const ll = sp.map(([e, n]) => proj4("EPSG:" + k, "EPSG:4326", [e, n])), c = ringCenter(ll);
    if(inTexas(c[1], c[0]) && +zoneFor(c[1], c[0]) === +k){ $("#zone").value = k; return ll; }
  }
  return null;
}
$("#importOutline").addEventListener("change", async e => {
  const f = e.target.files[0]; e.target.value = ""; if(!f) return;
  const say = (t, bad) => { const m = S.step === "find" ? $("#findMsg") : $("#importMsg"); m.textContent = t; m.classList.toggle("bad", !!bad); };
  if(f.size > 20e6) return say("That file is over 20 MB.", true);
  if(/\.kmz$/i.test(f.name)) return say("KMZ is a zipped KML. Save it as KML and import that.", true);
  const text = await f.text(); let ring = null, arcs = false;
  const why = {hole: "That outline has a hole in it, and Site Grade Check can't leave a hole ungraded. Draw the parts around the hole as separate areas, or import the outline without the hole if that ground gets graded too.",
    many: n => `That file has ${n} separate shapes. Import one outline at a time.`,
    open: "The outline in that DXF isn't closed. Close the polyline in CAD (or join its ends) and import it again; the tool won't guess the missing side."};
  const isDXF = /\.dxf$/i.test(f.name) || /^\s*0\s*\r?\n\s*SECTION/.test(text);
  const got = isDXF ? G.parseDXFOutline(text) : /<kml|<coordinates/i.test(text) ? G.parseKMLOutline(text) : G.parseGeoJSONOutline(text);
  if(got.error === "hole") return say(why.hole, true);
  if(got.error === "many") return say(why.many(got.count), true);
  if(got.error === "open") return say(why.open, true);
  if(isDXF){
    if(!got.ring) return say("No closed polyline in that DXF. Draw the outline as one closed polyline.", true);
    ring = dxfToLL(got.ring); arcs = !!got.arcs; if(!ring) return say("Those DXF coordinates don't land in Texas in any State Plane zone. The file needs Texas State Plane coordinates in US survey feet.", true);
  } else ring = got.ring ? got.ring.map(([lat, lng]) => [lng, lat]) : null;
  if(!ring) return say("No outline found. Use a KML or GeoJSON polygon, or a closed DXF polyline.", true);
  if(ring.length > 400) return say(`That outline has ${ring.length} corners. Simplify it to 400 or fewer.`, true);
  const c = ringCenter(ring); if(!inTexas(c[1], c[0])) return say(OUTSIDE, true);
  if(!S.pt){ S.pt = {lat: c[1], lng: c[0], label: f.name}; if(!/\.dxf$/i.test(f.name)) $("#zone").value = zoneFor(c[1], c[0]); $("#placeLine").textContent = f.name; }
  setDrawing(false); clearOutline(); setOutline(ring);
  // say what came in before anything is calculated, so a wrong shape or scale shows up here
  const sqft = ringAcres(ring) * SQFT_AC;
  say(`Imported from ${f.name}: ${fmt(sqft / SQFT_AC, sqft < SQFT_AC ? 2 : 1)} acres (${fmt(sqft, 0)} sq ft), ${arcs ? "curves kept, " : ""}${ring.length} points. Check the shape on the map before getting the answer.`);
});
// a design surface or a newer topo, measured against the public ground
$("#surfFile").addEventListener("change", async e => {
  const f = e.target.files[0]; e.target.value = ""; const out = $("#surfOut"); if(!f) return;
  const bad = t => { out.innerHTML = `<p class="bad">${t}</p>`; };
  if(!S.res || !S.frame) return bad("Run a check first, then load the surface.");
  if(f.size > 60e6) return bad("That file is over 60 MB.");
  out.innerHTML = "<p>Reading the file</p>"; await sleep(20);
  const text = await f.text(), isXML = /<(\w+:)?(LandXML|Pnts)/i.test(text), surf = isXML ? G.parseLandXML(text) : G.parseCSVPoints(text);
  if(surf && surf.error === "units") return bad(`That LandXML gives its units as "${esc(surf.unit)}", which this tool doesn't read. Export it in US survey feet, feet or meters.`);
  if(surf && surf.error === "xml") return bad("That file isn't well-formed XML, so it can't be read as LandXML. Export it again from the CAD program.");
  if(surf && surf.error === "surfaces") return bad(`That LandXML holds ${surf.names.length} surfaces (${surf.names.slice(0, 4).map(esc).join(", ")}${surf.names.length > 4 ? ", …" : ""}). Load one surface per file: export the existing ground or the design surface on its own, then load it.`);
  if(surf && surf.error === "hidden") return bad(`Every triangle in that LandXML (${fmt(surf.hidden, 0)}) is marked hidden, so there's no surface to compare.`);
  if(!surf) return bad("That file has no TIN surface (LandXML points and faces) or P,N,E,Z points.");
  if(surf.epsg && String(surf.epsg) !== $("#zone").value)
    return bad(ZONES[surf.epsg] ? `That file says it's in ${esc(ZONES[surf.epsg].name)}, but the zone under CAD files is ${esc(ZONES[$("#zone").value].name)}. Pick the file's zone there and load it again.`
      : `That file says its coordinates are EPSG:${fmt(surf.epsg, 0)}, which isn't one of the Texas State Plane zones in US survey feet this tool reads. Export it in the site's State Plane zone.`);
  const code = "EPSG:" + $("#zone").value, P = S.frame.P;
  const z = G.surfaceGrid(S.gridUS, surf, (e2, n2) => { const [lng, lat] = proj4(code, "EPSG:4326", [e2, n2]); return P.f([lng, lat]); });
  let hit = 0; for(const v of z) if(v === v) hit++;
  if(!hit) return bad(`None of that surface falls on this site in ${esc(ZONES[$("#zone").value].name)}. Check the zone under CAD files, and that the file is in US survey feet.`);
  // what was read: units, coordinate system, hidden triangles and the surface's own area, so a wrong file shows up here
  const read = isXML ? `<p class="hint">Read ${fmt(surf.faces.length, 0)} triangles covering ${fmt(surf.sqft / SQFT_AC, 2)} acres${surf.hidden ? `; skipped ${fmt(surf.hidden, 0)} the file marks hidden` : ""}. Units: ${surf.unitGiven ? ({ussurveyfoot: "US survey feet", foot: "feet", internationalfoot: "international feet", meter: "meters", millimeter: "millimeters", centimeter: "centimeters", kilometer: "kilometers"}[surf.unit.replace(/[\s_-]/g, "").toLowerCase()] || esc(surf.unit)) : "not stated, read as US survey feet"}. Coordinates: ${surf.epsg ? esc(ZONES[surf.epsg].name) : surf.csName ? esc(surf.csName) + ", read in the zone under CAD files" : "not stated, read in the zone under CAD files"}.</p>`
    : `<p class="hint">Read ${fmt(surf.pts.length, 0)} points, as US survey feet in the zone under CAD files.</p>`;
  S.surfLoaded = {z, read, name: f.name}; renderSurf();
});
// draw the comparison for the loaded surface; runs again when the kind or a check box changes
function renderSurf(){
  const out = $("#surfOut"), L0 = S.surfLoaded; if(!L0 || !S.res) return;
  const kind = $("#surfKind").value, design = kind === "design", d = G.surfaceDiff(S.gridUS, L0.z, design ? S.pad : null);
  if(!d.sqft){ S.surfCompare = null; out.innerHTML = `<p class="bad">${design ? "The surface doesn't reach into the outline." : "The surface doesn't overlap the area read."}</p>`; return; }
  const v = G.compareVerdict(d, kind, {datum: $("#chkDatum").checked, align: $("#chkAlign").checked, control: $("#chkControl").checked});
  drawHeat({depth: d.depth}, false);
  const ac = sq => `${fmt(sq / SQFT_AC, sq < SQFT_AC ? 2 : 1)} ac`, ref = `the public lidar${S.lidar && S.lidar.year ? ` (flown ${S.lidar.year})` : ""}`;
  const why = {gap: `About ${fmt(sig(d.gapSqft, 2), 0)} sq ft of the compared area has no data on one side, so the total can't be given.`,
    offset: `The whole surface sits about ${fmt(Math.abs(d.medianFt), 2)} ft ${d.medianFt > 0 ? "above" : "below"} the reference, almost evenly (spread ${fmt(d.spreadFt, 2)} ft). That is what a vertical datum or reference difference looks like, not dirt moved, so no quantity is given. Check both against one control point.`,
    unverified: "Until the three checks above are done, a difference here is a difference between two references, not a change in the ground, so no change quantity is given."};
  const rows = `<tr><th>Above reference</th><td>${ac(d.aboveSqft)}, up to ${fmt(d.maxUp, 1)} ft${v.withhold ? "" : ` · about ${yards(d.aboveCY)} CY`}</td></tr>
    <tr><th>Below reference</th><td>${ac(d.belowSqft)}, up to ${fmt(d.maxDown, 1)} ft${v.withhold ? "" : ` · about ${yards(d.belowCY)} CY`}</td></tr>
    <tr><th>Compared</th><td>${ac(d.sqft)}${design && d.sqft < S.res.padSqft * 0.95 ? ` of the ${ac(S.res.padSqft)} outline` : ""} against ${ref}</td></tr>
    <tr><th>Status</th><td><b>${esc(v.status)}</b>${v.status !== v.alignment ? ` · ${esc(v.alignment)}` : ""}</td></tr>`;
  out.innerHTML = `<table class="nums">${rows}</table>
    ${v.reasons.map(r => `<p class="warnline">${why[r]}</p>`).join("")}
    <p class="hint">${design ? "Above reference means the design sits higher than the ground (fill); below means cut. Straight surface-to-ground volumes, with no topsoil, section or shrink applied." : "Above and below are measured against the lidar, not against what the ground was at any date."} Differences under about 0.1 ft are within the lidar's error. Planning only: this is not a survey and the confidence rating is not a survey accuracy.</p>
    ${L0.read}<button class="btn small" type="button" id="surfBack">Show the grade map again</button>`;
  S.surfCompare = {kind, status: v.status, alignment: v.alignment, withhold: v.withhold, file: L0.name,
    above: v.withhold ? null : d.aboveCY, below: v.withhold ? null : d.belowCY, aboveSqft: d.aboveSqft, belowSqft: d.belowSqft};
  $("#surfBack").addEventListener("click", () => { drawHeat(S.res, false); out.innerHTML = ""; S.surfLoaded = null; S.surfCompare = null; });
}
for(const id of ["surfKind", "chkDatum", "chkAlign", "chkControl"]) $("#" + id).addEventListener("change", renderSurf);

/* grade limits: read the ground at a tapped point (USGS 3DEP) and set the lowest finish above it */
$("#pickBtn").addEventListener("click", () => {
  S.picking = !S.picking; map.getContainer().style.cursor = S.picking ? "crosshair" : "";
  $("#pickBtn").textContent = S.picking ? "Now tap the point on the map" : "Set the lowest from a point on the map";
  $("#pickMsg").textContent = S.picking ? "Tap the street, curb or other point the pad has to sit above." : "";
  if(S.picking && isPhone()) scrollTo($("#mapwrap"));
});
map.on("click", async e => {
  if(!S.picking) return; S.picking = false; map.getContainer().style.cursor = "";
  $("#pickBtn").textContent = "Set the lowest from a point on the map"; $("#pickMsg").textContent = "Reading the ground there";
  try {
    const j = await getJSON(CONFIG.dem + "/identify?" + qs({geometry: JSON.stringify({x: e.latlng.lng, y: e.latlng.lat, spatialReference: {wkid: 4326}}), geometryType: "esriGeometryPoint",
      returnGeometry: false, returnCatalogItems: false, f: "json"}), null, 12000);
    const m = parseFloat(j.value); if(!isFinite(m)) throw new Error("no value");
    const a = raw("pickAbove"), add = a != null && isFinite(a) ? a : 0, z = m * M_FT;
    $("#minT").value = (z + add).toFixed(1); $("#minT").dispatchEvent(new Event("input", {bubbles: true}));
    L.circleMarker(e.latlng, {radius: 5, color: "#fff", weight: 2, fillColor: "#ffd166", fillOpacity: 1}).bindTooltip(`Ground ${fmt(z, 1)} ft`).addTo(layers.pin);
    $("#pickMsg").textContent = `Ground there is about ${fmt(z, 1)} ft, so the lowest finish is set to ${fmt(z + add, 1)} ft.`;
    if(isPhone()) scrollTo($("#rail"));
  } catch(_){ $("#pickMsg").textContent = "The USGS elevation service didn't answer. Type the lowest finish instead."; }
});

/* the brief's aerial: Esri World Imagery for the area read, with this option's cut and fill over it */
async function briefAerial(){
  if(!S.frame || !S.heatURL) return "";
  // ask in Web Mercator (the service's own tiles); asking for an image in lat/long fails at site scale
  const g = S.grid, [[s, w], [n, e]] = S.frame.bounds, R = 6378137, mx = x => R * x * Math.PI / 180, my = y => R * Math.log(Math.tan(Math.PI / 4 + y * Math.PI / 360));
  // and no finer than about 0.3 m a pixel: past the imagery's own detail the service refuses the request
  const W = Math.max(200, Math.min(900, Math.round((mx(e) - mx(w)) / 0.3))), H = Math.max(100, Math.min(1400, Math.round(W * (my(n) - my(s)) / (mx(e) - mx(w)))));
  const url = CONFIG.imageryExport + "?" + qs({bbox: [mx(w), my(s), mx(e), my(n)].map(v => v.toFixed(2)).join(","), bboxSR: 3857, imageSR: 3857, size: W + "," + H, format: "jpg", f: "image"});
  const ok = await new Promise(res => { const img = new Image(), t = setTimeout(() => res(false), 7000);
    img.onload = () => { clearTimeout(t); res(true); }; img.onerror = () => { clearTimeout(t); res(false); }; img.src = url; });
  if(!ok) return "";
  const poly = S.outline.map(([lng, lat]) => `${((lng - w) / (e - w) * 100).toFixed(3)},${((n - lat) / (n - s) * 100).toFixed(3)}`).join(" ");
  return `<figure class="briefAerial"><div class="ba" style="--r:${((g.nx * g.dx) / (g.ny * g.dy)).toFixed(4)}"><img src="${url}" alt="Aerial image of the site"><img src="${S.heatURL}" alt="" class="ba-heat">
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polygon points="${poly}" fill="none" stroke="#fff" stroke-width="2" vector-effect="non-scaling-stroke"/></svg></div>
    <figcaption>Cut in blue, fill in red, for the ${selectedGrade.toLowerCase()} grade. Imagery: Esri, Maxar, Earthstar Geographics. The photo date varies and isn't the lidar date.</figcaption></figure>`;
}

/* the quote-ready packet, shown with each request */
function packetText(){
  if(!S.res) return "";
  const lines = [`Site Grade Check · ${S.pt ? S.pt.label : "Texas site"} · ${new Date().toLocaleDateString("en-US")}`, `Open the check: ${shareURL()}`, ""];
  for(const a of siteRows()){ const r = a.r, p = r.params, n = r.netCY;
    lines.push(`${a.label} (${a.kind}): ${fmt(r.padSqft, 0)} sq ft; ${p.pond ? `pond bottom ${fmt(r.finishAtCenter, 1)} ft` : `${a.opt || "Base"} grade ${fmt(r.finishAtCenter, 2)} ft at center`}; cut ${yards(r.cutCY)} CY, fill ${yards(r.fillCY)} CY, ${Math.abs(n) < 0.5 ? "no haul" : `${yards(n)} CY ${n > 0 ? "in" : "out"}`}.`); }
  if(S.conf) lines.push("", `Confidence: ${S.conf.level}. ${S.conf.why.join(" ")}`);
  const flags = S.flags || [];
  if(flags.length) lines.push("", "Flags:", ...flags.map(x => "- " + x));
  lines.push("", source());
  return lines.join("\n");
}

/* the guided example: Find, Outline, Plan, Answer with one caption each. Any tap or key stops it. */
async function tour(){
  if(S.tour) return; S.tour = true; try { localStorage.setItem("gcTourSeen", "1"); } catch(_){}
  $("#tourBtn").classList.remove("red");
  const cap = $("#tourCap"), say = t => { cap.textContent = t; cap.hidden = false; };
  const stop = e => { if(e.isTrusted && !(e.target.closest && e.target.closest("#tourBtn"))) S.tour = false; };
  document.addEventListener("pointerdown", stop, true); document.addEventListener("keydown", stop, true);
  const wait = async (ms, cond) => { const t0 = Date.now(); while(S.tour && Date.now() - t0 < ms){ if(cond && cond()) return true; await sleep(150); } return S.tour && (!cond || cond()); };
  try {
    say("1 of 4 · Find the site: type an address or paste coordinates. Tap anywhere to stop.");
    if(!await wait(2200)) return; $("#q").value = "32.7505, -97.3340"; $("#findForm").requestSubmit();
    if(!await wait(15000, () => S.step === "outline")) return;
    say("2 of 4 · Outline the area: draw its corners, use the parcel, import a file, or place a box.");
    if(!await wait(2800)) return; $("#boxBtn").click();
    if(!await wait(5000, () => S.step === "plan")) return;
    say("3 of 4 · Plan the grade: use the dirt on site, or set the elevation you need.");
    if(!await wait(2800)) return; $("#runBtn").click();
    if(!await wait(90000, () => S.step === "answer" && !!S.res)) return;
    say("4 of 4 · The answer: compare Lower, Base and Higher, then print a one-page brief.");
    await wait(5000);
  } finally { cap.hidden = true; S.tour = false; document.removeEventListener("pointerdown", stop, true); document.removeEventListener("keydown", stop, true); }
}
$("#tourBtn").addEventListener("click", tour);
$("#phoneBar").addEventListener("click", () => { scrollTo($("#rail")); const h = $("#result .answer-line"); if(h){ h.setAttribute("tabindex", "-1"); h.focus({preventScroll: true}); } });

/* ===== round 4: keyboard import, plan entry, before/after map ===== */
// the import buttons are labels; Enter or Space opens the file picker
document.querySelectorAll(".filebtn[for]").forEach(l => l.addEventListener("keydown", e => {
  if(e.key === "Enter" || e.key === " "){ e.preventDefault(); document.getElementById(l.htmlFor).click(); }
}));
$("#planBtn").addEventListener("click", () => {
  $("#surfKind").value = "design"; const c = $("#surfCard"); c.scrollIntoView({behavior: calm() ? "auto" : "smooth", block: "start"});
  $("#surfFile").focus({preventScroll: true});
});
// the map view: cut and fill, the existing ground, or the finished grade, each shaded so the shape reads
S.view = "cut";
function elevPx(px, o, t, shade){
  // low green-gray to high tan, darkened by the hillshade
  const r = 70 + 150 * t, g = 110 + 95 * t, b = 90 + 40 * t, k = 0.55 + 0.45 * shade;
  px[o] = Math.round(r * k); px[o + 1] = Math.round(g * k); px[o + 2] = Math.round(b * k); px[o + 3] = 225;
}
function drawView(){
  const res = S.res; if(!res || !res.ok) return;
  if(S.view === "cut"){ drawHeat(res, false); return; }
  const g = S.grid, d = res.depth, fin = S.view === "finish", z = new Float32Array(g.z.length);
  let lo = Infinity, hi = -Infinity;
  for(let k = 0; k < z.length; k++){ const v = g.z[k]; z[k] = fin && d[k] === d[k] ? v + d[k] : v;
    if(d[k] === d[k]){ if(g.z[k] < lo) lo = g.z[k]; if(g.z[k] > hi) hi = g.z[k]; if(v + d[k] < lo) lo = v + d[k]; if(v + d[k] > hi) hi = v + d[k]; } }
  if(!isFinite(lo)){ lo = res.ground.min; hi = res.ground.max; }
  const span = Math.max(1, hi - lo), cv = document.createElement("canvas"); cv.width = g.nx; cv.height = g.ny;
  const ctx = cv.getContext("2d"), img = ctx.createImageData(g.nx, g.ny), ex = Math.max(3, Math.min(20, 40 / span)); // more relief shading on flat ground
  for(let j = 1; j < g.ny - 1; j++) for(let i = 1; i < g.nx - 1; i++){
    const k = j * g.nx + i, v = z[k]; if(!(v === v)) continue;
    const dzdx = (z[k + 1] - z[k - 1]) / (2 * g.dx) * ex, dzdy = (z[k - g.nx] - z[k + g.nx]) / (2 * g.dy) * ex;
    const shade = !(dzdx === dzdx && dzdy === dzdy) ? 0.8 : Math.max(0, Math.min(1, (1 + 0.7 * dzdx - 0.7 * dzdy) / Math.sqrt(1 + dzdx * dzdx + dzdy * dzdy)));
    elevPx(img.data, k * 4, Math.max(0, Math.min(1, (v - lo) / span)), shade);
  }
  ctx.putImageData(img, 0, 0);
  if(S.overlay) map.removeLayer(S.overlay);
  S.overlay = L.imageOverlay(cv.toDataURL(), S.frame.bounds, {opacity: 0.9, interactive: false}).addTo(map);
  layers.labels.clearLayers();
  $("#legend").innerHTML = viewSwitch() + `<div class="lg-h">${fin ? "Finished grade" : "Existing ground"} (ft)</div><div class="lg-bar elev"></div><div class="lg-s"><span>${fmt(lo, 0)}</span><span>${fmt(hi, 0)}</span></div>`;
  $("#legend").hidden = false;
}
function viewSwitch(){
  const b = (v, t) => `<button type="button" data-view="${v}" aria-pressed="${S.view === v}">${t}</button>`;
  return `<div class="viewsw" role="group" aria-label="Map view">${b("ground", "Before")}${b("finish", "After")}${b("cut", "Cut / fill")}</div>`;
}
$("#legend").addEventListener("click", e => {
  const b = e.target.closest("[data-view]"); if(!b) return; S.view = b.dataset.view; drawView();
  const n = $(`#legend [data-view="${S.view}"]`); if(n) n.focus();
});
map.on("zoomend", () => { if(S.res && S.res.ok && S.view === "cut" && S.step === "answer") drawLabels(S.res); });
/* ===== Requests (demo: shown, never sent) ===== */
const CTA = {topo: "Get a survey of this site", stake: "Stake the pad", verify: "Verify the grading or get an as-built", email: "Email me this answer"};
let lastFocus = null;
document.addEventListener("click", e => {
  const a = e.target.closest("[data-cta]"); if(!a) return; e.preventDefault(); const kind = a.dataset.cta, r = S.res;
  const sent = r ? `<ul class="sent"><li>The outline on the map${S.pt ? ` at ${esc(S.pt.label)}` : ""}</li><li>What you're grading and your settings</li><li>The numbers above, and the data source they came from</li>${S.parcel ? "<li>The appraisal parcel ID</li>" : ""}</ul>` : "";
  $("#modalH").textContent = (kind === "stake" && r && r.params.pond) ? "Stake the pond" : (CTA[kind] || "Request");
  $("#modalBody").innerHTML = `<form class="req" onsubmit="return false">
    <div class="grid2"><label class="lab">Name<input autocomplete="name"></label><label class="lab">Company<input autocomplete="organization"></label>
    <label class="lab">Email<input type="email" autocomplete="email"></label><label class="lab">Phone<input type="tel" autocomplete="tel"></label></div>
    <label class="lab">Anything we should know<textarea rows="3"></textarea></label>
    <button class="btn red" type="button" disabled>Send (turned off in the demo)</button>
  </form>
  ${sent ? `<p class="hint">Sent with your request, so you don't have to type it again:</p>${sent}` : ""}
  ${r ? `<details class="packet"><summary>The quote-ready packet</summary><pre id="packetText">${esc(packetText())}</pre><button class="btn small" type="button" id="copyPacket">Copy the packet</button> <span class="hint" id="packetMsg" aria-live="polite"></span></details>` : ""}`;
  const cp = $("#copyPacket"); if(cp) cp.addEventListener("click", async () => { try { await navigator.clipboard.writeText($("#packetText").textContent); $("#packetMsg").textContent = "Copied."; } catch(_){ $("#packetMsg").textContent = "Select the text above and copy it."; } });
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

/* ===== Start ===== */
go("find", false); updDraw(); setMode("balance");
try { if(!localStorage.getItem("gcTourSeen")) $("#tourBtn").classList.add("red"); } catch(_){}
const shared = G.decodeShare(location.hash);
if(shared) restoreShare(shared);
/* ?ll=lat,lng opens straight to a place (handy for demos) */
const q0 = new URLSearchParams(location.search), ll = q0.get("ll");
if(ll && !shared){ const p = parseCoords(ll); if(p){ $("#q").value = ll; if(inTexas(p.lat, p.lng)){ $("#findMsg").textContent = p.label; goTo(p); } else findSay(OUTSIDE); } }
if(q0.get("test") === "1"){ // hooks for automated tests only
  window.__grade = S;
  window.__gradeOutline = ring => { setDrawing(false); clearOutline(); setOutline(ring.slice()); };
}
})();

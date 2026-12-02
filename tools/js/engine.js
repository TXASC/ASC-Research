/* ASC free tools: shared engine.
   Lines 81-322 of screen/screen.js (helpers, cached and retried public reads, location parsing,
   Texas outline, geometry, 3DEP TIFF reader) are copied here unchanged so the tools read
   public services exactly the way Site Screen does. When those screen.js lines change, copy them here again. */
"use strict";
const DRY = /[?&]dry=1/.test(location.search);
const CONFIG = {
  geocoder: "https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer",
  parcels: "https://feature.geographic.texas.gov/arcgis/rest/services/Parcels/stratmap_land_parcels_48_most_recent/MapServer",
  cities: "https://feature.geographic.texas.gov/arcgis/rest/services/City_Boundaries/Texas_City_Boundaries/MapServer",
  fema: "https://hazards.fema.gov/arcgis/rest/services/public/NFHL/MapServer/28",
  nwi: "https://fwspublicservices.wim.usgs.gov/wetlandsmapservice/rest/services/Wetlands/MapServer/0",
  sda: "https://SDMDataAccess.sc.egov.usda.gov/Tabular/post.rest",
  dem: "https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer",
  lidarIndex: "https://index.nationalmap.gov/arcgis/rest/services/3DEPElevationIndex/MapServer/8",
  lines: "https://services1.arcgis.com/Hp6G80Pky0om7QvQ/arcgis/rest/services/Electric_Power_Transmission_Lines/FeatureServer/0",
  imagery: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/export",
  roadsTx: "https://services.arcgis.com/KTcxiTD9dsQw4r7Z/arcgis/rest/services/TxDOT_Roadways/FeatureServer/0",
  dallasCrm: "https://egis.dallascityhall.com/arcgis/rest/services/Crm_public/CrmLayers/MapServer/0",
  counties: "https://services.arcgis.com/KTcxiTD9dsQw4r7Z/arcgis/rest/services/Texas_County_Boundaries/FeatureServer/0",
  // added for the presets
  rrc: "https://gis.rrc.texas.gov/server/rest/services/rrc_public/RRC_Public_Viewer_Srvs/MapServer",
  waterCcn: "https://services2.arcgis.com/LYMgRMwHfrWWEg3s/arcgis/rest/services/PUCT_Water_CCN_Service_Areas/FeatureServer/0",
  sewerCcn: "https://services3.arcgis.com/65cjxRz7QPkb5HMT/arcgis/rest/services/PUC_CCN_SEWER_TSMS/FeatureServer",
  waterDistricts: "https://services2.arcgis.com/LYMgRMwHfrWWEg3s/arcgis/rest/services/TCEQ_Water_Districts/FeatureServer/0",
  aadt: "https://services.arcgis.com/KTcxiTD9dsQw4r7Z/arcgis/rest/services/TxDOT_AADT_Annuals_(Public_View)/FeatureServer/0",
  txdotProjects: "https://services.arcgis.com/KTcxiTD9dsQw4r7Z/arcgis/rest/services/TxDOT_Projects_Info/FeatureServer/0",
  oz: "https://services.arcgis.com/VTyQ9soqVukalItT/arcgis/rest/services/Opportunity_Zones/FeatureServer/13",
  schools: "https://nces.ed.gov/opengis/rest/services/K12_School_Locations/EDGE_GEOCODE_PUBLICSCH_2324/MapServer/0",
  hospitals: "https://services1.arcgis.com/Hp6G80Pky0om7QvQ/ArcGIS/rest/services/Hospitals_gdb/FeatureServer/0",
  acsIncome: "https://services.arcgis.com/P3ePLMYs2RVChkJx/arcgis/rest/services/ACS_Median_Household_Income_View_Boundaries/FeatureServer/2",
  acsBasics: "https://services.arcgis.com/P3ePLMYs2RVChkJx/arcgis/rest/services/ACS_Population_and_Housing_Basics_View_Boundaries/FeatureServer/2",
  quoteUrl: "https://www.txasc.com/contact",
  screenUrl: "https://www.txasc.com/site-screen"
};
const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const qs = o => Object.entries(o).map(([k,v]) => k + "=" + encodeURIComponent(v)).join("&");
const R = 6378137, FT = 3.280839895, SQFT_AC = 43560;
const fmt = (n, d=0) => n == null || !isFinite(n) ? "–" : Number(n).toLocaleString("en-US", {maximumFractionDigits:d, minimumFractionDigits:d});
const sig2 = n => { if(!n) return 0; const p = Math.pow(10, Math.floor(Math.log10(Math.abs(n))) - 1); return Math.round(n/p)*p; };
const ac = sqft => sqft / SQFT_AC;
const acTxt = a => a >= 100 ? fmt(a,0) : a >= 10 ? fmt(a,1) : fmt(a,2);
const today = () => new Date().toLocaleDateString("en-US", {month:"short", day:"numeric", year:"numeric"});
const sleep = ms => new Promise(r => setTimeout(r, ms));
const nul = v => (v == null || v === "Null" || v === "") ? null : v;

/* Public answers are cached in this browser for a week, so a repeat screen, a short-list reopen or a bulk rerun is instant
   and reads the same data. Failures are never cached. */
const CACHE_NAME = "asc-screen-v1", CACHE_TTL = 7*864e5;
const hashKey = str => { let a = 0x811c9dc5, b = 5381; for(let i=0;i<str.length;i++){ const c = str.charCodeAt(i); a = Math.imul(a ^ c, 16777619); b = (Math.imul(b, 33) + c) | 0; } return (a>>>0).toString(16) + (b>>>0).toString(16); };
const cacheKey = (url, opt) => opt && opt.body ? "https://cache.asc.invalid/post/" + hashKey(url + "\n" + opt.body) : url;
async function cacheGet(key){ try { if(!self.caches) return null; const c = await caches.open(CACHE_NAME), r = await c.match(key); if(!r) return null;
  if(Date.now() - (+r.headers.get("x-at")||0) > CACHE_TTL){ c.delete(key); return null; } return r; } catch(_){ return null; } }
async function cachePut(key, body, type){ try { if(!self.caches) return; const c = await caches.open(CACHE_NAME); await c.put(key, new Response(body, {headers:{"content-type":type, "x-at":String(Date.now())}})); } catch(_){} }
/* Public map services drop requests now and then (a busy server, a rate limit answered without CORS headers,
   which the browser reports as a network error). Each read gets up to three tries with a short, jittered backoff.
   ArcGIS query and identify reads switch to a form POST after a network error or when the URL is long: a plain
   form POST needs no CORS preflight and carries no URL-length limit. */
const ARC_RE = /\/(query|identify|findAddressCandidates)\?/;
async function fetchOnce(url, opt, ms, post){
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), ms);
  try {
    let r;
    if(post){ const i = url.indexOf("?"); r = await fetch(url.slice(0, i), {method:"POST", body:new URLSearchParams(url.slice(i+1)), signal:ctl.signal}); }
    else r = await fetch(url, {...opt, signal: ctl.signal});
    if(!r.ok) throw Object.assign(new Error("HTTP " + r.status), {status:r.status});
    const txt = await r.text(), j = JSON.parse(txt);
    if(j && j.error){ const c = +j.error.code || 0; throw Object.assign(new Error(j.error.message || "service error"), {status:c, service:true}); }
    return {j, txt};
  } finally { clearTimeout(t); }
}
const retryable = e => !e.status || e.status === 429 || e.status >= 500 || e.name === "AbortError";
async function getJSON(url, opt={}, ms=12000, {cache=true, tries=3}={}){
  const key = cacheKey(url, opt);
  if(cache){ const hit = await cacheGet(key); if(hit){ try { return await hit.json(); } catch(_){} } }
  const arc = ARC_RE.test(url) && !opt.method;
  let post = arc && url.length > 1800, last;
  for(let n = 0; n < tries; n++){
    try { const {j, txt} = await fetchOnce(url, opt, ms, post); if(cache) cachePut(key, txt, "application/json"); return j; }
    catch(e){ last = e; if(!retryable(e) || n === tries-1) break;
      if(arc && !e.status && e.name !== "AbortError") post = !post; // network-level failure: try the other request shape
      await sleep(350 * Math.pow(2, n) + Math.random()*250); }
  }
  throw last;
}
function toast(msg){ const t = $("#toast"); t.textContent = msg; t.classList.add("on"); clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove("on"), 2600); }

/* ===== Plus codes ===== */
const OLC = "23456789CFGHJMPQRVWX";
function olcDecode(code){
  const c = code.toUpperCase().replace("+","").replace(/0+$/,"");
  let lat=-90, lng=-180, res=20, last=20;
  for(let i=0;i<Math.min(10,c.length);i+=2){ lat+=OLC.indexOf(c[i])*res; lng+=OLC.indexOf(c[i+1])*res; last=res; res/=20; }
  let ls=last, gs=last;
  for(let i=10;i<c.length;i++){ const d=OLC.indexOf(c[i]); ls/=5; gs/=4; lat+=Math.floor(d/4)*ls; lng+=(d%4)*gs; }
  return {lat:lat+ls/2, lng:lng+gs/2};
}
function olcEncodePrefix(lat,lng,len){
  lat=Math.min(89.9999,Math.max(-90,lat))+90; lng=((lng+180)%360+360)%360; let out="", res=20;
  for(let i=0;i<len;i+=2){ const a=Math.floor(lat/res), b=Math.floor(lng/res); out+=OLC[a]+OLC[b]; lat-=a*res; lng-=b*res; res/=20; }
  return out;
}
function olcRecover(short, ref){
  const s=short.toUpperCase(), pad=8-s.indexOf("+");
  const res=Math.pow(20,2-pad/2), half=res/2;
  const p=olcDecode(olcEncodePrefix(ref.lat,ref.lng,pad)+s);
  if(ref.lat+half<p.lat) p.lat-=res; else if(ref.lat-half>p.lat) p.lat+=res;
  if(ref.lng+half<p.lng) p.lng-=res; else if(ref.lng-half>p.lng) p.lng+=res;
  return p;
}

/* ===== Parse any location format ===== */
function dms(str){
  const re=/(\d{1,3})[°\s]+(\d{1,2})['′\s]+(\d{1,2}(?:\.\d+)?)["″]?\s*([NSEW])/gi; const out=[]; let m;
  while((m=re.exec(str))){ let v=+m[1]+m[2]/60+m[3]/3600; if(/[SW]/i.test(m[4])) v=-v; out.push({v,h:m[4].toUpperCase()}); }
  if(out.length===2){ const la=out.find(o=>/[NS]/.test(o.h)), lo=out.find(o=>/[EW]/.test(o.h)); if(la&&lo) return {lat:la.v,lng:lo.v}; }
  return null;
}
/* the city and house number the visitor typed, so a match in another city or on another house is caught */
function addrAsk(text){ const t = String(text||"").toUpperCase().replace(/\s+/g," ").trim(), parts = t.split(/\s*,\s*/);
  const num = (t.match(/^(\d{1,6})\s+[A-Z0-9]/) || [])[1] || null;
  let city = null; if(parts.length >= 2){ const c = parts.slice(1).map(x=>x.replace(/\b(TX|TEXAS)\b|\d{5}(-\d{4})?/g,"").trim()).filter(Boolean); city = c[0] || null; }
  return {num, city, street:parts[0].replace(/^\d+\s+/,"")}; }
const ADDR_TYPES = /^(PointAddress|Subaddress|StreetAddress|StreetAddressExt|ParcelAddress)$/;
async function geocode(text){
  const j = await getJSON(CONFIG.geocoder + "/findAddressCandidates?" + qs({SingleLine:text, f:"json", maxLocations:5, countryCode:"USA", outFields:"Match_addr,Addr_type,City,AddNum", searchExtent:"-106.7,25.8,-93.5,36.6"}));
  const all = (j.candidates||[]).filter(c=>c.score >= 75); if(!all.length) return null;
  const ask = addrAsk(text), sameCity = c => !ask.city || String((c.attributes||{}).City||"").toUpperCase() === ask.city;
  // a rooftop or parcel point in the city asked for beats a higher-scoring street or ZIP match elsewhere
  const rank = c => (sameCity(c) ? 4 : 0) + (/^(PointAddress|Subaddress|ParcelAddress)$/.test((c.attributes||{}).Addr_type) ? 2 : ADDR_TYPES.test((c.attributes||{}).Addr_type) ? 1 : 0) + c.score/1000;
  const c = all.slice().sort((m,n)=>rank(n)-rank(m))[0], at = c.attributes||{};
  return {lat:c.location.y, lng:c.location.x, label:at.Match_addr || c.address, addrType:at.Addr_type || null, foundCity:at.City || null,
    askCity:ask.city, askNum:ask.num, askStreet:ask.street, cityMismatch:!!(ask.city && at.City && !sameCity(c))};
}
async function parseLocation(raw){
  const s = raw.trim(); if(!s) throw new Error("Enter an address, coordinates, a plus code or a map link.");
  let m = s.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/) || s.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/) || s.match(/[?&](?:q|ll|query|center)=(-?\d+\.\d+)(?:,|%2C)\s*(-?\d+\.\d+)/i);
  if(m) return {lat:+m[1], lng:+m[2], kind:"Map pin"};
  if(/^https?:\/\//i.test(s)) throw new Error("That link doesn't carry coordinates. In Google Maps, drop a pin and copy the coordinates shown, or share the full link from the address bar.");
  const d = dms(s); if(d) return {...d, kind:"Coordinates"};
  m = s.match(/^\s*(-?\d{1,3}\.\d+)\s*[, ]\s*(-?\d{1,3}\.\d+)\s*$/);
  if(m){ let a=+m[1], b=+m[2]; if(Math.abs(a)>90) [a,b]=[b,a]; if(a>0 && b>0 && a<40) b=-b; return {lat:a, lng:b, kind:"Coordinates"}; }
  m = s.match(/\b([23456789CFGHJMPQRVWX]{2,8}\+[23456789CFGHJMPQRVWX]{2,})\b/i);
  if(m){
    const code = m[1];
    if(code.indexOf("+") === 8) return {...olcDecode(code), kind:"Plus code"};
    const locality = s.replace(code,"").replace(/^[\s,]+|[\s,]+$/g,"");
    let ref = {lat:32.85, lng:-96.85};
    if(locality){ try{ const g = await geocode(locality + ", TX"); if(g) ref = g; }catch(e){} }
    return {...olcRecover(code, ref), kind:"Plus code"};
  }
  let g;
  try { g = await geocode(/\btx\b|texas/i.test(s) ? s : s + ", TX"); }
  catch(e){ throw new Error("The address search service didn't answer. Paste coordinates or a plus code instead, or try again in a minute."); }
  if(!g) throw new Error("We couldn't place that address. Add the city, or paste coordinates or a map link.");
  return {...g, kind:"Address"};
}
// Texas outline (US Census cartographic boundary, simplified to ~1 km). The coast and rivers are coarse at this
// scale, so a point within ~3 km of the line is let through and the statewide parcel lookup decides.
const TX_OUTLINE = [[[-103.004,36.501],[-100,36.5],[-100,34.561],[-99.928,34.577],[-99.709,34.387],[-99.601,34.374],[-99.58,34.416],[-99.519,34.415],[-99.44,34.374],[-99.397,34.378],[-99.382,34.457],[-99.318,34.408],[-99.26,34.404],[-99.275,34.385],[-99.21,34.337],[-99.192,34.216],[-99.128,34.219],[-99.12,34.202],[-99.077,34.211],[-99.045,34.198],[-98.988,34.221],[-98.919,34.182],[-98.765,34.136],[-98.69,34.133],[-98.647,34.165],[-98.571,34.145],[-98.485,34.062],[-98.413,34.085],[-98.403,34.123],[-98.363,34.157],[-98.169,34.114],[-98.108,34.154],[-98.094,34.111],[-98.123,34.081],[-98.087,34.003],[-98.019,33.994],[-97.972,34.006],[-97.947,33.989],[-97.972,33.937],[-97.954,33.938],[-97.968,33.882],[-97.879,33.85],[-97.835,33.858],[-97.688,33.987],[-97.656,33.989],[-97.588,33.953],[-97.599,33.918],[-97.559,33.897],[-97.502,33.92],[-97.459,33.904],[-97.462,33.849],[-97.444,33.824],[-97.372,33.819],[-97.333,33.874],[-97.301,33.88],[-97.254,33.864],[-97.247,33.9],[-97.211,33.916],[-97.179,33.892],[-97.171,33.836],[-97.207,33.81],[-97.164,33.729],[-97.125,33.717],[-97.085,33.744],[-97.096,33.799],[-97.049,33.818],[-97.089,33.854],[-97.042,33.837],[-96.985,33.886],[-96.996,33.949],[-96.974,33.936],[-96.924,33.959],[-96.906,33.95],[-96.884,33.868],[-96.852,33.847],[-96.83,33.875],[-96.784,33.863],[-96.769,33.827],[-96.705,33.835],[-96.676,33.909],[-96.586,33.895],[-96.629,33.845],[-96.572,33.819],[-96.533,33.823],[-96.504,33.774],[-96.428,33.779],[-96.364,33.692],[-96.321,33.695],[-96.296,33.764],[-96.227,33.748],[-96.177,33.76],[-96.149,33.837],[-96.098,33.831],[-96.102,33.848],[-96.048,33.837],[-95.94,33.861],[-95.937,33.887],[-95.833,33.835],[-95.8,33.861],[-95.754,33.854],[-95.757,33.892],[-95.685,33.89],[-95.599,33.934],[-95.563,33.932],[-95.538,33.88],[-95.294,33.875],[-95.255,33.903],[-95.23,33.961],[-95.133,33.937],[-95.05,33.864],[-94.971,33.862],[-94.946,33.813],[-94.871,33.746],[-94.774,33.755],[-94.709,33.687],[-94.648,33.688],[-94.645,33.668],[-94.587,33.679],[-94.519,33.617],[-94.458,33.645],[-94.458,33.599],[-94.418,33.577],[-94.386,33.582],[-94.393,33.551],[-94.357,33.544],[-94.34,33.567],[-94.311,33.551],[-94.3,33.576],[-94.225,33.553],[-94.185,33.593],[-94.142,33.578],[-94.124,33.552],[-94.103,33.57],[-94.045,33.551],[-94.042,31.992],[-94.013,31.982],[-93.973,31.92],[-93.909,31.893],[-93.876,31.822],[-93.823,31.775],[-93.83,31.746],[-93.801,31.698],[-93.826,31.661],[-93.815,31.623],[-93.841,31.599],[-93.787,31.527],[-93.74,31.522],[-93.729,31.492],[-93.751,31.469],[-93.701,31.438],[-93.704,31.411],[-93.675,31.398],[-93.665,31.356],[-93.686,31.31],[-93.643,31.27],[-93.622,31.271],[-93.6,31.174],[-93.532,31.185],[-93.553,31.097],[-93.525,31.07],[-93.518,31.024],[-93.564,31.006],[-93.568,30.978],[-93.525,30.93],[-93.557,30.911],[-93.568,30.879],[-93.553,30.825],[-93.618,30.742],[-93.629,30.68],[-93.672,30.658],[-93.679,30.6],[-93.729,30.574],[-93.74,30.539],[-93.715,30.519],[-93.697,30.441],[-93.744,30.397],[-93.765,30.333],[-93.708,30.289],[-93.704,30.243],[-93.722,30.21],[-93.69,30.142],[-93.733,30.082],[-93.701,30.065],[-93.79,29.988],[-93.815,29.921],[-93.93,29.797],[-93.837,29.679],[-94.002,29.681],[-94.135,29.647],[-94.594,29.468],[-94.695,29.416],[-94.731,29.369],[-94.785,29.375],[-94.673,29.477],[-94.594,29.492],[-94.566,29.532],[-94.533,29.518],[-94.494,29.525],[-94.548,29.572],[-94.742,29.526],[-94.77,29.548],[-94.709,29.625],[-94.695,29.694],[-94.695,29.758],[-94.738,29.762],[-94.756,29.782],[-94.817,29.757],[-94.853,29.722],[-94.867,29.679],[-94.921,29.658],[-94.943,29.698],[-95.007,29.659],[-95.014,29.629],[-94.982,29.601],[-95.018,29.558],[-94.982,29.511],[-94.91,29.497],[-94.932,29.45],[-94.892,29.433],[-94.892,29.308],[-94.921,29.282],[-94.953,29.29],[-95.1,29.174],[-95.111,29.196],[-95.158,29.189],[-95.165,29.113],[-95.144,29.091],[-94.878,29.286],[-94.824,29.306],[-94.824,29.345],[-94.731,29.332],[-95.111,29.089],[-95.384,28.866],[-95.438,28.859],[-95.811,28.665],[-96.22,28.492],[-96.342,28.418],[-96.443,28.318],[-96.719,28.164],[-96.888,28.031],[-97.003,27.908],[-97.211,27.596],[-97.297,27.427],[-97.372,27.153],[-97.376,26.972],[-97.347,26.796],[-97.197,26.306],[-97.157,26.083],[-97.182,26.123],[-97.2,26.249],[-97.283,26.542],[-97.369,26.556],[-97.304,26.579],[-97.39,26.801],[-97.401,27.115],[-97.362,27.352],[-97.304,27.507],[-97.121,27.799],[-97.128,27.839],[-97.082,27.913],[-97.017,27.946],[-96.92,28.094],[-96.82,28.144],[-96.791,28.189],[-96.734,28.191],[-96.608,28.281],[-96.525,28.323],[-96.439,28.343],[-96.454,28.38],[-96.421,28.405],[-96.454,28.418],[-96.622,28.319],[-96.683,28.315],[-96.705,28.349],[-96.705,28.4],[-96.769,28.411],[-96.791,28.384],[-96.791,28.312],[-96.809,28.29],[-96.787,28.255],[-96.802,28.224],[-96.935,28.124],[-97.028,28.149],[-97.039,28.186],[-97.154,28.133],[-97.215,28.076],[-97.139,28.057],[-97.053,28.106],[-97.024,28.042],[-97.186,27.831],[-97.229,27.829],[-97.25,27.876],[-97.326,27.868],[-97.34,27.883],[-97.455,27.874],[-97.494,27.884],[-97.516,27.851],[-97.473,27.824],[-97.38,27.838],[-97.394,27.783],[-97.369,27.742],[-97.254,27.697],[-97.322,27.571],[-97.412,27.321],[-97.484,27.298],[-97.509,27.275],[-97.548,27.291],[-97.498,27.309],[-97.487,27.359],[-97.516,27.362],[-97.642,27.271],[-97.627,27.243],[-97.541,27.23],[-97.423,27.264],[-97.466,26.809],[-97.48,26.807],[-97.444,26.609],[-97.416,26.553],[-97.412,26.481],[-97.38,26.48],[-97.279,26.271],[-97.311,26.23],[-97.297,26.201],[-97.301,26.148],[-97.272,26.086],[-97.2,26.077],[-97.197,26.047],[-97.154,26.062],[-97.146,25.953],[-97.229,25.959],[-97.276,25.952],[-97.276,25.936],[-97.351,25.925],[-97.372,25.84],[-97.444,25.85],[-97.469,25.884],[-97.523,25.887],[-97.545,25.934],[-97.584,25.938],[-97.649,26.022],[-97.76,26.032],[-97.8,26.06],[-97.861,26.053],[-97.886,26.066],[-97.968,26.052],[-97.983,26.067],[-98.029,26.066],[-98.04,26.041],[-98.076,26.068],[-98.148,26.056],[-98.176,26.075],[-98.198,26.056],[-98.248,26.073],[-98.277,26.099],[-98.266,26.12],[-98.324,26.121],[-98.334,26.159],[-98.388,26.158],[-98.464,26.223],[-98.496,26.213],[-98.586,26.255],[-98.654,26.236],[-98.754,26.325],[-98.79,26.332],[-98.797,26.36],[-98.826,26.37],[-98.891,26.358],[-98.966,26.398],[-99.009,26.395],[-99.038,26.413],[-99.081,26.396],[-99.113,26.434],[-99.092,26.477],[-99.128,26.525],[-99.167,26.536],[-99.21,26.724],[-99.239,26.746],[-99.268,26.843],[-99.329,26.88],[-99.321,26.907],[-99.368,26.929],[-99.393,26.961],[-99.375,26.978],[-99.415,27.017],[-99.447,27.023],[-99.451,27.068],[-99.429,27.095],[-99.44,27.151],[-99.426,27.176],[-99.44,27.25],[-99.497,27.272],[-99.494,27.303],[-99.537,27.313],[-99.504,27.339],[-99.487,27.413],[-99.497,27.439],[-99.483,27.491],[-99.53,27.499],[-99.512,27.565],[-99.555,27.614],[-99.58,27.602],[-99.605,27.642],[-99.637,27.626],[-99.67,27.66],[-99.705,27.655],[-99.77,27.732],[-99.802,27.742],[-99.813,27.774],[-99.842,27.766],[-99.878,27.799],[-99.878,27.842],[-99.903,27.864],[-99.892,27.9],[-99.939,27.941],[-99.932,27.981],[-99.993,27.995],[-100.018,28.065],[-100.054,28.084],[-100.082,28.144],[-100.208,28.19],[-100.222,28.235],[-100.247,28.234],[-100.294,28.284],[-100.287,28.317],[-100.348,28.403],[-100.337,28.443],[-100.37,28.477],[-100.337,28.502],[-100.38,28.511],[-100.413,28.552],[-100.398,28.585],[-100.448,28.609],[-100.445,28.638],[-100.499,28.662],[-100.513,28.705],[-100.506,28.741],[-100.535,28.763],[-100.549,28.826],[-100.571,28.827],[-100.603,28.902],[-100.632,28.903],[-100.653,28.943],[-100.649,29.009],[-100.675,29.1],[-100.775,29.174],[-100.764,29.186],[-100.797,29.247],[-100.879,29.282],[-100.886,29.308],[-100.947,29.347],[-101.012,29.369],[-101.059,29.459],[-101.152,29.477],[-101.174,29.515],[-101.256,29.521],[-101.252,29.625],[-101.27,29.63],[-101.292,29.572],[-101.313,29.595],[-101.306,29.641],[-101.367,29.664],[-101.414,29.757],[-101.443,29.753],[-101.475,29.781],[-101.522,29.759],[-101.547,29.797],[-101.576,29.774],[-101.708,29.763],[-101.777,29.79],[-101.798,29.783],[-101.852,29.802],[-101.931,29.79],[-101.974,29.81],[-102.035,29.804],[-102.049,29.785],[-102.143,29.803],[-102.182,29.846],[-102.229,29.844],[-102.301,29.878],[-102.351,29.863],[-102.387,29.767],[-102.509,29.784],[-102.541,29.752],[-102.566,29.761],[-102.645,29.734],[-102.67,29.742],[-102.699,29.696],[-102.692,29.676],[-102.738,29.642],[-102.738,29.599],[-102.764,29.599],[-102.771,29.548],[-102.81,29.522],[-102.807,29.494],[-102.832,29.444],[-102.825,29.4],[-102.843,29.358],[-102.878,29.354],[-102.907,29.26],[-102.871,29.241],[-102.889,29.209],[-102.954,29.176],[-102.99,29.183],[-103.015,29.125],[-103.101,29.058],[-103.115,28.985],[-103.28,28.982],[-103.331,29.022],[-103.428,29.042],[-103.525,29.138],[-103.611,29.166],[-103.647,29.159],[-103.726,29.192],[-103.79,29.258],[-104.038,29.32],[-104.106,29.373],[-104.145,29.383],[-104.214,29.453],[-104.214,29.473],[-104.264,29.514],[-104.339,29.52],[-104.508,29.639],[-104.54,29.676],[-104.565,29.771],[-104.68,29.924],[-104.68,29.975],[-104.705,30.024],[-104.684,30.086],[-104.687,30.18],[-104.713,30.238],[-104.752,30.264],[-104.763,30.302],[-104.809,30.335],[-104.813,30.361],[-104.86,30.39],[-104.853,30.418],[-104.899,30.57],[-104.924,30.605],[-104.967,30.608],[-105.007,30.686],[-105.061,30.686],[-105.111,30.743],[-105.154,30.752],[-105.219,30.802],[-105.262,30.798],[-105.287,30.822],[-105.398,30.856],[-105.398,30.889],[-105.556,30.991],[-105.603,31.082],[-105.743,31.165],[-105.775,31.167],[-105.782,31.198],[-105.868,31.289],[-105.94,31.319],[-105.954,31.365],[-106.005,31.393],[-106.08,31.399],[-106.206,31.466],[-106.382,31.732],[-106.45,31.765],[-106.489,31.748],[-106.547,31.807],[-106.604,31.825],[-106.601,31.844],[-106.636,31.866],[-106.647,31.899],[-106.622,31.914],[-106.618,32.001],[-103.065,32.001],[-103.065,33.042],[-103.044,33.946],[-103.044,36.501]]];
function txEdgeKm(p){ const R = TX_OUTLINE[0], k = Math.cos(p.lat*Math.PI/180); let m = Infinity;
  for(let i=0;i<R.length;i++){ const a = R[i], b = R[(i+1)%R.length]; m = Math.min(m, segDist(p.lng*k, p.lat, [a[0]*k,a[1]], [b[0]*k,b[1]])); } return m*111.2; }
const inTexasOutline = p => TX_OUTLINE.some(r=>inRings(p.lng, p.lat, [r]));
const inTexas = p => inTexasOutline(p) || txEdgeKm(p) < 3;
/* ===== Geometry (local feet around a center) ===== */
function proj(c){ const k = Math.cos(c.lat*Math.PI/180);
  return { f:([lng,lat]) => [(lng-c.lng)*Math.PI/180*R*k*FT, (lat-c.lat)*Math.PI/180*R*FT],
           i:([x,y]) => [c.lng + x/FT/R/k*180/Math.PI, c.lat + y/FT/R*180/Math.PI] }; }
// pixel size whose aspect matches the bbox in degrees; ArcGIS export widens a mismatched bbox to keep pixels square, which shifts an image stretched into our frame
function degSize(a, b, long){ const w = Math.abs(b[0]-a[0]), h = Math.abs(b[1]-a[1]); return w >= h ? [long, Math.max(1, Math.round(long*h/w))] : [Math.max(1, Math.round(long*w/h)), long]; }
function ringArea(r){ let a=0; for(let i=0;i<r.length;i++){ const [x1,y1]=r[i],[x2,y2]=r[(i+1)%r.length]; a+=x1*y2-x2*y1; } return a/2; }
function polyArea(rings){ return Math.abs(rings.reduce((s,r)=>s+ringArea(r),0)); }
function inRings(x,y,rings){ let inside=false;
  for(const r of rings) for(let i=0,j=r.length-1;i<r.length;j=i++){ const [xi,yi]=r[i],[xj,yj]=r[j];
    if((yi>y)!==(yj>y) && x<(xj-xi)*(y-yi)/(yj-yi)+xi) inside=!inside; }
  return inside; }
function bbox(rings){ let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity; for(const r of rings) for(const [x,y] of r){ if(x<x0)x0=x; if(y<y0)y0=y; if(x>x1)x1=x; if(y>y1)y1=y; } return [x0,y0,x1,y1]; }
function centroid(rings){ let A=0,cx=0,cy=0; for(const r of rings) for(let i=0;i<r.length;i++){ const [x1,y1]=r[i],[x2,y2]=r[(i+1)%r.length], f=x1*y2-x2*y1; A+=f; cx+=(x1+x2)*f; cy+=(y1+y2)*f; }
  if(Math.abs(A)<1e-9){ const b=bbox(rings); return [(b[0]+b[2])/2,(b[1]+b[3])/2]; } return [cx/(3*A), cy/(3*A)]; }
function interiorPoint(rings){ const c = centroid(rings); if(inRings(c[0],c[1],rings)) return c; const [x0,y0,x1,y1] = bbox(rings); let best = null, bd = Infinity;
  for(let i=1;i<24;i++) for(let j=1;j<24;j++){ const x = x0+(x1-x0)*i/24, y = y0+(y1-y0)*j/24; if(!inRings(x,y,rings)) continue; const d = Math.hypot(x-c[0], y-c[1]); if(d<bd){ bd=d; best=[x,y]; } }
  return best || c; }
function segDist(px,py,a,b){ const dx=b[0]-a[0], dy=b[1]-a[1], l=dx*dx+dy*dy||1; let t=((px-a[0])*dx+(py-a[1])*dy)/l; t=Math.max(0,Math.min(1,t)); return Math.hypot(px-a[0]-t*dx, py-a[1]-t*dy); }
function segsCross(a,b,c,d){ const o=(p,q,r)=>Math.sign((q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0])); return o(a,b,c)!==o(a,b,d) && o(c,d,a)!==o(c,d,b); }
function lineToPolyDist(path, rings){ // 0 when the line enters the polygon
  let best = Infinity;
  for(const p of path) if(inRings(p[0],p[1],rings)) return 0;
  for(let i=1;i<path.length;i++) for(const r of rings) for(let j=0;j<r.length;j++){
    const a=path[i-1], b=path[i], c=r[j], d=r[(j+1)%r.length];
    if(segsCross(a,b,c,d)) return 0;
    best=Math.min(best, segDist(a[0],a[1],c,d), segDist(b[0],b[1],c,d), segDist(c[0],c[1],a,b));
  }
  return best;
}
function simplifyRing(r, tol){ // Douglas-Peucker on an open ring
  if(r.length < 5) return r.slice();
  const keep = new Uint8Array(r.length); keep[0]=keep[r.length-1]=1;
  const st=[[0,r.length-1]];
  while(st.length){ const [a,b]=st.pop(); let md=0, mi=-1;
    for(let i=a+1;i<b;i++){ const d=segDist(r[i][0],r[i][1],r[a],r[b]); if(d>md){md=d;mi=i;} }
    if(md>tol && mi>0){ keep[mi]=1; st.push([a,mi],[mi,b]); } }
  return r.filter((_,i)=>keep[i]);
}
function sampleShare(rings, test, n=110){ // share of the polygon area where test(x,y) is true, by grid sampling
  const [x0,y0,x1,y1]=bbox(rings), dx=(x1-x0)/n, dy=(y1-y0)/n; let tot=0, hit=0;
  for(let i=0;i<n;i++) for(let j=0;j<n;j++){ const x=x0+(i+.5)*dx, y=y0+(j+.5)*dy; if(!inRings(x,y,rings)) continue; tot++; if(test(x,y)) hit++; }
  return tot ? hit/tot : 0;
}
// a tract can be one parcel or several (an assemblage); overlapping parcels are counted once
const partsOf = s => s.parts && s.parts.length ? s.parts : [s.rings];
function inTract(s, x, y){ return partsOf(s).some(rs=>inRings(x,y,rs)); }
/* Public polygons can be county-sized (one FEMA zone X shape ran to 218,000 vertices). Every polygon is clipped to the
   sheet frame and thinned before any math or drawing, so the work per layer stays small whatever a service returns. */
function clipRing(r, [x0,y0,x1,y1]){
  const edges = [[p=>p[0]>=x0, (a,b)=>[x0, a[1]+(b[1]-a[1])*(x0-a[0])/(b[0]-a[0])]], [p=>p[0]<=x1, (a,b)=>[x1, a[1]+(b[1]-a[1])*(x1-a[0])/(b[0]-a[0])]],
    [p=>p[1]>=y0, (a,b)=>[a[0]+(b[0]-a[0])*(y0-a[1])/(b[1]-a[1]), y0]], [p=>p[1]<=y1, (a,b)=>[a[0]+(b[0]-a[0])*(y1-a[1])/(b[1]-a[1]), y1]]];
  let out = r[0] && r[r.length-1] && r[0][0]===r[r.length-1][0] && r[0][1]===r[r.length-1][1] ? r.slice(0,-1) : r.slice();
  for(const [inside, cut] of edges){ if(!out.length) break; const src = out; out = [];
    for(let i=0;i<src.length;i++){ const a = src[i], b = src[(i+1)%src.length], ia = inside(a), ib = inside(b);
      if(ia){ out.push(a); if(!ib) out.push(cut(a,b)); } else if(ib) out.push(cut(a,b)); } }
  if(out.length < 3) return null; out.push(out[0]); return out; }
const MAX_RING = 4000;
/* thin by distance, not by index: a vertex is dropped only when it lies within tol of the last kept one, so the outline
   moves by at most tol anywhere. tol starts tiny and doubles until the ring fits the budget. */
function thinRing(r, span){ if(r.length <= MAX_RING) return r;
  for(let tol = Math.max(0.25, span/8000); ; tol *= 2){ const o = [r[0]]; let [lx,ly] = r[0];
    for(let i=1;i<r.length-1;i++){ const [x,y] = r[i]; if(Math.abs(x-lx) > tol || Math.abs(y-ly) > tol){ o.push(r[i]); lx = x; ly = y; } }
    o.push(r[r.length-1]); if(o.length <= MAX_RING || tol > span) return o; } }
function fitRings(rings, frame){ const [x0,y0,x1,y1] = frame, px = (x1-x0)*0.25, py = (y1-y0)*0.25, box = [x0-px, y0-py, x1+px, y1+py];
  return rings.map(r=>{ const [a,b,c,d] = bbox([r]); if(c < box[0] || a > box[2] || d < box[1] || b > box[3]) return null;
    const inside = a >= box[0] && c <= box[2] && b >= box[1] && d <= box[3]; return thinRing(inside ? r : clipRing(r, box) || [], Math.max(box[2]-box[0], box[3]-box[1])); }).filter(r=>r && r.length >= 4); }
function tractShare(s, test, n=110){ const [x0,y0,x1,y1]=bbox(s.rings), dx=(x1-x0)/n, dy=(y1-y0)/n; let tot=0, hit=0;
  for(let i=0;i<n;i++) for(let j=0;j<n;j++){ const x=x0+(i+.5)*dx, y=y0+(j+.5)*dy; if(!inTract(s,x,y)) continue; tot++; if(test(x,y)) hit++; }
  return tot ? hit/tot : 0; }
function tractArea(s){ const parts = partsOf(s); if(parts.length < 2) return polyArea(s.rings);
  const [x0,y0,x1,y1] = bbox(s.rings), n = 320, dx = (x1-x0)/n, dy = (y1-y0)/n; let hit = 0;
  for(let i=0;i<n;i++) for(let j=0;j<n;j++) if(inTract(s, x0+(i+.5)*dx, y0+(j+.5)*dy)) hit++;
  return hit*dx*dy; }
function bboxHit(a, b){ return a[0]<=b[2] && b[0]<=a[2] && a[1]<=b[3] && b[1]<=a[3]; }
function ringsIntersect(A, B){ // true when two polygons overlap or touch: a vertex inside the other, or edges crossing
  if(!bboxHit(bbox(A), bbox(B))) return false;
  for(const r of A) for(const [x,y] of r) if(inRings(x,y,B)) return true;
  for(const r of B) for(const [x,y] of r) if(inRings(x,y,A)) return true;
  for(const ra of A) for(let i=0;i<ra.length;i++){ const a=ra[i], b=ra[(i+1)%ra.length];
    for(const rb of B) for(let j=0;j<rb.length;j++) if(segsCross(a,b,rb[j],rb[(j+1)%rb.length])) return true; }
  return false; }
const touchesTract = (s, rings) => partsOf(s).some(pr=>ringsIntersect(pr, rings));
const lineToTract = (s, path) => Math.min(...partsOf(s).map(pr=>lineToPolyDist(path, pr)));
const COMPASS = ["north","northeast","east","southeast","south","southwest","west","northwest"];
const compass = (dx,dy) => COMPASS[Math.round(((Math.atan2(dx,dy)*180/Math.PI)+360)%360/45)%8];

/* ===== Small TIFF reader for the 3DEP float elevation export ===== */
function parseTiff(buf){
  const dv = new DataView(buf), le = dv.getUint16(0) === 0x4949, off = dv.getUint32(4, le), n = dv.getUint16(off, le), T = {};
  const size = {1:1,2:1,3:2,4:4,11:4,12:8,16:8};
  for(let i=0;i<n;i++){
    const e = off+2+i*12, tag = dv.getUint16(e,le), type = dv.getUint16(e+2,le), cnt = dv.getUint32(e+4,le), sz = (size[type]||4)*cnt;
    const base = sz <= 4 ? e+8 : dv.getUint32(e+8,le), vals = [];
    for(let k=0;k<Math.min(cnt,4096);k++){ const p = base + k*(size[type]||4);
      vals.push(type===3?dv.getUint16(p,le):type===4||type===16?dv.getUint32(p,le):type===11?dv.getFloat32(p,le):type===12?dv.getFloat64(p,le):dv.getUint8(p)); }
    T[tag] = vals;
  }
  const W = T[256][0], H = T[257][0];
  if((T[259]||[1])[0] !== 1) throw new Error("compressed elevation tile");
  if((T[258]||[32])[0] !== 32) throw new Error("unexpected elevation format");
  const out = new Float32Array(W*H);
  if(T[322]){ const tw=T[322][0], th=T[323][0], offs=T[324], across=Math.ceil(W/tw);
    offs.forEach((o,k)=>{ const tx=(k%across)*tw, ty=Math.floor(k/across)*th;
      for(let y=0;y<th;y++){ const Y=ty+y; if(Y>=H) break; for(let x=0;x<tw;x++){ const X=tx+x; if(X<W) out[Y*W+X]=dv.getFloat32(o+(y*tw+x)*4,le); } } }); }
  else { const offs=T[273], rps=(T[278]||[H])[0];
    offs.forEach((o,k)=>{ for(let y=0;y<rps;y++){ const Y=k*rps+y; if(Y>=H) break; for(let x=0;x<W;x++) out[Y*W+x]=dv.getFloat32(o+(y*W+x)*4,le); } }); }
  return {W, H, data:out};
}
const ownerName = v => { const t = String(v||"").replace(/\s+/g," ").trim(); return !t || /^(UNKNOWN|NONE|N\/A|CONFIDENTIAL|NULL)$/i.test(t) ? null : t.toUpperCase(); };
function fmtAddr(t){ const m = String(t).replace(/(\d{5})\d{4}\s*$/,"$1").replace(/[\s,]+0{5,}\s*$/,"").replace(/\s+(TX|TEXAS)\s*$/i,", TX").replace(/\s+(TX|TEXAS)\s+(\d{5})\s*$/i,", TX $2").split(/\s*,\s*/).filter(Boolean); if(!m.length) return null;
  return m.map(x=>/^(TX|TEXAS)(\s+\d{5})?$/i.test(x) ? x.toUpperCase().replace("TEXAS","TX") : titleCase(x)).join(", "); }
const titleCase = t => String(t||"").toLowerCase().replace(/\b\w/g,c=>c.toUpperCase()).replace(/\b(Cad|Txdot|Fema|Llc|Lp)\b/g, w=>w.toUpperCase());

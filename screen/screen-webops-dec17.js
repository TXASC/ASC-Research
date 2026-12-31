/* ASC Site Screen: a preliminary public-record screen for Texas land.
   Static page. Every lookup goes straight from the visitor's browser to a public service.
   Rules this file keeps: no suitability verdicts, no capacity claims, no client names,
   no equipment names, every derived number labeled approximate. */
"use strict";

/* ===== Settings ===== */
// On txasc.com the page is a Webflow page that loads this file from a pinned release; images and clips come from the same release.
const BASE = (()=>{ const c = document.currentScript; return c && c.src ? c.src.replace(/[^/]*$/, "") : ""; })();
const ON_SITE = /(^|\.)txasc\.com$|\.webflow\.io$/.test(location.hostname);
const CONFIG = {
  site: ON_SITE ? location.origin : "https://www.txasc.com",
  // The staging contact form reads ?type=alta|boundary|topo|construction|unsure and ?loc=
  quoteUrl: ON_SITE ? "/contact" : "https://www.txasc.com/contact",
  geocoder: "https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer",
  // Search by appraisal ID: off until there is a source that answers it. The statewide MapServer refuses Find and Query
  // (Web Ops round 4, Dec 13 2026); identify still works, so address and pin lookups are unaffected.
  idSearch: false,
  parcels: "https://feature.geographic.texas.gov/arcgis/rest/services/Parcels/stratmap_land_parcels_48_most_recent/MapServer",
  cities: "https://feature.geographic.texas.gov/arcgis/rest/services/City_Boundaries/Texas_City_Boundaries/MapServer",
  hydro: "https://feature.geographic.texas.gov/arcgis/rest/services/Hydrography/Tx_Rivers_Streams_Waterbodies/MapServer",
  fema: "https://hazards.fema.gov/arcgis/rest/services/public/NFHL/MapServer/28",
  nwi: "https://fwspublicservices.wim.usgs.gov/wetlandsmapservice/rest/services/Wetlands/MapServer/0",
  // the same inventory as Esri republishes it (April 2026 edition). The Wildlife Service's own server drops most requests.
  nwiCopy: "https://services5.arcgis.com/7weheFjxuNkGGiZi/arcgis/rest/services/USA_Wetlands/FeatureServer/0",
  sda: "https://SDMDataAccess.sc.egov.usda.gov/Tabular/post.rest",
  dem: "https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer",
  lines: "https://services1.arcgis.com/Hp6G80Pky0om7QvQ/arcgis/rest/services/Electric_Power_Transmission_Lines/FeatureServer/0",
  imagery: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/export",
  vicinity: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/export",
  ercotPlanning: "https://www.ercot.com/gridinfo/planning",
  puctLargeLoad: "https://ftp.puc.texas.gov/public/puct-info/agency/rulesnlaws/subrules/electric/25.194/25.194.pdf",
  // public road centerlines: TxDOT's statewide roadway inventory (on-system highways plus county roads and city streets),
  // with OpenStreetMap as a one-shot fallback when TxDOT doesn't answer
  roadsTx: "https://services.arcgis.com/KTcxiTD9dsQw4r7Z/arcgis/rest/services/TxDOT_Roadways/FeatureServer/0",
  roads: ["https://overpass-api.de/api/interpreter"],
  // TxDOT roadway inventory with right-of-way width (ROW_MIN, feet), mostly state-maintained roads
  roadInv: "https://services.arcgis.com/KTcxiTD9dsQw4r7Z/arcgis/rest/services/TxDOT_Roadway_Inventory/FeatureServer/0",
  powerRadiusMi: 2,
  // County appraisal-district layers that carry the recorded deed reference the statewide feed leaves out.
  // Each is read best effort, one point per parcel; a county not listed falls back to the legal description.
  deeds: {
    TARRANT: "https://mapit.tarrantcounty.com/arcgis/rest/services/Dynamic/TADParcels/FeatureServer/0",
    COLLIN: "https://services2.arcgis.com/uXyoacYrZTPTKD3R/arcgis/rest/services/CCAD_Parcel_Feature_Set/FeatureServer/4",
    DENTON: "https://geo.dentoncad.com/arcgis/rest/services/LandRecords/Parcels_Appraisal/FeatureServer/1",
    HIDALGO: "https://gis.rgv911.org/server/rest/services/RGV911_Web_Apps_MIL1/MapServer/7",
    // Dallas: the City of Dallas copy of the Dallas CAD roll, one point per tax account, current appraisal year.
    // Legal1-3 carry the legal description and Legal4 the deed ("INT201700146408 DD05192017 CO-DC").
    // (The older DallasTaxParcels layer stopped at appraisal year 2019 and is no longer read.)
    DALLAS: {url:"https://egis.dallascityhall.com/arcgis/rest/services/Crm_public/CrmLayers/MapServer/0", points:true,
      fields:"AccountID,AppraisalYr,Legal1,Legal2,Legal3,Legal4,Owner1", label:"Dallas CAD tax account roll (City of Dallas map service)"}
  },
  // City of Dallas plat parcels: recorded and pending plats with the county document number. Reference only:
  // the city calls the layer incomplete, so a miss says nothing.
  dallasPlats: "https://services2.arcgis.com/rwnOSbfKSwyTBcwN/ArcGIS/rest/services/Plats/FeatureServer/4",
  // Parcel outlines for counties the statewide feed can miss: Hidalgo CAD parcels as published for the RGV 911 district
  // US Census TIGERweb state boundaries, read only when the sheet frame reaches the Texas line
  states: "https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/State_County/MapServer/0",
  parcelFallback: [{county:"HIDALGO", box:[-98.6, 26.0, -97.85, 26.8], url:"https://gis.rgv911.org/server/rest/services/RGV911_Web_Apps_MIL1/MapServer/7"}]
};

/* ===== Choices ===== */
const ICON = {
  ind:'<path d="M3 21V10l5 3V10l5 3V10l5 3V5h3v16z"/>',
  dc:'<rect x="4" y="3" width="16" height="6"/><rect x="4" y="11" width="16" height="6"/><path d="M7 6h2M7 14h2M4 21h16"/>',
  mf:'<rect x="3" y="7" width="8" height="14"/><rect x="13" y="3" width="8" height="18"/><path d="M6 11h2M6 15h2M16 7h2M16 11h2M16 15h2"/>',
  retail:'<path d="M3 9l2-5h14l2 5"/><path d="M4 9v11h16V9"/><path d="M3 9h18"/><path d="M9 20v-6h6v6"/>',
  sf:'<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/>',
  land:'<path d="M2 18c3-4 6-6 9-6s6 3 11 2"/><path d="M2 13c3-3 5-4 8-4s6 2 12 1"/><path d="M2 8c3-2 5-3 8-3s6 1 12 0"/>'
};
const TYPES = [["ind","Industrial"],["dc","Large campus"],["mf","Multifamily"],["retail","Retail or commercial"],["sf","Residential lot"],["land","Land or master-planned"]];
const STAGES = [["early","Just looking"],["option","Buying it"],["design","Designing or building on it"],["sell","Selling it"],["finance","Financing it"]];
let TYPE = null, STAGE = "early";
// test mode: read once, so it survives the address bar rewriting the query; it never goes into share links
const DRY = !ON_SITE || /[?&]dry=1/.test(location.search); // only txasc.com sends; the staging copy never does
// ?for= : which service page sent the visitor (sets the quote type and the hero line)
const FOR_MAP = {alta:["alta","an ALTA/NSPS survey"], topo:["topo","a topographic survey"], boundary:["boundary","a boundary survey"], construction:["construction","construction staking"],
  platting:["platting","a plat or replat"], ec:["elevation","an Elevation Certificate"], elevation:["elevation","an Elevation Certificate"], capture:["topo","aerial mapping"]};
const FOR = (()=>{ const k = (new URLSearchParams(location.search).get("for")||"").toLowerCase(); return FOR_MAP[k] ? k : null; })();
// Google Analytics events, only when the site has GA4 loaded. No names, emails, phones or addresses are sent.
function track(name, p){ if(DRY) return; try { const g = window.gtag; if(typeof g === "function") g("event", name, Object.assign({tool:"site_screen", entry:FOR||"direct"}, p||{})); } catch(_){} }
function acreBand(a){ return a == null ? "none" : a < 1 ? "<1" : a < 5 ? "1-5" : a < 20 ? "5-20" : a < 100 ? "20-100" : "100+"; }

/* ===== Helpers ===== */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const qs = o => Object.entries(o).map(([k,v]) => k + "=" + encodeURIComponent(v)).join("&");
const R = 6378137, FT = 3.280839895, SQFT_AC = 43560;
const fmt = (n, d=0) => n == null || !isFinite(n) ? "–" : Number(n).toLocaleString("en-US", {maximumFractionDigits:d, minimumFractionDigits:d});
const sig2 = n => { if(!n) return 0; const p = Math.pow(10, Math.floor(Math.log10(Math.abs(n))) - 1); return Math.round(n/p)*p; };
const ac = sqft => sqft / SQFT_AC;
const acTxt = a => a >= 100 ? fmt(a,0) : a >= 10 ? fmt(a,1) : fmt(a,2);
const today = () => new Date().toLocaleDateString("en-US", {month:"short", day:"numeric", year:"numeric"});
/* the staging and test flags ride along on every rewritten URL and share link, so a reload, Back or a shared link
   stays on the staging copy and in test mode (live txasc.com never carries them) */
function keepFlags(u){ if(!u) return u; for(const k of ["preview","staff","dry"]) if(new RegExp(`[?&]${k}=1`).test(location.search) && !new RegExp(`[?&]${k}=1`).test(u)) u += (u.includes("?") ? "&" : "?") + k + "=1"; return u; }
/* the query string the page is showing: Back/Forward re-screen only when it changes, so an in-page anchor (#packet, #quote) never re-runs the site */
let SHOWN_Q = location.search;
function safeReplace(a,b,u){ try { history.replaceState(a,b,keepFlags(u)); } catch(e){} SHOWN_Q = location.search; }
/* a new site gets its own history entry, so Back returns to the site before it */
function safeNav(u){ u = keepFlags(u); try { const cur = new URLSearchParams(location.search).get("loc"), nxt = new URL(u, location.href).searchParams.get("loc");
  if(nxt && cur !== nxt) history.pushState({asc:1}, "", u); else history.replaceState(history.state, "", u); } catch(e){} SHOWN_Q = location.search; }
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
/* The lot map keeps nothing on disk. It holds the answers it already received in this page's memory for half an hour, so going
   back to the map and screening the same lots again asks the agencies nothing twice. Only complete answers are kept: one marked
   cut short is never stored, and when a layer rejects what it read, everything read or reused since it started is dropped. Closing or reloading the page clears it. */
const HELD = {all:new Map(), size:0, turn:0, most:48e6, life:18e5,
  get(k){ const e = this.all.get(k); if(!e) return null; if(Date.now()-e.at > this.life){ this.drop(k); return null; } this.all.delete(k); e.used = ++this.turn; this.all.set(k,e); return e.v; },
  put(k,v,size){ if(size > this.most/4) return; this.drop(k); this.all.set(k,{v,size,at:Date.now(),used:++this.turn}); this.size += size; for(const old of this.all.keys()){ if(this.size <= this.most) break; this.drop(old); } },
  drop(k){ const e = this.all.get(k); if(e){ this.size -= e.size; this.all.delete(k); } },
  dropSince(turn){ for(const [k,e] of this.all) if(e.used > turn) this.drop(k); } };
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
  const page = typeof window!=="undefined"&&!!window.LotMap&&cache; if(page) cache=false; // Review map stores no agency lookup responses in persistent CacheStorage.
  const key = cacheKey(url, opt);
  if(page){ const hit = HELD.get(key); if(hit) return JSON.parse(hit); }
  if(cache){ const hit = await cacheGet(key); if(hit){ try { return await hit.json(); } catch(_){} } }
  const arc = ARC_RE.test(url) && !opt.method;
  let post = arc && url.length > 1800, last;
  for(let n = 0; n < tries; n++){
    try { const {j, txt} = await fetchOnce(url, opt, ms, post); if(cache) cachePut(key, txt, "application/json"); if(page && !j?.exceededTransferLimit) HELD.put(key, txt, txt.length*2); return j; }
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
  // an appraisal account number ("00000101154000000", "R123456", "Dallas CAD 00000101154000000", "prop id 283642")
  const id = appraisalId(s); if(id) return {kind:"Appraisal ID", ...id};
  // an address in another state is answered as such, not as "couldn't place"
  if(outOfState(s)) throw Object.assign(new Error("That address is outside Texas. This screen covers Texas land only."), {outside:true});
  let g;
  try { g = await geocode(/\btx\b|texas/i.test(s) ? s : s + ", TX"); }
  catch(e){ throw new Error("The address search service didn't answer. Paste coordinates or a plus code instead, or try again in a minute."); }
  if(!g) throw new Error("We couldn't place that address. Add the city, or paste coordinates or a map link.");
  // a city, county or ZIP alone would screen one arbitrary lot: ask for the parcel instead
  if(/^(Locality|Postal|PostalExt|PostalLoc|Neighborhood|District|Subregion|Region|Zone)$/i.test(g.addrType||"") || /^\s*\d{5}(-\d{4})?\s*$/.test(s))
    throw new Error("That's a whole city or ZIP code, not one tract. Add a street address, or paste coordinates or a map link for the parcel you mean.");
  return {...g, kind:"Address"};
}
/* an appraisal account number, alone or with its county: 6 or more digits (dashes allowed), or a letter and digits like R123456.
   A street number never stands alone, a ZIP has 5 digits and coordinates are caught before this. */
function appraisalId(raw){ const t = String(raw||"").trim().replace(/\s+/g," ");
  const m = t.match(/^(?:([A-Za-z][A-Za-z .'-]{1,24}?)\s+(?:county\s+)?(?:cad|appraisal(?: district)?|county)\s*[,:#-]?\s*)?((?:prop(?:erty)?|appraisal|account|acct|cad|parcel|geo)\s*(?:id|no\.?|number|#)?\s*[:#-]?\s*)?([A-Za-z]{0,2}\d[\d-]{2,24}[A-Za-z]?)$/i);
  if(!m){ // a county name and a number, like "Hays 16270" (a 5-digit Texas ZIP after a name stays an address)
    const c = t.match(/^([A-Za-z][A-Za-z .'-]{1,24}?)\s+([A-Za-z]{0,2}\d[\d-]{3,24}[A-Za-z]?)$/), cn = c && c[1].trim().toUpperCase();
    if(!c || !countyFips(cn) || /^(7[5-9]\d{3}|885\d{2})$/.test(c[2])) return null;
    return {propId:c[2].toUpperCase(), county:cn}; }
  const raw2 = m[3], digits = raw2.replace(/\D/g,""), named = !!(m[1] || m[2]);
  if(digits.length < (named ? 4 : 6) || /^\d{5}-\d{4}$/.test(raw2)) return null;
  const county = m[1] ? m[1].replace(/\b(county|cad)\b/ig,"").trim().toUpperCase() : null;
  return {propId:raw2.toUpperCase(), county: county && countyFips(county) ? county : null}; }
/* the address names another state (", DC", ", Oklahoma") or a ZIP outside Texas (75–79xxx, 885xx) */
const US_STATES = "AL|AK|AZ|AR|CA|CO|CT|DE|DC|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|UT|VT|VA|WA|WV|WI|WY|ALABAMA|ALASKA|ARIZONA|ARKANSAS|CALIFORNIA|COLORADO|CONNECTICUT|DELAWARE|FLORIDA|GEORGIA|HAWAII|IDAHO|ILLINOIS|INDIANA|IOWA|KANSAS|KENTUCKY|LOUISIANA|MAINE|MARYLAND|MASSACHUSETTS|MICHIGAN|MINNESOTA|MISSISSIPPI|MISSOURI|MONTANA|NEBRASKA|NEVADA|NEW HAMPSHIRE|NEW JERSEY|NEW MEXICO|NEW YORK|NORTH CAROLINA|NORTH DAKOTA|OHIO|OKLAHOMA|OREGON|PENNSYLVANIA|RHODE ISLAND|SOUTH CAROLINA|SOUTH DAKOTA|TENNESSEE|UTAH|VERMONT|VIRGINIA|WASHINGTON|WEST VIRGINIA|WISCONSIN|WYOMING|DISTRICT OF COLUMBIA";
function outOfState(text){ const t = String(text||"").toUpperCase().trim(); if(/\b(TX|TEXAS)\b/.test(t)) return false;
  const z = t.match(/\b(\d{5})(?:-\d{4})?\s*$/); if(z && t.includes(",")){ const n = +z[1]; return !((n >= 75000 && n <= 79999) || (n >= 88500 && n <= 88599)); }
  return new RegExp(`,\\s*(${US_STATES})\\.?(\\s+\\d{5}(-\\d{4})?)?\\s*$`).test(t); }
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
  const [bx0,by0,bx1,by1] = bbox(rings);
  for(const p of path) if(p[0]>=bx0 && p[0]<=bx1 && p[1]>=by0 && p[1]<=by1 && inRings(p[0],p[1],rings)) return 0;
  // how far apart the boxes around two pieces are: when that is already past the best distance, the pieces can't cross or come closer
  const gap = (ax0,ay0,ax1,ay1,cx0,cy0,cx1,cy1) => Math.hypot(Math.max(0, cx0-ax1, ax0-cx1), Math.max(0, cy0-ay1, ay0-cy1)) - 1e-6;
  for(let i=1;i<path.length;i++){ const a=path[i-1], b=path[i], ax0=Math.min(a[0],b[0]), ax1=Math.max(a[0],b[0]), ay0=Math.min(a[1],b[1]), ay1=Math.max(a[1],b[1]);
    if(gap(ax0,ay0,ax1,ay1,bx0,by0,bx1,by1) >= best) continue;
    for(const r of rings) for(let j=0;j<r.length;j++){ const c=r[j], d=r[(j+1)%r.length];
      if(best < Infinity && gap(ax0,ay0,ax1,ay1,Math.min(c[0],d[0]),Math.min(c[1],d[1]),Math.max(c[0],d[0]),Math.max(c[1],d[1])) >= best) continue;
      if(segsCross(a,b,c,d)) return 0;
      best=Math.min(best, segDist(a[0],a[1],c,d), segDist(b[0],b[1],c,d), segDist(c[0],c[1],a,b));
    } }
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
function tractArea(s){ if(s.unionOutline && typeof LotGeo!=="undefined")return LotGeo.area(s.unionOutline); const parts = partsOf(s); if(parts.length < 2) return polyArea(s.rings);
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

/* ===== Live lookups (each fails closed on its own) ===== */
function fmtAddr(t){ const m = String(t).replace(/(\d{5})\d{4}\s*$/,"$1").replace(/[\s,]+0{5,}\s*$/,"").replace(/\s+(TX|TEXAS)\s*$/i,", TX").replace(/\s+(TX|TEXAS)\s+(\d{5})\s*$/i,", TX $2").split(/\s*,\s*/).filter(Boolean); if(!m.length) return null;
  return m.map(x=>/^(TX|TEXAS)(\s+\d{5})?$/i.test(x) ? x.toUpperCase().replace("TEXAS","TX") : titleCase(x)).join(", "); }
/* appraisal ids sometimes arrive as "286998.00000000"; an address with no street ("0, TX") is no address */
const normPropId = v => v == null ? null : String(v).trim().replace(/\.0+$/,"") || null;
function cleanSitus(t){ const f = fmtAddr(t); if(!f) return null; const street = f.split(",")[0].replace(/^\s*0+\s*/,"").trim();
  return /[A-Za-z]{2,}/.test(street) && !/^(TX|Texas)$/i.test(street) ? f : null; }
/* the statewide feed carries a few placeholder shapes (negative ids, county-sized blocks) that are not real accounts */
const realParcel = p => p && p.ringsLL && p.ringsLL.length && !(p.propId != null && /^-?\d+$/.test(p.propId) && +p.propId <= 0);
function normParcel(r){
  const a = {}; for(const [k,v] of Object.entries(r.attributes||{})) a[k.toUpperCase()] = (v === "Null" || v === "") ? null : v;
  const rings = (r.geometry && r.geometry.rings) || [];
  return { oid:a.OBJECTID, propId:normPropId(a.PROP_ID), county:a.COUNTY, legal:a.LEGAL_DESC, legalAcres:+a.LEGAL_AREA || null,
    owner:ownerName(a.OWNER_NAME), situs:a.SITUS_ADDR ? cleanSitus(a.SITUS_ADDR) : null, source:a.SOURCE, taxYear:a.TAX_YEAR, ringsLL:rings };
}
/* county parcel layer used when the statewide feed has nothing at the point */
const fallbackFor = p => (CONFIG.parcelFallback||[]).find(f => p.lng >= f.box[0] && p.lat >= f.box[1] && p.lng <= f.box[2] && p.lat <= f.box[3]);
function normCounty(f, fb){ const a = {}; for(const [k,v] of Object.entries(f.attributes||{})) a[k.toLowerCase()] = (v === "Null" || v === "" || v == null) ? null : v;
  const p = { oid:"c" + (a.objectid_12 ?? a.objectid ?? a.prop_id), propId:a.prop_id != null ? String(a.prop_id) : null, county:fb.county, legal:a.legal_desc, legalAcres:+a.land_acres || null,
    owner:ownerName(a.file_as_name || a.owner_name), situs:a.situs ? fmtAddr(a.situs) : null, source:titleCase(fb.county) + " CAD", via:`${titleCase(fb.county)} County Appraisal District parcels, as published by the Rio Grande Valley 911 district`, taxYear:null, ringsLL:(f.geometry && f.geometry.rings) || [] };
  const d = deedFrom(f.attributes); if(d) p.deed = d; return p; }
async function fallbackQuery(fb, geom, gtype, ms){
  const j = await getJSON(fb.url + "/query?" + qs({geometry:geom, geometryType:gtype, inSR:4326, spatialRel:"esriSpatialRelIntersects", outFields:"*", returnGeometry:true, outSR:4326,
    geometryPrecision:7, maxAllowableOffset:0.000002, resultRecordCount:400, f:"json"}), {}, ms, {tries:1});
  return (j.features||[]).map(f=>normCounty(f, fb)).filter(p=>p.ringsLL.length); }
async function fetchParcelAt(p){
  try { return await fetchParcelAtTx(p); }
  catch(e){ const fb = fallbackFor(p); if(!fb) throw e; return (await fallbackQuery(fb, p.lng+","+p.lat, "esriGeometryPoint", 10000))[0] || null; }
}
async function fetchParcelAtTx(p){
  const d = 0.003, ext = [p.lng-d, p.lat-d, p.lng+d, p.lat+d].join(",");
  const j = await getJSON(CONFIG.parcels + "/identify?" + qs({geometry:p.lng+","+p.lat, geometryType:"esriGeometryPoint", sr:4326, layers:"all:0", tolerance:0,
    mapExtent:ext, imageDisplay:"600,600,96", returnGeometry:true, maxAllowableOffset:0.000002, f:"json"}), {}, 12000, {tries:1});
  const hit = (j.results||[]).map(normParcel).find(realParcel); if(hit) return hit;
  const fb = fallbackFor(p);
  if(fb){ try { const c = (await fallbackQuery(fb, p.lng+","+p.lat, "esriGeometryPoint", 10000)).find(realParcel); if(c) return c; } catch(_){} }
  return nearestParcel(p);
}
/* parcels whose appraisal ID matches, from the statewide feed. The StratMap MapServer refuses /query (Web Ops round 3:
   "Requested operation is not supported"), so the ID goes to the MapServer's own Find operation on PROP_ID, exact match,
   first as typed and then without leading zeros or dashes. /query stays as a last try in case the service changes. */
async function fetchParcelsById(id, county){
  const v = String(id).toUpperCase(), noZ = v.replace(/^0+(?=\d)/,""), noDash = v.replace(/-/g,"");
  const tries = [...new Set([v, noZ, noDash, noDash.replace(/^0+(?=\d)/,"")])].filter(Boolean);
  const inCounty = p => !county || !p.county || String(p.county).toUpperCase() === county;
  // Find can key attributes by field alias ("Prop ID", "Owner Name"): map each back to the field name normParcel reads
  const NAMES = ["OBJECTID","PROP_ID","COUNTY","LEGAL_DESC","LEGAL_AREA","OWNER_NAME","SITUS_ADDR","SOURCE","TAX_YEAR"], squash = k => String(k).toUpperCase().replace(/[^A-Z0-9]/g,"");
  const keyed = r => { const a = {}; for(const [k,val] of Object.entries(r.attributes||{})){ const n = NAMES.find(x => squash(x) === squash(k)); a[n || k.toUpperCase()] = val; }
    if(a.PROP_ID == null && r.foundFieldName && squash(r.foundFieldName) === "PROPID") a.PROP_ID = r.value; return {...r, attributes:a}; };
  let any = false, last = null;
  // the feed also keeps some ids with a decimal tail ("286998.00000000"): a last Find with contains:true catches those,
  // and only records whose id equals a typed spelling once the tail is dropped are kept
  const want = new Set(tries.map(t => normPropId(t)));
  const finds = [...tries.map(t => [t, false]), [noZ, true]];
  for(const [t, contains] of finds){
    try { const j = await getJSON(CONFIG.parcels + "/find?" + qs({searchText:t, contains, searchFields:"PROP_ID", layers:"0", returnGeometry:true, sr:4326, maxAllowableOffset:0.000002, f:"json"}), {}, 15000);
      any = true; const hits = (j.results||[]).map(r => normParcel(keyed(r))).filter(realParcel).filter(inCounty).filter(p => !contains || want.has(String(p.propId||"").toUpperCase())); if(hits.length) return hits; }
    catch(e){ last = e; } }
  try { const vals = tries.map(x => `'${x.replace(/'/g,"")}'`).join(","), cty = county ? ` AND UPPER(COUNTY) = '${county.replace(/'/g,"")}'` : "";
    const j = await getJSON(CONFIG.parcels + "/0/query?" + qs({where:`(PROP_ID IN (${vals}) OR PROP_ID LIKE '${noZ.replace(/'/g,"")}.%')${cty}`, outFields:"*", returnGeometry:true, outSR:4326, maxAllowableOffset:0.000002, f:"json"}), {}, 15000, {tries:1});
    return (j.features||[]).map(normParcel).filter(realParcel); }
  catch(e){ if(any) return []; throw last || e; } }
/* a pin on a road, a creek or a right-of-way sits between parcels: take the closest real parcel within a short walk */
async function nearestParcel(p){ const P = proj(p);
  for(const d of [0.0005, 0.0015]){
    let list; try { list = (await fetchNeighborsRaw([p.lng-d, p.lat-d, p.lng+d, p.lat+d], null)).filter(realParcel); } catch(_){ continue; }
    if(!list.length) continue;
    let best = null, bd = Infinity; for(const q of list){ const dd = ringGap(q.ringsLL.map(r=>r.map(P.f))); if(dd < bd){ bd = dd; best = q; } }
    // stop early only when nothing outside this box could be closer: the gap must fit inside its inscribed circle
    const safe = d * 364000 * Math.min(1, Math.cos(p.lat*Math.PI/180));
    if(best && bd <= 450 && (bd <= safe || d === 0.0015)) return {...best, snapFt:Math.round(bd)}; }
  return null; }
/* distance in feet from the origin (the pin) to the nearest edge of a parcel; 0 when the pin is inside */
function ringGap(rings){ if(inRings(0,0,rings)) return 0; let m = Infinity;
  for(const r of rings) for(let i=1;i<r.length;i++){ const [ax,ay] = r[i-1], [bx,by] = r[i], dx = bx-ax, dy = by-ay, L = dx*dx+dy*dy;
    const t = L ? Math.max(0, Math.min(1, -(ax*dx+ay*dy)/L)) : 0; m = Math.min(m, Math.hypot(ax+t*dx, ay+t*dy)); }
  return m; }
/* does the appraisal roll's situs address carry the house number and street the visitor typed? */
const streetKey = t => String(t||"").toUpperCase().replace(/,.*$/,"").replace(/^\d+[A-Z]?\s+/,"").replace(/\b(N|S|E|W|NORTH|SOUTH|EAST|WEST|STREET|ST|ROAD|RD|DRIVE|DR|AVENUE|AVE|BOULEVARD|BLVD|PARKWAY|PKWY|LANE|LN|HIGHWAY|HWY|COURT|CT|CIRCLE|CIR|PLACE|PL|TRAIL|TRL|WAY)\b/g,"").replace(/[^A-Z0-9]/g,"");
function situsMatches(situs, p){ if(!situs || !p.askNum) return false; const num = (String(situs).match(/^\s*(\d+)/) || [])[1];
  return num === p.askNum && (!p.askStreet || streetKey(situs) === streetKey(p.askStreet) || streetKey(situs).includes(streetKey(p.askStreet)) || streetKey(p.askStreet).includes(streetKey(situs))); }
async function parcelByAddress(c, p){ const d = 0.0018, env = [c.lng-d, c.lat-d, c.lng+d, c.lat+d];
  const near = await fetchNeighborsRaw(env, null), hits = near.filter(x=>situsMatches(x.situs, p));
  if(!hits.length) return null; const P = proj(c);
  hits.sort((m,n)=>Math.hypot(...centroid(m.ringsLL.map(r=>r.map(P.f)))) - Math.hypot(...centroid(n.ringsLL.map(r=>r.map(P.f))))); return hits[0]; }
/* condo and stacked accounts repeat one outline many times; keep one per outline and note the other owners */
function dedupeParcels(list){ const by = new Map();
  for(const p of list){ const key = (p.ringsLL || []).map(r=>r.map(v=>v[0].toFixed(6)+","+v[1].toFixed(6)).join(";")).join("|"), hit = key ? by.get(key) : null;
    if(!hit){ by.set(key || Symbol(), {...p, owners:p.owner ? [p.owner] : []}); continue; }
    if(p.owner && !hit.owners.includes(p.owner)) hit.owners.push(p.owner);
    hit.stacked = (hit.stacked || 1) + 1; }
  return [...by.values()].map(q=>{ if(q.owners.length > 1) q.owner = `${q.owners[0]} + ${q.owners.length-1} MORE`; delete q.owners; return q; }); }
/* A record drawn in several separate places becomes one entry per piece, so a click picks only connected land.
   The roll's acreage and ID cover the whole record: acreage moves to recordAcres and the ID stays. */
function splitPieces(p){ if(!p || p.pieces || !p.ringsLL || p.ringsLL.length < 2) return [p];
  let g; try { const P = proj(centroidLL(p.ringsLL)); g = LotGeo.pieces(p.ringsLL.map(r=>r.map(P.f))); } catch(_){ return [p]; }
  return g.length < 2 ? [p] : g.map((ix,i)=>({...p, ringsLL:ix.map(k=>p.ringsLL[k]), piece:i+1, pieces:g.length, recordAcres:p.legalAcres, legalAcres:null})); }
// the service row, plus the piece number when the record is split
const pieceId = p => String(p.oid)+(p.piece?"#"+p.piece:"");
const pieceNote = p => p && p.pieces ? `One of ${p.pieces} separate pieces on this appraisal record${p.recordAcres?`, ${acTxt(p.recordAcres)} acres in all`:""}` : "";
async function fetchNeighbors(env, exceptOid){ return dedupeParcels(await fetchNeighborsRaw(env, exceptOid)); }
async function fetchNeighborsRaw(env, exceptOid){
  const fb = fallbackFor({lng:(env[0]+env[2])/2, lat:(env[1]+env[3])/2});
  // fall back only when the statewide feed has no parcels here at all; a tract whose only statewide hit is itself
  // must not be re-read from the county layer, where its id differs and it would come back as its own neighbor
  let st; try { st = await fetchNeighborsTx(env, null); } catch(e){ if(!fb) throw e; st = []; }
  if(st.length || !fb) return st.filter(p=>p.oid !== exceptOid);
  return (await fallbackQuery(fb, env.join(","), "esriGeometryEnvelope", 14000)).filter(p=>p.oid !== exceptOid);
}
async function fetchNeighborsTx(env, exceptOid){
  const j = await getJSON(CONFIG.parcels + "/identify?" + qs({geometry:env.join(","), geometryType:"esriGeometryEnvelope", sr:4326, layers:"all:0", tolerance:0,
    mapExtent:env.join(","), imageDisplay:"800,800,96", returnGeometry:true, maxAllowableOffset:0.000004, f:"json"}), {}, 14000);
  const seen = new Set(); return (j.results||[]).map(normParcel).filter(p => { if(p.oid === exceptOid || !p.ringsLL.length || seen.has(p.oid)) return false; seen.add(p.oid); return true; });
}
/* Texas county FIPS codes (Census 2020). A FIRM panel number starts with state + county FIPS (48439C… is Tarrant),
   so the panel cited is the one published for the parcel's own county, not a neighbor's overlapping panel. */
const TX_FIPS = {"ANDERSON":1,"ANDREWS":3,"ANGELINA":5,"ARANSAS":7,"ARCHER":9,"ARMSTRONG":11,"ATASCOSA":13,"AUSTIN":15,"BAILEY":17,"BANDERA":19,"BASTROP":21,"BAYLOR":23,"BEE":25,"BELL":27,"BEXAR":29,"BLANCO":31,"BORDEN":33,"BOSQUE":35,"BOWIE":37,"BRAZORIA":39,"BRAZOS":41,"BREWSTER":43,"BRISCOE":45,"BROOKS":47,"BROWN":49,"BURLESON":51,"BURNET":53,"CALDWELL":55,"CALHOUN":57,"CALLAHAN":59,"CAMERON":61,"CAMP":63,"CARSON":65,"CASS":67,"CASTRO":69,"CHAMBERS":71,"CHEROKEE":73,"CHILDRESS":75,"CLAY":77,"COCHRAN":79,"COKE":81,"COLEMAN":83,"COLLIN":85,"COLLINGSWORTH":87,"COLORADO":89,"COMAL":91,"COMANCHE":93,"CONCHO":95,"COOKE":97,"CORYELL":99,"COTTLE":101,"CRANE":103,"CROCKETT":105,"CROSBY":107,"CULBERSON":109,"DALLAM":111,"DALLAS":113,"DAWSON":115,"DEAF SMITH":117,"DELTA":119,"DENTON":121,"DEWITT":123,"DICKENS":125,"DIMMIT":127,"DONLEY":129,"DUVAL":131,"EASTLAND":133,"ECTOR":135,"EDWARDS":137,"EL PASO":141,"ELLIS":139,"ERATH":143,"FALLS":145,"FANNIN":147,"FAYETTE":149,"FISHER":151,"FLOYD":153,"FOARD":155,"FORT BEND":157,"FRANKLIN":159,"FREESTONE":161,"FRIO":163,"GAINES":165,"GALVESTON":167,"GARZA":169,"GILLESPIE":171,"GLASSCOCK":173,"GOLIAD":175,"GONZALES":177,"GRAY":179,"GRAYSON":181,"GREGG":183,"GRIMES":185,"GUADALUPE":187,"HALE":189,"HALL":191,"HAMILTON":193,"HANSFORD":195,"HARDEMAN":197,"HARDIN":199,"HARRIS":201,"HARRISON":203,"HARTLEY":205,"HASKELL":207,"HAYS":209,"HEMPHILL":211,"HENDERSON":213,"HIDALGO":215,"HILL":217,"HOCKLEY":219,"HOOD":221,"HOPKINS":223,"HOUSTON":225,"HOWARD":227,"HUDSPETH":229,"HUNT":231,"HUTCHINSON":233,"IRION":235,"JACK":237,"JACKSON":239,"JASPER":241,"JEFF DAVIS":243,"JEFFERSON":245,"JIM HOGG":247,"JIM WELLS":249,"JOHNSON":251,"JONES":253,"KARNES":255,"KAUFMAN":257,"KENDALL":259,"KENEDY":261,"KENT":263,"KERR":265,"KIMBLE":267,"KING":269,"KINNEY":271,"KLEBERG":273,"KNOX":275,"LA SALLE":283,"LAMAR":277,"LAMB":279,"LAMPASAS":281,"LAVACA":285,"LEE":287,"LEON":289,"LIBERTY":291,"LIMESTONE":293,"LIPSCOMB":295,"LIVE OAK":297,"LLANO":299,"LOVING":301,"LUBBOCK":303,"LYNN":305,"MADISON":313,"MARION":315,"MARTIN":317,"MASON":319,"MATAGORDA":321,"MAVERICK":323,"MCCULLOCH":307,"MCLENNAN":309,"MCMULLEN":311,"MEDINA":325,"MENARD":327,"MIDLAND":329,"MILAM":331,"MILLS":333,"MITCHELL":335,"MONTAGUE":337,"MONTGOMERY":339,"MOORE":341,"MORRIS":343,"MOTLEY":345,"NACOGDOCHES":347,"NAVARRO":349,"NEWTON":351,"NOLAN":353,"NUECES":355,"OCHILTREE":357,"OLDHAM":359,"ORANGE":361,"PALO PINTO":363,"PANOLA":365,"PARKER":367,"PARMER":369,"PECOS":371,"POLK":373,"POTTER":375,"PRESIDIO":377,"RAINS":379,"RANDALL":381,"REAGAN":383,"REAL":385,"RED RIVER":387,"REEVES":389,"REFUGIO":391,"ROBERTS":393,"ROBERTSON":395,"ROCKWALL":397,"RUNNELS":399,"RUSK":401,"SABINE":403,"SAN AUGUSTINE":405,"SAN JACINTO":407,"SAN PATRICIO":409,"SAN SABA":411,"SCHLEICHER":413,"SCURRY":415,"SHACKELFORD":417,"SHELBY":419,"SHERMAN":421,"SMITH":423,"SOMERVELL":425,"STARR":427,"STEPHENS":429,"STERLING":431,"STONEWALL":433,"SUTTON":435,"SWISHER":437,"TARRANT":439,"TAYLOR":441,"TERRELL":443,"TERRY":445,"THROCKMORTON":447,"TITUS":449,"TOM GREEN":451,"TRAVIS":453,"TRINITY":455,"TYLER":457,"UPSHUR":459,"UPTON":461,"UVALDE":463,"VAL VERDE":465,"VAN ZANDT":467,"VICTORIA":469,"WALKER":471,"WALLER":473,"WARD":475,"WASHINGTON":477,"WEBB":479,"WHARTON":481,"WHEELER":483,"WICHITA":485,"WILBARGER":487,"WILLACY":489,"WILLIAMSON":491,"WILSON":493,"WINKLER":495,"WISE":497,"WOOD":499,"YOAKUM":501,"YOUNG":503,"ZAPATA":505,"ZAVALA":507};
const countyFips = c => { const k = String(c||"").toUpperCase().replace(/\s+COUNTY$/,"").replace(/^DE\s+WITT$/,"DEWITT").trim(); const n = TX_FIPS[k]; return n ? "48" + String(n).padStart(3,"0") : null; };
function pickPanel(feats, county){ const list = (feats||[]).map(f=>f.attributes).filter(Boolean); if(!list.length) return null;
  const fp = countyFips(county), printed = a => !/NOT PRINTED/i.test(a.PANEL_TYP||"");
  return (fp && (list.find(a=>String(a.FIRM_PAN||"").startsWith(fp) && printed(a)) || list.find(a=>String(a.FIRM_PAN||"").startsWith(fp)))) || list.find(printed) || list[0]; }
/* FEMA dates are UTC midnight: format them in UTC or they read a day early in Texas */
const femaDate = v => v == null || v === "" ? null : new Date(v).toLocaleDateString("en-US",{year:"numeric",month:"short",day:"numeric",timeZone:"UTC"});
async function fetchFlood(envLL, ptLL, county){
  const base = CONFIG.fema + "/query?";
  const firmP = getJSON(CONFIG.fema.replace(/\/\d+$/,"/3") + "/query?" + qs({geometry:ptLL.join(","), geometryType:"esriGeometryPoint", inSR:4326, spatialRel:"esriSpatialRelIntersects", outFields:"FIRM_PAN,EFF_DATE,PANEL_TYP", returnGeometry:false, f:"json"}), {}, 10000).catch(()=>null);
  const ptP = getJSON(base + qs({geometry:ptLL.join(","), geometryType:"esriGeometryPoint", inSR:4326, spatialRel:"esriSpatialRelIntersects", outFields:"FLD_ZONE,ZONE_SUBTY,SFHA_TF,STATIC_BFE,V_DATUM,DFIRM_ID", returnGeometry:false, f:"json"}));
  const [pt, g] = await Promise.all([ptP, getJSON(base + qs({geometry:envLL.join(","), geometryType:"esriGeometryEnvelope", inSR:4326, spatialRel:"esriSpatialRelIntersects", outFields:"FLD_ZONE,ZONE_SUBTY,SFHA_TF",
    returnGeometry:true, outSR:4326, geometryPrecision:6, maxAllowableOffset:0.000005, f:"json"}), {}, 15000)]);
  if(window.LotMap && g.exceededTransferLimit)throw new Error("FEMA map response was incomplete");
  const feats = (g.features||[]).filter(f=>f.geometry && f.geometry.rings);
  const a = pt.features && pt.features[0] && pt.features[0].attributes;
  // FIRM panel and its effective date (layer 3), best effort: the zone read does not depend on it
  let firm = null; try { const fp = await firmP;
    const fa = pickPanel(fp && fp.features, county); if(fa) firm = {no:fa.FIRM_PAN||null, effMs:fa.EFF_DATE||null, eff:femaDate(fa.EFF_DATE)}; } catch(_){}
  // a static base flood elevation is published for some AE zones; -9999 means none
  const bfe = a && a.STATIC_BFE != null && +a.STATIC_BFE > -9000 ? {ft:+a.STATIC_BFE, datum:a.V_DATUM && !/^\s*$/.test(a.V_DATUM) ? String(a.V_DATUM) : null} : null;
  return { pointZone: a ? zoneName(a) : null, panel: a && a.DFIRM_ID, firm, bfe,
    polys: feats.map(f => ({zone:zoneName(f.attributes), sfha:f.attributes.SFHA_TF==="T", floodway:/FLOODWAY/i.test(f.attributes.ZONE_SUBTY||""), ringsLL:f.geometry.rings})) };
}
const floodUncertain = f => f.cover == null || f.cover < .995 ||
  [f.pointZone, ...(f.zonesOnTract || [])].some(z=>/^D(?:\b|\s*[-(])/i.test(z||""));
const floodOut = f => f.sfhaStrip ? "A narrow strip of mapped 1% floodplain touches the screened area" :
  floodUncertain(f) ? "FEMA coverage is incomplete or undetermined" : "No mapped 1% floodplain intersects the screened area";
function floodFinding(f){ return f.sfhaStrip ? floodOut(f) : f.shareSFHA > .005 ?
  `About ${fmt(f.shareSFHA*100,0)}% in the mapped 1% annual-chance floodplain` : floodOut(f); }
function floodFlags(f, s){ if(!f || f.status!=="ok" || (s && s.sample)) return []; const out = [];
  if(f.cover != null && f.cover < .995) out.push(`About ${fmt((1-f.cover)*100,0)}% of the screened area had no returned FEMA zone coverage. It is not cleared.`);
  if([f.pointZone,...(f.zonesOnTract||[])].some(z=>/^D\b/i.test(z||""))) out.push("Zone D means flood hazard is undetermined.");
  if((f.zonesOnTract||[]).some(z=>/^V/.test(z))) out.push("FEMA V zone (coastal wave hazard) mapped on the tract.");
  return out; }
function zoneName(a){ if(!a) return null; if(/FLOODWAY/i.test(a.ZONE_SUBTY||"")) return "AE floodway"; if(/0\.2/.test(a.ZONE_SUBTY||"")) return "X (0.2% annual chance)"; if(a.FLD_ZONE==="X") return "X (minimal)"; return a.FLD_ZONE; }
async function fetchWetlands(envLL){
  const read = async (base, ms, how) => { const j = await getJSON(base + "/query?" + qs({geometry:envLL.join(","), geometryType:"esriGeometryEnvelope", inSR:4326, spatialRel:"esriSpatialRelIntersects", outFields:"ATTRIBUTE,WETLAND_TYPE",
    returnGeometry:true, outSR:4326, geometryPrecision:6, maxAllowableOffset:0.00001, resultRecordCount:300, f:"json"}), {}, ms, how);
  if(window.LotMap && (j.exceededTransferLimit || (j.features||[]).length>=300))throw new Error("Wetlands inventory response was incomplete");
  return (j.features||[]).filter(f=>f.geometry&&f.geometry.rings).map(f=>({code:f.attributes.ATTRIBUTE, type:f.attributes.WETLAND_TYPE, ringsLL:f.geometry.rings})); };
  if(!window.LotMap) return read(CONFIG.nwi, 10000);
  // The Wildlife Service is asked first. If it fails, or is still working after a moment, the copy is asked beside it.
  let have = false; const own = read(CONFIG.nwi, 12000, {tries:1}).then(w=>{ have = true; return w; });
  const copy = Promise.race([own.catch(()=>{}), sleep(1200)]).then(()=>have ? own : read(CONFIG.nwiCopy, 8000, {tries:2}).then(w=>{ w.copy = true; return w; }));
  return Promise.any([own, copy]).catch(()=>{ throw new Error("wetlands inventory did not answer"); });
}
const wetSource = w => "USFWS National Wetlands Inventory" + (w && w.copy ? " (Esri copy)" : "");
async function fetchWater(envLL){
  const j = await getJSON(CONFIG.hydro + "/identify?" + qs({geometry:envLL.join(","), geometryType:"esriGeometryEnvelope", sr:4326, layers:"all", tolerance:0, mapExtent:envLL.join(","),
    imageDisplay:"800,800,96", returnGeometry:true, maxAllowableOffset:0.000005, f:"json"}), {}, 14000);
  return (j.results||[]).map(r=>({layer:r.layerId, name:nul(r.attributes.GNIS_Name), paths:r.geometry&&r.geometry.paths, ringsLL:r.geometry&&r.geometry.rings})).filter(w=>w.paths||w.ringsLL);
}
async function fetchSoils(ringsLL, multiLL=null){
  const polys = ringsLL.map(r => { let s = r.length > 160 ? r.filter((_,i)=>i%Math.ceil(r.length/160)===0) : r.slice(); if(s[0][0]!==s[s.length-1][0]||s[0][1]!==s[s.length-1][1]) s.push(s[0]); return "((" + s.map(p=>p[0].toFixed(6)+" "+p[1].toFixed(6)).join(",") + "))"; });
  const wkt = multiLL ? "MULTIPOLYGON("+multiLL.map(poly=>"("+poly.map(r=>"("+r.map(p=>p[0].toFixed(7)+" "+p[1].toFixed(7)).join(",")+")").join(",")+")").join(",")+")" : polys.length === 1 ? "POLYGON" + polys[0] : "MULTIPOLYGON(" + polys.join(",") + ")";
  if(multiLL && wkt.length>140000)throw new Error("Soils geometry exceeds the source request budget");
  const q = `~DeclareGeometry(@aoi)~
select @aoi = geometry::STGeomFromText('${wkt}', 4326).MakeValid()
select P.mukey, mu.musym, mu.muname, sum(P.mupolygongeo.STIntersection(@aoi).STArea()) as a,
 (select top 1 hydgrp from component c where c.mukey=P.mukey and c.majcompflag='Yes' and hydgrp is not null order by comppct_r desc) as hyd,
 (select top 1 drainagecl from component c where c.mukey=P.mukey and c.majcompflag='Yes' and drainagecl is not null order by comppct_r desc) as drn
from mupolygon P join mapunit mu on mu.mukey=P.mukey where P.mupolygongeo.STIntersects(@aoi)=1 group by P.mukey, mu.musym, mu.muname`;
  const ask = (query, ms, how) => getJSON(CONFIG.sda, {method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({format:"JSON+COLUMNNAME", query})}, ms, how);
  // USDA's own lookup finds the polygons through its map index: the same answer, usually in under a second. The scan above can take 13 s, so it is the second choice.
  let j = null;
  if(multiLL) j = await ask(q.replace("from mupolygon P join", `from SDA_Get_Mupolygonkey_from_intersection_with_WktWgs84('${wkt}') K join mupolygon P on P.mupolygonkey=K.mupolygonkey join`).replace("where P.mupolygongeo.STIntersects(@aoi)=1 ", ""), 8000, {tries:1}).then(a => (a.Table||[]).length > 1 ? a : null, () => null);
  if(!j) j = await ask(q, 15000);
  const rows = (j.Table||[]).slice(1); const tot = rows.reduce((s,r)=>s+(+r[3]||0),0) || 1;
  return rows.map(r=>({sym:r[1], name:r[2], share:(+r[3]||0)/tot, hyd:r[4], drain:r[5]})).sort((a,b)=>b.share-a.share);
}
function terrainPhase(site,phase){
  if(!site.mapSelected)return;site._terrainPhase=phase;
  if(site===current&&typeof window!=="undefined"&&window.LotMap)LotMap.updateReadiness(site);
}
async function fetchTerrainCatalog(site){
  try {
    const c=site.center, j=await getJSON(CONFIG.dem + "/identify?" + qs({geometry:JSON.stringify({x:c.lng,y:c.lat,spatialReference:{wkid:4326}}),geometryType:"esriGeometryPoint",returnGeometry:false,returnCatalogItems:true,f:"json"}),{},site.mapSelected?8000:12000,site.mapSelected?{cache:false,tries:1}:undefined);
    const items=((j.catalogItems&&j.catalogItems.features)||[]).map(f=>f.attributes||{}).filter(a=>a.LowPS!=null);
    const fine=items.filter(a=>+a.LowPS<=3).sort((m,n)=>(+n.AcquisitionDate||0)-(+m.AcquisitionDate||0))[0];
    if(fine)return {project:fine.Name||null,start:fine.AcquisitionDate||null,end:fine.AcquisitionDate||null,gsd:+fine.LowPS};
    if(items.length)return {project:null,start:null,end:null,gsd:Math.min(...items.map(a=>+a.LowPS))};
  }catch(e){}
  return {unknown:true};
}
function terrainCellFeet(v,mapSelected){return !Number.isFinite(v)||v < -1000||v > 9000||(!mapSelected&&v===0)?NaN:v*FT}
function terrainGrid(site,buf){
  const [x0,y0,x1,y1]=site.frame;
  const tif=parseTiff(buf),z=new Float32Array(tif.W*tif.H);let valid=0;
  for(let i=0;i<z.length;i++){const v=tif.data[i];z[i]=terrainCellFeet(v,site.mapSelected);if(!isNaN(z[i]))valid++}
  if(valid<z.length*.5)throw new Error("no elevation coverage here");
  return {nx:tif.W,ny:tif.H,x0,ytop:y1,dx:(x1-x0)/tif.W,dy:(y1-y0)/tif.H,z};
}
function groundChanged(site,grid){if(site!==current||site.layers?.terrain?.grid!==grid)return;LotMap.updateReadiness(site);queueReviewDraw(site);if(site._settled)refreshAfterLayer(site)}
async function fetchTerrain(site,finerOnly=false){
  const [x0,y0,x1,y1] = site.frame, w=x1-x0,h=y1-y0,a=site.P.i([x0,y0]),b=site.P.i([x1,y1]),[nx,ny]=degSize(a,b,128).map(v=>Math.max(24,v));
  const url=CONFIG.dem+"/exportImage?"+qs({bbox:[a[0],a[1],b[0],b[1]].join(","),bboxSR:4326,imageSR:4326,size:nx+","+ny,format:"tiff",pixelType:"F32",noData:-9999,interpolation:"RSP_BilinearInterpolation",compression:"None",f:"image"});
  if(!finerOnly)terrainPhase(site,"contacting USGS");
  if(site.mapSelected&&typeof LotGround!=="undefined"){
    const make=buf=>{const g=terrainGrid(site,buf);g.lidar={unknown:true,checking:true};return g};
    // The ground can be drawn before the catalog says how finely it was flown. The PDF waits for that answer; the drawing does not.
    let catalog=fetchTerrainCatalog(site);
    const flown=g=>{g.known=catalog.then(v=>v.unknown&&site._finer===g?fetchTerrainCatalog(site):v).then(v=>{g.lidar=v;groundChanged(site,g)});return g};
    const put=g=>{site._finer=g;return flown(g).known.then(()=>LotGround.swap(site,()=>{const st=terrainStats(site,g);if(!st.ok||site.layers.terrain?.status!=="ok")return;site.layers.terrain={...st,grid:g,status:"ok",read_at:new Date().toISOString()};groundChanged(site,g)}))};
    if(finerOnly)return LotGround.finer(site,url,make,put);
    site._finer=null;
    return LotGround.read(site,url,nx,ny,make,put)
      .then(g=>{terrainPhase(site,"drawing contours");return g.standIn?g:flown(g)});
  }
  // Catalog and DEM are independent. A slow catalog must not consume the grid's time budget.
  const catalog=site.mapSelected?fetchTerrainCatalog(site):null;
  let buf; if(!site.mapSelected){const hit=await cacheGet(url);if(hit)buf=await hit.arrayBuffer()}
  for(let k=0;!buf&&k<2;k++){const ctl=new AbortController(),t=setTimeout(()=>ctl.abort(),site.mapSelected?14000:(k?24000:15000));
    if(k)terrainPhase(site,"retrying USGS");
    try{const r=await fetch(url,{signal:ctl.signal, ...(site.mapSelected?{cache:"no-store",referrerPolicy:"no-referrer"}:{})});if(!r.ok)throw new Error("HTTP "+r.status);buf=await r.arrayBuffer();if(!site.mapSelected)cachePut(url,buf.slice(0),"image/tiff")}
    catch(e){if(k)throw e;await sleep(800)}finally{clearTimeout(t)}
  }
  terrainPhase(site,"processing elevation grid");
  const grid=terrainGrid(site,buf);
  if(!catalog)terrainPhase(site,"checking source resolution");
  grid.lidar=catalog?{unknown:true,checking:true}:await fetchTerrainCatalog(site);
  // The ground can be drawn before the catalog says how finely it was flown. The PDF waits for that answer; the drawing does not.
  catalog?.then(v=>{grid.lidar=v;groundChanged(site,grid)});
  terrainPhase(site,"drawing contours");
  return grid;
}
async function fetchLines(c, mi){
  const d = mi*5280/FT/R*180/Math.PI, k = Math.cos(c.lat*Math.PI/180);
  const env = [c.lng-d/k, c.lat-d, c.lng+d/k, c.lat+d];
  const j = await getJSON(CONFIG.lines + "/query?" + qs({geometry:env.join(","), geometryType:"esriGeometryEnvelope", inSR:4326, spatialRel:"esriSpatialRelIntersects", outFields:"VOLTAGE,VOLT_CLASS,STATUS",
    returnGeometry:true, outSR:4326, geometryPrecision:5, maxAllowableOffset:0.0002, resultRecordCount:300, f:"json"}), {}, 10000);
  return (j.features||[]).filter(f=>f.geometry&&f.geometry.paths).map(f=>({kv:f.attributes.VOLTAGE>0?f.attributes.VOLTAGE:null, cls:f.attributes.VOLT_CLASS, status:f.attributes.STATUS, pathsLL:f.geometry.paths}));
}
async function fetchRoads(envLL, n){
  if(!n){ const j = await getJSON(CONFIG.roadsTx + "/query?" + qs({geometry:envLL.join(","), geometryType:"esriGeometryEnvelope", inSR:4326, spatialRel:"esriSpatialRelIntersects",
      outFields:"RTE_NM,MAP_LBL", returnGeometry:true, outSR:4326, geometryPrecision:6, maxAllowableOffset:0.00001, resultRecordCount:1500, f:"json"}), {}, 9000, {tries:1}); // the job's next attempt falls back to OpenStreetMap
    const nm = a => { const v = nul(a.MAP_LBL) || nul(a.RTE_NM); return v ? titleCase(String(v)) : null; };
    const out = []; for(const f of (j.features||[])) if(f.geometry && f.geometry.paths) for(const p of f.geometry.paths) if(p.length > 1) out.push({name:nm(f.attributes||{}), pathLL:p});
    out.src = "TxDOT"; return out; }
  // fallback: OpenStreetMap, private and no-access ways left out
  const [w,s0,e,nn] = envLL, q = `[out:json][timeout:20];way["highway"~"^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|road|motorway_link|trunk_link|primary_link|secondary_link|tertiary_link)$"]["access"!~"^(private|no)$"](${s0},${w},${nn},${e});out geom tags;`;
  const j = await getJSON(CONFIG.roads[0] + "?data=" + encodeURIComponent(q), {}, 9000);
  const out = (j.elements||[]).filter(x=>x.geometry && x.geometry.length>1).map(x=>({name:x.tags && (x.tags.name || x.tags.ref) || null, pathLL:x.geometry.map(g=>[g.lon,g.lat])}));
  out.src = "OpenStreetMap"; return out; }
const ROAD_TOUCH_FT = 100; // proximity to the screened area only; not frontage or legal access
function roadStats(s, roads){ let best = null;
  const dist = roads.map(r=>lineToTract(s, r.path));
  roads.forEach((r,i)=>{ const d = dist[i]; if(!best || d < best.d) best = {d, name:r.name, kind:r.kind}; });
  const touching = roads.filter((r,i)=>dist[i] <= ROAD_TOUCH_FT);
  return {roads, src:roads.src || "TxDOT", touches:touching.length>0, names:[...new Set(touching.map(r=>r.name).filter(Boolean))].slice(0,3), nearest:best}; }
function roadText(r, short){
  if(r.sample) return "Illustrative sample; no road proximity calculated";
  const near = r.nearest && r.nearest.d <= 2640 ? (r.nearest.d < 1320 ? `about ${fmt(sig2(r.nearest.d),0)} ft` : `about ${fmt(r.nearest.d/5280,1)} mi`) : "";
  const result = r.touches ? `Mapped road centerline within about 100 ft${r.names.length ? " ("+r.names.join(", ")+")" : ""}` :
    `No mapped road centerline within about 100 ft${near ? "; nearest returned line is "+near+" away" : ""}`;
  return short ? result : result + ". Legal access not checked";
}
async function fetchCity(p){
  const d = 0.01, ext=[p.lng-d,p.lat-d,p.lng+d,p.lat+d].join(",");
  const j = await getJSON(CONFIG.cities + "/identify?" + qs({geometry:p.lng+","+p.lat, geometryType:"esriGeometryPoint", sr:4326, layers:"all", tolerance:0, mapExtent:ext, imageDisplay:"400,400,96", returnGeometry:false, f:"json"}));
  const r = (j.results||[])[0]; return r ? {name:r.attributes.city_name, edited:r.attributes.last_edited_date} : {name:null};
}

/* ===== Neighboring states (sheets that reach the Texas line) ===== */
// Texas appraisal, road and city data stop at the state line, so the far side of a border sheet would
// otherwise read as empty paper. The state line is drawn and the far side is named.
const STATE_NAME = {OK:"OKLAHOMA", NM:"NEW MEXICO", LA:"LOUISIANA", AR:"ARKANSAS"};
function nearTxLine(s){ const [x0,y0,x1,y1] = s.frame, diagKm = Math.hypot(x1-x0, y1-y0)/FT/1000;
  return txEdgeKm(s.center) < diagKm/2 + 3; }
async function fetchStates(s){
  const [x0,y0,x1,y1] = s.frame, a = s.P.i([x0,y0]), b = s.P.i([x1,y1]);
  const j = await getJSON(CONFIG.states + "/query?" + qs({geometry:[a[0],a[1],b[0],b[1]].join(","), geometryType:"esriGeometryEnvelope", inSR:4326,
    spatialRel:"esriSpatialRelIntersects", outFields:"STUSAB", returnGeometry:true, outSR:4326, maxAllowableOffset:0.00004, f:"json"}), {}, 15000);
  const feats = (j.features||[]).filter(f=>f.geometry && f.geometry.rings);
  const tx = feats.find(f=>f.attributes.STUSAB==="TX");
  if(!tx) return null;
  const toFt = rr => rr.map(r=>r.map(s.P.f));
  const txRings = fitRings(toFt(tx.geometry.rings), s.frame);
  const others = feats.filter(f=>STATE_NAME[f.attributes.STUSAB]).map(f=>({name:STATE_NAME[f.attributes.STUSAB], rings:fitRings(toFt(f.geometry.rings), s.frame)})).filter(o=>o.rings.length);
  // ground in the frame that no US state covers: along the Rio Grande that is Mexico (the Gulf side is left alone)
  let mexico = null;
  if(s.center.lat < 31.95 && s.center.lng < -97.14){ const pts = [], n = 14;
    for(let i=0;i<=n;i++) for(let k=0;k<=n;k++){ const x = x0+(x1-x0)*i/n, y = y0+(y1-y0)*k/n;
      if(!inRings(x,y,txRings) && !others.some(o=>inRings(x,y,o.rings))) pts.push([x,y]); }
    if(pts.length >= 3) mexico = {name:"MEXICO", at:pts.reduce((m,p)=>[m[0]+p[0]/pts.length, m[1]+p[1]/pts.length],[0,0]), pts}; }
  if(!others.length && !mexico) return null;
  return {txRings, others, mexico};
}

/* ===== Owner, adjoiners and record labels (public appraisal roll) ===== */
const ownerName = v => { const t = String(v||"").replace(/\s+/g," ").trim(); return !t || /^(UNKNOWN|NONE|N\/A|CONFIDENTIAL|NULL)$/i.test(t) ? null : t.toUpperCase(); };
// "D.R.D.C.T." style record abbreviations from the county name
const countyAbbr = c => { const w = String(c||"").trim().toUpperCase().split(/\s+/).filter(Boolean); return w.length ? w.map(x=>x[0]).join(".") + "." : ""; };
/* recorded deed reference: the county appraisal district's deed fields when read, else whatever the legal description carries */
const blankNo = v => { const t = String(v == null ? "" : v).trim().toUpperCase(); return !t || /^0+$/.test(t) || /^(NULL|NONE|N\/A|UNKNOWN)$/.test(t) ? null : t; };
function deedFrom(attrs){ if(!attrs) return null; const a = {}; for(const [k,v] of Object.entries(attrs)) a[k.toUpperCase()] = v;
  const pick = re => { const k = Object.keys(a).find(k=>re.test(k)); return k ? blankNo(a[k]) : null; };
  const inst = pick(/(^|[_.])(INSTRUMENT_?NO|INSTRUMENTNUM|DEED_?NUM)$/), vol = pick(/(^|[_.])(DEED_?BOOK|DEED_BOOK_ID|VOLUME|DEED_VOLUME)$/), pg = pick(/(^|[_.])(DEED_?PAGE|DEED_BOOK_PAG|PAGE|DEED_PAGE)$/);
  if(inst) return {inst};
  if(vol && pg) return {vol:vol.replace(/^0+(?=\d)/,""), pg:pg.replace(/^0+(?=\d)/,"")};
  const legal = Object.keys(a).filter(k=>/^LEGAL_?\d$/.test(k)).sort().map(k=>a[k]||"").join(" ").trim();
  if(legal){ const r = parseLegal(legal), dd = deedDate(legal); if(r.instrument) return {inst:r.instrument, date:dd}; if(r.vpRaw) return {vol:r.vpRaw[0], pg:r.vpRaw[1], date:dd}; }
  return null; }
/* Dallas CAD writes the deed date after the reference: "DD05192017" (MMDDYYYY) or "DD051794" (MMDDYY) */
function deedDate(t){ const m = String(t||"").toUpperCase().match(/\bDD(\d{2})(\d{2})(\d{4}|\d{2})\b/); if(!m) return null;
  let [_, mo, dy, yr] = m; if(yr.length === 2) yr = (+yr > 40 ? "19" : "20") + yr; if(+mo < 1 || +mo > 12 || +dy < 1 || +dy > 31) return null; return `${mo}/${dy}/${yr}`; }
const deedSrcOf = county => { const d = CONFIG.deeds[String(county||"").toUpperCase()]; return d ? (typeof d === "string" ? {url:d} : d) : null; };
function deedRef(p, county){ if(!p) return null; const ca = countyAbbr(p.county || county), d = p.deed, r = d ? {} : parseLegal(p.legal);
  const inst = d ? d.inst : r.instrument, vol = d ? d.vol : r.vpRaw && r.vpRaw[0], pg = d ? d.pg : r.vpRaw && r.vpRaw[1];
  if(inst) return `INST. NO. ${inst}` + (ca ? ` O.P.R.${ca}C.T.` : "");
  if(vol && pg) return `VOL. ${vol}, PG. ${pg}` + (ca ? ` D.R.${ca}C.T.` : "");
  return null; }
/* read the deed reference for the tract and its adjoiners from the county layer, a point inside each parcel */
async function fetchDeed(s, p, src){ const rings = p.rings || p.ringsLL.map(r=>r.map(s.P.f));
  if(src.points){ // one point per tax account: read the parcel's box, keep the points that fall inside the parcel
    const [x0,y0,x1,y1] = bbox(rings), a = s.P.i([x0,y0]), b = s.P.i([x1,y1]);
    const j = await getJSON(src.url + "/query?" + qs({geometry:[a[0],a[1],b[0],b[1]].map(v=>v.toFixed(6)).join(","), geometryType:"esriGeometryEnvelope", inSR:4326,
      spatialRel:"esriSpatialRelIntersects", outFields:src.fields || "*", returnGeometry:true, outSR:4326, resultRecordCount:60, f:"json"}), {}, 8000);
    const inside = (j.features||[]).filter(f=>f.geometry && inRings(...s.P.f([f.geometry.x, f.geometry.y]), rings));
    // the account with a current appraisal year and a deed reference wins; condo and stacked accounts share one parcel
    inside.sort((m,n)=>((n.attributes||{}).AppraisalYr||0) - ((m.attributes||{}).AppraisalYr||0));
    const legalOf = at => [at.Legal1, at.Legal2, at.Legal3].map(v=>String(v||"").trim()).filter(Boolean).join(" ") || null;
    const withLegal = inside.find(f=>legalOf(f.attributes||{})); if(withLegal) p.rollLegal = legalOf(withLegal.attributes);
    for(const f of inside){ const at = f.attributes||{}, d = deedFrom(at); if(!d) continue;
      d.src = src.label; d.yr = at.AppraisalYr || null; d.legal = legalOf(at); d.accounts = inside.length; return d; }
    return null; }
  const ll = s.P.i(interiorPoint(rings));
  const j = await getJSON(src.url + "/query?" + qs({geometry:ll[0].toFixed(7)+","+ll[1].toFixed(7), geometryType:"esriGeometryPoint", inSR:4326, spatialRel:"esriSpatialRelIntersects",
    outFields:"*", returnGeometry:false, resultRecordCount:3, f:"json"}), {}, 8000);
  for(const f of (j.features||[])){ const d = deedFrom(f.attributes); if(d){ d.src = src.label || null; return d; } } return null; }
/* City of Dallas plat record at a point inside the tract, reference only */
const PLAT_STATUS = {1:"preliminary", 2:"final", 3:"historic", 4:"early release", 5:"withdrawn", 6:"expired"};
async function fetchDallasPlat(s, p){ const rings = p.rings || p.ringsLL.map(r=>r.map(s.P.f)), ll = s.P.i(interiorPoint(rings));
  const j = await getJSON(CONFIG.dallasPlats + "/query?" + qs({geometry:ll[0].toFixed(7)+","+ll[1].toFixed(7), geometryType:"esriGeometryPoint", inSR:4326, spatialRel:"esriSpatialRelIntersects",
    outFields:"NAME,LOT_NO,BASEBLOCK,CASE_NO,STATUS,DOCUMENT_NUMBER", returnGeometry:false, resultRecordCount:5, f:"json"}), {}, 8000);
  const rows = (j.features||[]).map(f=>f.attributes||{}).filter(a=>a.NAME && ![5,6].includes(+a.STATUS));
  rows.sort((m,n)=>(+n.STATUS===2)-(+m.STATUS===2)); const a = rows[0]; if(!a) return null;
  return {name:String(a.NAME).trim(), lot:nul(a.LOT_NO), block:nul(a.BASEBLOCK), caseNo:nul(a.CASE_NO), doc:nul(a.DOCUMENT_NUMBER), status:PLAT_STATUS[+a.STATUS] || null}; }
async function enrichDeeds(s, list){
  const todo = list.filter(p=>p && !p.deed && !p._deedTried && deedSrcOf(p.county || s.county)); if(!todo.length) return false;
  let got = 0, i = 0; const t0 = performance.now();
  const worker = async () => { while(i < todo.length && performance.now()-t0 < 12000){ const p = todo[i++]; p._deedTried = true;
    try { const d = await fetchDeed(s, p, deedSrcOf(p.county || s.county)); if(d) p.deed = d;
      const lg = (d && d.legal) || p.rollLegal; if(!p.legal && lg){ p.legal = lg; p.legalFromRoll = true; }
      if(d || p.legalFromRoll) got++; } catch(_){} } };
  await Promise.all([worker(), worker(), worker(), worker()]); return got > 0; }
/* "INST. NO. 2019… O.P.R.D.C.T." prints as two lines on the sheet, the record abbreviation under the number */
const splitRecord = t => { const m = String(t).match(/^(.*?)\s+((?:O\.P|D|M|P)\.R\.[A-Z.]*C\.T\.)$/); return m ? [m[1], m[2]] : [t]; };
function recordLines(p, county){ const r = parseLegal(p.legal), out = [];
  if(p.owner) out.push(ownerTxt(p.owner));
  if(r.lot && r.block) out.push(`LOT ${r.lot}, BLOCK ${r.block}`); else if(p.legalAcres) out.push(`CALLED ${p.legalAcres.toFixed(p.legalAcres < 10 ? 3 : 2)} ACRES`);
  if(r.lot && r.block && r.addition) out.push(r.addition + (/ADDITION|ESTATES|SUBDIVISION|PHASE|PARK|HEIGHTS|VILLAGE/.test(r.addition) ? "" : " ADDITION"));
  const d = deedRef(p, county); if(d) out.push(d);
  return out; }
/* which neighbors share a boundary line with the tract: walk the tract's edges and measure how much of it runs along each neighbor */
function findAdjoiners(s, items){ const step = 4, tol = 6, samples = [];
  for(const r of s.rings) for(let i=0;i<r.length-1;i++){ const a = r[i], b = r[i+1], L = Math.hypot(b[0]-a[0], b[1]-a[1]), n = Math.max(1, Math.round(L/step));
    for(let k=0;k<n;k++){ const t = (k+.5)/n; samples.push([a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t, (b[0]-a[0])/L, (b[1]-a[1])/L]); } }
  const sp = samples.length > 6000 ? Math.ceil(samples.length/6000) : 1, use = samples.filter((_,i)=>i%sp===0), per = step*sp;
  const [tx0,ty0,tx1,ty1] = bbox(s.rings);
  return items.map(n=>{ const [nx0,ny0,nx1,ny1] = bbox(n.rings); if(nx0 > tx1+tol || nx1 < tx0-tol || ny0 > ty1+tol || ny1 < ty0-tol) return null;
    const segs = n.rings.flatMap(r=>r.slice(0,-1).map((p,i)=>[p, r[i+1], Math.min(p[0],r[i+1][0])-tol, Math.min(p[1],r[i+1][1])-tol, Math.max(p[0],r[i+1][0])+tol, Math.max(p[1],r[i+1][1])+tol]));
    const hits = use.filter(([x,y])=>x>=nx0-tol && x<=nx1+tol && y>=ny0-tol && y<=ny1+tol && segs.some(g=>x>=g[2] && x<=g[4] && y>=g[3] && y<=g[5] && segDist(x,y,g[0],g[1]) <= tol));
    const len = hits.length*per; if(len < 20) return null;
    return {id:pieceId(n), len, mid:hits[Math.floor(hits.length/2)]}; }).filter(Boolean); }
function markAdjoiners(s, items){ const adj = s.pin ? [] : findAdjoiners(s, items), byId = new Map(adj.map(a=>[a.id, a]));
  for(const it of items){ const a = byId.get(pieceId(it)); it.adjoins = a ? a.len : 0; it.adjMid = a ? a.mid : null; } }
const adjoinersOf = s => s.layers.adj && s.layers.adj.status==="ok" ? s.layers.adj.items.filter(n=>n.adjoins).sort((a,b)=>b.adjoins-a.adjoins) : [];
/* right-of-way width scaled from the parcel map: the gap between parcel lines on each side of a road centerline */
function rayHit(x, y, dx, dy, ringsList, max){ let best = Infinity;
  for(const rings of ringsList) for(const r of rings) for(let i=0;i<r.length-1;i++){ const [ax,ay] = r[i], [bx,by] = r[i+1], ex = bx-ax, ey = by-ay, den = dx*ey - dy*ex; if(Math.abs(den) < 1e-9) continue;
    const t = ((ax-x)*ey - (ay-y)*ex)/den, u = ((ax-x)*dy - (ay-y)*dx)/den; if(t > 0.5 && t < best && u >= 0 && u <= 1) best = t; }
  return best <= max ? best : null; }
function scaledRow(px, py, ux, uy, ringsList){ const a = rayHit(px,py,-uy,ux,ringsList,200), b = rayHit(px,py,uy,-ux,ringsList,200);
  if(a == null || b == null) return null; const w = a + b; return w >= 20 && w <= 400 ? Math.round(w/5)*5 : null; }
async function fetchRowWidths(envLL){
  const j = await getJSON(CONFIG.roadInv + "/query?" + qs({geometry:envLL.join(","), geometryType:"esriGeometryEnvelope", inSR:4326, spatialRel:"esriSpatialRelIntersects",
    outFields:"ROW_MIN", returnGeometry:true, outSR:4326, geometryPrecision:6, resultRecordCount:500, f:"json"}), {}, 8000);
  const out = []; for(const f of (j.features||[])){ const w = +((f.attributes||{}).ROW_MIN); if(!(w >= 20 && w <= 600) || !f.geometry || !f.geometry.paths) continue; for(const p of f.geometry.paths) out.push({w, pathLL:p}); }
  return out; }

/* ===== Record references from the appraisal legal description ===== */
function parseLegal(txt){
  const t = String(txt||"").toUpperCase().replace(/\s+/g," ").trim(), r = {};
  let m;
  if((m = t.match(/\b(?:LOT|LT)S?\s+([0-9A-Z&,\- ]{1,20}?)(?=\s+(?:BLK|BLOCK|&)|\s*$|\s+[A-Z]{3,})/))) r.lot = m[1].trim();
  if((m = t.match(/\b(?:BLK|BLOCK)\s+([0-9A-Z\/\-]{1,8})/))) r.block = m[1];
  if((m = t.match(/\b(?:ABST?|ABSTRACT|A)[\s\-#]*(\d{1,5})\b/))) r.abstract = m[1];
  if((m = t.match(/\b(?:INT|INST|INSTR?|DOC|CC#?|CCF)[\s#:]*([0-9]{6,14}|[A-Z]?\d{3}-\d{5,7})/))) r.instrument = m[1];
  if((m = t.match(/\bVOL(?:UME)?\.?\s*(\d{1,9})[\s,]*(?:PG|PAGE)S?\.?\s*(\d{1,5})/)) || (m = t.match(/\bVOL\.?\s*(\d{1,9})\s*\/\s*(\d{1,5})\b/))){
    const v = m[1].replace(/^0+(?=\d)/,""), g = m[2].replace(/^0+(?=\d)/,""); r.vpRaw = [v, g]; r.volPage = "Vol. " + v + ", Pg. " + g; }
  if((m = t.match(/\b(?:CAB(?:INET)?|SLIDE|PLAT)\s+([A-Z0-9\-]+(?:\s*(?:SLIDE|PG)\s*[A-Z0-9\-]+)?)/))) r.plat = m[1];
  r.platted = !!(r.lot && r.block) || /\bADDN|ADDITION|SUBDIVISION|ESTATES|PHASE\b/.test(t);
  if((m = t.match(/^([A-Z0-9 '&\.\-]+?)\s+(?:BLK|BLOCK|LOT|LT|INST|PH|PHASE)\b/))) r.addition = m[1].replace(/\s+(ADDN|ADD)$/,"").trim();
  return r;
}

/* ===== Sample sites (illustrative, not real parcels) ===== */
function wave(x,y,base,ax,ay,amp){ return base + ax*x + ay*y + amp*Math.sin(x/900)*Math.cos(y/1300); }
const SAMPLES = [
  { id:"ind", label:"Industrial tract", area:"Southern Dallas County", type:"ind", county:"DALLAS", legal:"ABST 902 PG 120 TR 3 ACS 61.5", src:"Sample",
    ring:[[-760,-640],[760,-610],[740,590],[-300,620],[-330,700],[-790,660]],
    flood:[{zone:"AE", sfha:true, rings:[[[-1300,-1100],[-430,-1100],[-260,-300],[-420,300],[-620,1200],[-1300,1200]]]},
           {zone:"AE floodway", sfha:true, floodway:true, rings:[[[-1300,-1100],[-690,-1100],[-540,-300],[-700,300],[-880,1200],[-1300,1200]]]}],
    wet:[{code:"PFO1A", type:"Freshwater Forested/Shrub Wetland", rings:[[[-700,-300],[-520,-260],[-480,-40],[-640,40],[-760,-120]]]}],
    streams:[[[-760,-1100],[-620,-500],[-600,0],[-720,600],[-800,1200]]],
    terrain:(x,y)=>wave(x,y,452,0.0042,-0.0018,3.5) + Math.max(0,( -x-300))*0.004,
    soils:[{sym:"Hn",name:"Houston Black clay, 1 to 3 percent slopes",share:.58,hyd:"D",drain:"Moderately well drained"},{sym:"Fr",name:"Frio silty clay, occasionally flooded",share:.27,hyd:"C",drain:"Well drained"},{sym:"Ft",name:"Ferris clay, 5 to 12 percent slopes",share:.15,hyd:"D",drain:"Well drained"}],
    lines:[{kv:345, pathsFt:[[[2600,-5200],[2350,-1200],[2200,2400],[2050,6200]]]}], city:"Outside mapped city limits" },
  { id:"dc", label:"Large campus land", area:"North Texas, outside the core", type:"dc", county:"ELLIS", legal:"ABST 311 AND ABST 1042 TRS 1 & 4 ACS 312.4", src:"Sample",
    ring:[[-1900,-1500],[1750,-1560],[1820,620],[1320,1480],[-600,1560],[-1820,1180]],
    flood:[{zone:"A", sfha:true, rings:[[[300,-2400],[900,-2400],[1100,-600],[950,400],[1050,2400],[450,2400],[500,400],[620,-600]]]}],
    wet:[{code:"PUBHh", type:"Freshwater Pond", rings:[[[-1200,600],[-1000,560],[-950,760],[-1140,820]]]},
         {code:"R4SBC", type:"Riverine", rings:[[[560,-1600],[640,-1600],[760,0],[700,1500],[620,1500],[680,0]]]}],
    streams:[[[600,-2400],[700,-800],[720,200],[660,1400],[700,2400]]],
    terrain:(x,y)=>wave(x,y,512,-0.0035,0.0052,6) - Math.exp(-Math.pow((x-680)/260,2))*9,
    soils:[{sym:"HoB",name:"Houston Black clay, 1 to 3 percent slopes",share:.46,hyd:"D",drain:"Moderately well drained"},{sym:"AuC",name:"Austin silty clay, 3 to 5 percent slopes",share:.31,hyd:"C",drain:"Well drained"},{sym:"Tr",name:"Trinity clay, frequently flooded",share:.14,hyd:"D",drain:"Somewhat poorly drained"},{sym:"EdD",name:"Eddy gravelly clay loam, 3 to 8 percent slopes",share:.09,hyd:"D",drain:"Well drained"}],
    lines:[{kv:345, pathsFt:[[[-9000,2900],[-2000,2650],[3000,2500],[9000,2300]]]},{kv:138, pathsFt:[[[-3600,-9000],[-3300,-2600],[-3100,3000],[-2900,9000]]]}], city:"Outside mapped city limits" },
  { id:"retail", label:"Retail pad", area:"Collin County", type:"retail", county:"COLLIN", legal:"COMMERCIAL ADDN BLK A LOT 3 INT 2021-0098214", src:"Sample",
    ring:[[-280,-240],[280,-240],[280,242],[-280,242]],
    flood:[], wet:[], streams:[],
    terrain:(x,y)=>wave(x,y,640,0.006,0.0025,0.8),
    soils:[{sym:"AuB",name:"Austin-Urban land complex, 1 to 3 percent slopes",share:.82,hyd:"C",drain:"Well drained"},{sym:"HoB",name:"Houston Black clay, 1 to 3 percent slopes",share:.18,hyd:"D",drain:"Moderately well drained"}],
    lines:[{kv:138, pathsFt:[[[-9000,-5200],[-1000,-4800],[9000,-4500]]]}], city:"Inside mapped city limits (sample)" }
];

/* ===== State ===== */
let current = null, VIEW = "sheet", SKETCH = null, LIST = loadList();
const LAYERS = [["ghost","Faded aerial","#b9c3ca"],["aerial","Full aerial","#8a9aa5"],["contours","Lidar contours","#9a6b3c"],["flood","FEMA flood","#3a74b0"],["wet","Wetlands (NWI)","#2f8a6a"],["water","Streams","#3a9bd0"],["road","Roads","#8c99a3"],["adj","Neighbors","#7c8790"],["power","Transmission","#c27a10"]];
const LAYER_ON = {ghost:true, aerial:false, contours:true, flood:true, wet:true, water:true, road:true, adj:true, power:true};

/* ===== Build a site object ===== */
function frameFor(rings){ const [x0,y0,x1,y1] = bbox(rings), w = x1-x0, h = y1-y0, s = Math.max(w,h), pad = Math.max(s*0.28, 180);
  const cx=(x0+x1)/2, cy=(y0+y1)/2, aspect = DW/DH; // drawing area aspect
  let fw = Math.max(w+2*pad, (h+2*pad)*aspect), fh = fw/aspect; return [cx-fw/2, cy-fh/2, cx+fw/2, cy+fh/2]; }
function newSite(o){
  const s = {id: Date.now().toString(36), layers:{}, neighbors:[], added:[], ...o};
  s.frame = frameFor(s.rings); s.areaSqft = tractArea(s); s.acres = ac(s.areaSqft);
  s.refs = parseLegal(s.legal); return s;
}
function siteFromSample(sm){
  const center = {lat:32.6 + (sm.id==="dc"?-.2:sm.id==="retail"?.5:0), lng:-96.8};
  const P = proj(center), rings = [sm.ring];
  const s = newSite({sample:true, sampleId:sm.id, input:"sample:"+sm.id, title:sm.label, area:sm.area, center, P, rings, county:sm.county, legal:sm.legal, propId:null, situs:null, source:"Illustrative sample", taxYear:null, kind:"Sample"});
  const L = s.layers;
  const floodPolys = sm.flood.map(f=>({...f}));
  L.flood = {status:"ok", polys:floodPolys, pointZone:"X (minimal)", ...floodStats(s, floodPolys)};
  L.wet = {status:"ok", polys:sm.wet, ...wetStats(s, sm.wet)};
  L.water = {status:"ok", ...waterStats(s, sm.streams.map(p=>({paths:[p], name:null})))};
  L.soils = {status:"ok", units:sm.soils};
  const g = synthGrid(s, sm.terrain); L.terrain = {status:"ok", grid:g, ...terrainStats(s, g)};
  const lines = sm.lines.map(l=>({kv:l.kv, paths:l.pathsFt})); L.power = {status:"ok", ...powerStats(s, lines)};
  L.juris = {status:"ok", city:null, text:sm.city};
  L.road = {status:"ok", sample:true, touches:false, names:[], roads:[], nearest:null};
  L.adj = {status:"na", note:"Neighbors are drawn on live sites."};
  L.aerial = {status:"na"};
  return s;
}
function synthGrid(s, fn){ const [x0,y0,x1,y1]=s.frame, nx=96, ny=Math.round(96*(y1-y0)/(x1-x0)), dx=(x1-x0)/nx, dy=(y1-y0)/ny, z=new Float32Array(nx*ny);
  for(let j=0;j<ny;j++) for(let i=0;i<nx;i++) z[j*nx+i]=fn(x0+(i+.5)*dx, y1-(j+.5)*dy);
  return {nx, ny, x0, ytop:y1, dx, dy, z, lidar:{project:"Illustrative surface", start:null, end:null, gsd:null}}; }

/* ===== Derived figures (all approximate) ===== */
function floodStats(s, polys){
  if(s.unionOutline){const sf=polys.filter(p=>p.sfha),fw=polys.filter(p=>p.floodway), share=a=>LotGeo.share(s.unionOutline,a.map(p=>p.rings)),inSF=share(sf);return {shareSFHA:inSF,shareFloodway:share(fw),zonesOnTract:[...new Set(polys.filter(p=>LotGeo.share(s.unionOutline,[p.rings])>0).map(p=>p.zone))],sfhaStrip:inSF>0&&inSF<=.005,cover:share(polys)};}
  const sf = polys.filter(p=>p.sfha), fw = polys.filter(p=>p.floodway);
  const sfTest = (x,y)=>sf.some(p=>inRings(x,y,p.rings)), touchSF = sf.some(p=>touchesTract(s, p.rings));
  let inSF = tractShare(s, sfTest);
  if(touchSF && inSF <= 0.005) inSF = Math.max(inSF, tractShare(s, sfTest, 300)); // a narrow strip can slip between coarse samples
  const cover = polys.length ? tractShare(s, (x,y)=>polys.some(p=>inRings(x,y,p.rings))) : 0;
  const inFW = fw.length ? tractShare(s, (x,y)=>fw.some(p=>inRings(x,y,p.rings))) : 0;
  const zones = [...new Set(polys.filter(p=>touchesTract(s, p.rings)).map(p=>p.zone))];
  return {shareSFHA:inSF, shareFloodway:inFW, zonesOnTract:zones, sfhaStrip: touchSF && inSF <= 0.005, cover};
}
const wetPositive = w => w && (w.exact ? w.share>0 : w.share>0.002);
const wetPercent = w => w.share>0 && w.share<.001 ? "under 0.1%" : `${fmt(w.share*100,1)}%`;
function wetStats(s, polys){
  if(s.unionOutline){const hit=polys.filter(p=>LotGeo.share(s.unionOutline,[p.rings])>0);return {share:LotGeo.share(s.unionOutline,polys.map(p=>p.rings)),typesOnTract:[...new Set(hit.map(p=>p.type).filter(Boolean))],nearby:polys.length>0,exact:true};}
  const share = polys.length ? tractShare(s, (x,y)=>polys.some(p=>inRings(x,y,p.rings))) : 0;
  const types = [...new Set(polys.filter(p=>touchesTract(s, p.rings)).map(p=>p.type))];
  return {share, typesOnTract:types, nearby:polys.length};
}
function waterText(wa){ const nm = wa.names && wa.names.length ? ` (${wa.names.slice(0,2).join(", ")})` : "";
  if(wa.share > 0.9) return `A mapped lake or river covers nearly all of the tract${nm}`;
  if(wa.share > 0.02) return `About ${fmt(wa.share*100,0)}% of the tract is under a mapped lake or river${nm}`;
  return wa.crossing ? `A mapped stream or water body touches the tract${nm}` : "No mapped stream or water body touches the tract"; }
function waterStats(s, items){ // streams by centerline; lakes and rivers by polygon, so a water body that covers or crosses the tract counts
  const hit = items.filter(i=>(i.paths||[]).some(p=>lineToTract(s, p)===0) || (i.rings && touchesTract(s, i.rings)));
  const bodies = items.filter(i=>i.rings && i.rings.length);
  const share = bodies.length ? tractShare(s, (x,y)=>bodies.some(b=>inRings(x,y,b.rings)), 80) : 0;
  return {items, crossing:hit.length>0, share, names:[...new Set(hit.map(i=>i.name).filter(Boolean))], nearNames:[...new Set(items.map(i=>i.name).filter(Boolean))]}; }
function gridAt(g, x, y){ const i = Math.floor((x-g.x0)/g.dx), j = Math.floor((g.ytop-y)/g.dy); if(i<0||j<0||i>=g.nx||j>=g.ny) return NaN; return g.z[j*g.nx+i]; }
function terrainStats(s, g){
  const pts = [], slopes = [];
  for(let j=1;j<g.ny-1;j++) for(let i=1;i<g.nx-1;i++){
    const x = g.x0+(i+.5)*g.dx, y = g.ytop-(j+.5)*g.dy; if(!inTract(s,x,y)) continue;
    const z = g.z[j*g.nx+i]; if(isNaN(z)) continue;
    const zx = (g.z[j*g.nx+i+1]-g.z[j*g.nx+i-1])/(2*g.dx), zy = (g.z[(j-1)*g.nx+i]-g.z[(j+1)*g.nx+i])/(2*g.dy);
    pts.push([x,y,z]); if(isFinite(zx)&&isFinite(zy)) slopes.push(Math.hypot(zx,zy)*100);
  }
  if(pts.length < 6){ // small lot: fall back to every cell touching the frame center
    for(let j=0;j<g.ny;j++) for(let i=0;i<g.nx;i++){ const x=g.x0+(i+.5)*g.dx, y=g.ytop-(j+.5)*g.dy, z=g.z[j*g.nx+i]; if(!isNaN(z) && Math.hypot(x,y) < Math.sqrt(s.areaSqft)) pts.push([x,y,z]); }
  }
  if(!pts.length) return {ok:false};
  let mn=Infinity, mx=-Infinity, lo=null; for(const p of pts){ if(p[2]<mn){mn=p[2]; lo=p;} if(p[2]>mx) mx=p[2]; }
  // least-squares plane z = a x + b y + c
  let n=pts.length, sx=0,sy=0,sz=0,sxx=0,syy=0,sxy=0,sxz=0,syz=0;
  for(const [x,y,z] of pts){ sx+=x; sy+=y; sz+=z; sxx+=x*x; syy+=y*y; sxy+=x*y; sxz+=x*z; syz+=y*z; }
  const mxv=sx/n, myv=sy/n, mzv=sz/n, Cxx=sxx/n-mxv*mxv, Cyy=syy/n-myv*myv, Cxy=sxy/n-mxv*myv, Cxz=sxz/n-mxv*mzv, Cyz=syz/n-myv*mzv, D=Cxx*Cyy-Cxy*Cxy;
  const a = D ? (Cxz*Cyy-Cyz*Cxy)/D : 0, b = D ? (Cyz*Cxx-Cxz*Cxy)/D : 0, c = mzv - a*mxv - b*myv;
  let cut=0; for(const [x,y,z] of pts){ const r = z-(a*x+b*y+c); if(r>0) cut+=r; }
  const cutCY = cut * g.dx*g.dy / 27;
  slopes.sort((p,q)=>p-q);
  const mean = slopes.length ? slopes.reduce((t,v)=>t+v,0)/slopes.length : null;
  const over = t => slopes.length ? slopes.filter(v=>v>t).length/slopes.length : null;
  const [cx,cy] = centroid(s.rings);
  return { ok:true, min:mn, max:mx, relief:mx-mn, meanSlope:mean, p90:slopes.length?slopes[Math.floor(slopes.length*.9)]:null, over5:over(5), over10:over(10),
    planeSlope:Math.hypot(a,b)*100, fallDir:(Math.hypot(a,b)>0.0015 ? compass(-a,-b) : null), lowSide: lo ? compass(lo[0]-cx, lo[1]-cy) : null, balanceCY:cutCY, cellFt:Math.max(Math.round((g.dx+g.dy)/2), g.sourceFt||0) };
}
function lineDistText(d, short){ if(d <= 60) return short ? "Crosses the tract" : "HIFLD shows a mapped transmission line crossing this tract (approximate)";
  if(d < 1320) return short ? `About ${fmt(sig2(d),0)} ft away` : `Nearest mapped transmission line about ${fmt(sig2(d),0)} ft from the tract`;
  return short ? `About ${fmt(d/5280,1)} mi away` : `Nearest mapped transmission line about ${fmt(d/5280,1)} mi from the tract`; }
function powerStats(s, lines){
  let best = null;
  for(const l of lines) for(const p of l.paths){ const d = lineToTract(s, p); if(!best || d < best.d) best = {d, kv:l.kv}; }
  const within = lines.filter(l=>l.paths.some(p=>lineToTract(s, p) <= (s.powerMi||CONFIG.powerRadiusMi)*5280));
  const kvs = [...new Set(within.map(l=>l.kv).filter(Boolean))].sort((a,b)=>b-a);
  return {lines, nearest:best && best.d <= (s.powerMi||CONFIG.powerRadiusMi)*5280 ? best : null, count:within.length, kvs};
}

/* ===== Run a screen ===== */
const STEPS = [["parcel","Appraisal parcel"],["flood","FEMA floodplain"],["wet","Wetlands (NWI)"],["water","Mapped streams"],["soils","Soils (SSURGO)"],["terrain","Terrain (USGS lidar)"],["power","Transmission lines"],["juris","Jurisdiction"],["road","Nearby mapped roads"]];
async function runLive(raw, opts={}){
  const p = await parseLocation(raw);
  if(p.kind === "Appraisal ID") return siteFromId(raw, p);
  if(!inTexas(p)) throw Object.assign(new Error("That point is outside Texas. This screen covers Texas land only."), {outside:true});
  const center = {lat:p.lat, lng:p.lng}, P = proj(center);
  setStatus("parcel","wait");
  let parcel;
  try { parcel = await fetchParcelAt(center); }
  catch(e){ throw Object.assign(new Error("The parcel service didn't respond. We haven't verified a parcel at this location. Retry the lookup or edit the address."), {parcelUnavailable:true}); }
  // an address that lands on the street, or on the house next door, is moved to the parcel the roll lists at that address
  if(p.kind === "Address" && p.askNum && (!parcel || !situsMatches(parcel.situs, p))){
    try { const near = await parcelByAddress(center, p); if(near) parcel = near; } catch(_){} }
  if(!parcel || !parcel.ringsLL.length){
    if(!inTexasOutline(center)) throw Object.assign(new Error("That point is outside Texas, or offshore. This screen covers Texas land only."), {outside:true});
    let wet = []; try { const d = 0.0004; wet = await fetchWetlands([center.lng-d, center.lat-d, center.lng+d, center.lat+d]); } catch(_){}
    const deep = wet.find(w=>/Lake|Deepwater|Riverine/i.test(w.type||"") && inRings(center.lng, center.lat, w.ringsLL));
    if(deep) throw Object.assign(new Error(`That point is open water (${deep.type.toLowerCase()} on the National Wetlands Inventory). This screen covers land. Move the pin onto the shore, or pick a nearby parcel below.`), {water:true, center});
    return siteFromPin(center, raw, p.kind); }
  const rings = parcel.ringsLL.map(r=>r.map(P.f));
  const c2 = P.i(centroid(rings)); const center2 = {lat:c2[1], lng:c2[0]}, P2 = proj(center2);
  const s = newSite({sample:false, input:raw, kind:p.kind, label:p.label, geo:p.kind==="Address" ? {cityMismatch:p.cityMismatch, foundCity:p.foundCity, askCity:p.askCity, askNum:p.askNum, askStreet:p.askStreet} : null, center:center2, P:P2, rings:parcel.ringsLL.map(r=>r.map(P2.f)), county:parcel.county, legal:parcel.legal, propId:parcel.propId,
    situs:parcel.situs, source:parcel.source, taxYear:parcel.taxYear, legalAcres:parcel.legalAcres, oid:parcel.oid, parcels:[parcel]});
  if(parcel.snapFt) s.snapFt = parcel.snapFt;
  // a roll address with no house number ("W 11 St") is weaker than the address the visitor typed
  s.title = (parcel.situs && (/^\d/.test(parcel.situs) || p.kind !== "Address" || !p.label) ? parcel.situs : null) || (p.label && p.kind==="Address" ? p.label : (s.refs.addition ? s.refs.addition : "Parcel " + (parcel.propId||"")));
  s.area = (parcel.county ? titleCase(parcel.county) + " County" : "Texas");
  return s;
}
async function siteFromId(raw, p){
  if(!CONFIG.idSearch) throw Object.assign(new Error("Search by appraisal ID isn't available yet. Enter the street address, or drop a pin on the tract."), {quiet:true});
  let list; try { list = await fetchParcelsById(p.propId, p.county); }
  catch(e){ throw new Error("We couldn't look up appraisal IDs right now. Try the address, or drop a pin on the tract."); }
  if(!list.length) throw new Error(`Appraisal ID ${p.propId} isn't in the statewide parcel feed${p.county?` for ${titleCase(p.county)} County`:""}. Check the number on the appraisal district's site, or enter the address.`);
  const counties = [...new Set(list.map(x => String(x.county||"").toUpperCase()))];
  if(counties.length > 1){ const picks = list.slice(0,6).map(x => { const c = insideLL(x.ringsLL);
      return `<button type="button" class="pick" data-ll="${c.lat.toFixed(6)}, ${c.lng.toFixed(6)}"><b>${esc(titleCase(x.county||"Unknown"))} County</b> <span>${esc(x.situs || (x.legal ? titleCase(String(x.legal)).slice(0,48) : "Appraisal parcel"))}, ID ${esc(x.propId||"")}</span></button>`; }).join("");
    throw Object.assign(new Error(`Appraisal ID ${p.propId} is used in ${counties.length} counties. Pick the one you mean, or add the county ("Dallas CAD ${p.propId}").`), {picksHTML:picks}); }
  const parcel = list[0], c = centroidLL(parcel.ringsLL), P = proj(c);
  const s = newSite({sample:false, input:raw, kind:"Appraisal ID", label:null, geo:null, center:c, P, rings:parcel.ringsLL.map(r=>r.map(P.f)), county:parcel.county, legal:parcel.legal, propId:parcel.propId,
    situs:parcel.situs, source:parcel.source, taxYear:parcel.taxYear, legalAcres:parcel.legalAcres, oid:parcel.oid, parcels:[parcel]});
  s.title = parcel.situs || "Appraisal ID " + (parcel.propId||p.propId);
  s.area = parcel.county ? titleCase(parcel.county) + " County" : "Texas";
  if(list.length > 1) s.idParts = list.length;
  return s; }
/* a point inside the parcel (a centroid can fall outside a concave or multipart outline), so a pick reopens this parcel */
const insideLL = rings => { const P = proj({lat:rings[0][0][1], lng:rings[0][0][0]}), c = P.i(interiorPoint(rings.map(r=>r.map(P.f)))); return {lat:c[1], lng:c[0]}; };
const centroidLL = rings => { const P = proj({lat:rings[0][0][1], lng:rings[0][0][0]}), c = P.i(centroid(rings.map(r=>r.map(P.f)))); return {lat:c[1], lng:c[0]}; };
/* acreage by source: the outline we drew, the roll figure in the statewide feed, and the county record we did not read */
function acreage(s){
  if(s.sample || s.pin) return {rows:[], gap:null};
  const rows = [[s.sketch ? "Your outline (GIS)" : "Drawn outline (GIS)", s.acres]];
  const feed = s.sketch ? null : s.parcels && s.parcels.length > 1 ? (s.parcels.every(p=>p.legalAcres) ? s.parcels.reduce((t,p)=>t+p.legalAcres,0) : null) : s.legalAcres;
  if(feed) rows.push([s.parcels && s.parcels[0] && s.parcels[0].via ? "Roll acreage on the county appraisal record" : "Roll acreage in the statewide parcel feed (TxGIO)", feed]);
  if(s.parent) rows.push(["Parent parcel, drawn (GIS)", s.parent.acres]);
  let gap = null;
  if(feed){ const d = Math.abs(s.acres-feed), r = d/Math.max(s.acres, feed);
    if(feed > s.acres*1.5) gap = `The roll lists about ${acTxt(feed)} acres for this account, so it may include other tracts. Findings here cover the ${acTxt(s.acres)}-acre outline.`;
    else if(s.acres > feed*1.5) gap = `The outline draws about ${acTxt(s.acres)} acres against ${acTxt(feed)} on the roll.`;
    else if(r > 0.03 && d >= 0.1) gap = `The sources differ by about ${fmt(r*100,0)}% (${acTxt(d)} ac).`; }
  return {rows, gap}; }
const acreLine = s => { const a = acreage(s); return a.rows.map(([l,v])=>`${l}: ${acTxt(v)} ac`).join(", ") + (a.rows.length && !(s.parcels && s.parcels[0] && s.parcels[0].via) ? `, ${s.county ? titleCase(s.county)+" County" : "County"} appraisal district acreage: not read by this screen` : ""); };

/* a pin that misses every parcel still gets a partial screen: the point layers, read for a small circle around the pin */
const PIN_R = 300;
function siteFromPin(center, raw, kind){
  const P = proj(center), ring = Array.from({length:48}, (_,i)=>[Math.cos(i/48*2*Math.PI)*PIN_R, Math.sin(i/48*2*Math.PI)*PIN_R]);
  const s = newSite({sample:false, pin:true, input:raw, kind, center, P, rings:[ring], county:null, legal:null, propId:null, situs:null, source:"No parcel matched", parcels:[], oid:null});
  s.title = "No parcel at this pin"; s.area = "Texas"; return s; }
function siteFromSketch(ringFt, base){
  const P = base.P, ringLL = ringFt.map(P.i), c2 = P.i(centroid([ringFt])), center = {lat:c2[1], lng:c2[0]}, P2 = proj(center);
  const s = newSite({sample:false, sketch:true, input:"sketch", kind:"Sketched outline", center, P:P2, rings:[ringLL.map(P2.f)], county:base.county, legal:null, propId:null, situs:null, source:"Outline sketched on this page", parcels:[]});
  s.title = "Sketched tract"; s.area = base.area || "Texas"; s.sketchLL = ringLL;
  if(!base.sample && !base.pin && base.parcels && base.parcels.length) s.parent = {propId:base.propId, situs:base.situs, acres:base.acres, title:base.title, legal:base.legal};
  s.confirm = "part"; return s;
}
const yrs = (a,b) => { const y1 = a ? new Date(a).getUTCFullYear() : null, y2 = new Date(b).getUTCFullYear(); return y1 && y1 !== y2 ? y1 + "–" + y2 : String(y2); };
const titleCase = t => String(t||"").toLowerCase().replace(/\b\w/g,c=>c.toUpperCase()).replace(/\b(Cad|Txdot|Fema|Llc|Lp)\b/g, w=>w.toUpperCase());

const SLOW_RETRY = {soils:[1500,3000,4000], terrain:[1500,4000]};
const JOB_BUDGET = 18000, JOB_BUDGETS = {terrain:47000, road:26000, soils:30000}; // the elevation image and nearby mapped roads are the slow reads
const withTimeout = (p, ms) => Promise.race([p, new Promise((_,rej)=>setTimeout(()=>rej(new Error("out of time")), ms))]);
let REFRESH_T = 0, REVIEW_DRAW_RAF=0, REVIEW_DRAW_SITE=null;
function queueReviewDraw(s){
  REVIEW_DRAW_SITE=s;if(REVIEW_DRAW_RAF)return;REVIEW_DRAW_RAF=requestAnimationFrame(()=>{REVIEW_DRAW_RAF=0;const target=REVIEW_DRAW_SITE;REVIEW_DRAW_SITE=null;if(target!==current||window.LotDraft?.holds(target))return;renderReadout(target);drawSheet(target);renderInsights(target);if(VIEW==="model"&&!document.querySelector("#modelWrap").hidden&&document.body.classList.contains("lot-report")&&!MODEL.auto)drawModel()});
}
function refreshAfterLayer(s){ clearTimeout(REFRESH_T); REFRESH_T = setTimeout(()=>{ if(s !== current) return; renderBrief(s); renderMatch(s); renderStatus(s); if(s.pin) renderListBtn(s); }, 120); }
async function screenLayers(s, only){
  if(s.sketch) s._settled = true; // a drawn outline has no parcel step to wait on: its layers report as they land
  const L = s.layers, ringsLL = s.rings.map(r=>r.map(s.P.i));
  const [x0,y0,x1,y1] = s.frame, a = s.P.i([x0,y0]), b = s.P.i([x1,y1]), env = [a[0],a[1],b[0],b[1]];
  const c = s.center, toFt = rr => rr.map(r=>r.map(s.P.f));
  // each layer gets a fixed time budget: up to two quick retries, then "Not read this time". A slow layer never holds up the rest.
  const job = async (key, fn) => { if(only && !only.includes(key)) return; setStatus(key,"wait"); L[key] = {status:"wait"}; if(s.mapSelected&&s===current&&window.LotMap) {LotMap.updateReadiness(s);queueReviewDraw(s)}else renderReadout(s); const t0 = performance.now(), BUD = JOB_BUDGETS[key] || JOB_BUDGET;
    for(let n = 0; ; n++){ const turn = HELD.turn; try { const left = BUD - (performance.now()-t0); if(left < 1200) throw new Error("out of time");
        const r = await withTimeout(fn(n), left); L[key] = {...r, status:r._status||"ok", ...(s.mapSelected?{read_at:new Date().toISOString()}:{} )}; break; }
      catch(e){ HELD.dropSince(turn); const msg = String(e.message||e), final = /no elevation cells|out of time/.test(msg) || (key==="terrain" && s.mapSelected && typeof LotGround!=="undefined"); // that read does its own asking again
        if(final || n >= (SLOW_RETRY[key] ? SLOW_RETRY[key].length : 2) || s !== current || performance.now()-t0 > BUD-2500){ L[key] = {status:"fail", err:msg}; break; }
        // soils (USDA) and terrain (USGS) drop queries under load: back off before asking again
        await sleep(SLOW_RETRY[key] ? SLOW_RETRY[key][Math.min(n, SLOW_RETRY[key].length-1)] : 400 + Math.random()*300); } }
    if(s !== current) return; setStatus(key, L[key].status==="none" ? "na" : L[key].status); if(s.mapSelected&&window.LotMap){LotMap.updateReadiness(s);queueReviewDraw(s)}else{renderReadout(s);drawSheet(s);renderInsights(s)} if(key==="adj") renderMatch(s);
    if(s._settled) refreshAfterLayer(s); };
  // the state geometry is clipped to the frame it was read for, so a frame that grows (added parcels) reads it again
  const fk = s.frame.map(v=>Math.round(v)).join(",");
  if(!s.sample && s._statesFrame !== fk && nearTxLine(s)){ s._statesFrame = fk; s.states = null;
    fetchStates(s).then(st=>{ if(st && s === current && s._statesFrame === fk){ s.states = st; drawSheet(s); } }).catch(()=>{}); }
  const tasks = [
    job("flood", async()=>{ const f = await fetchFlood(env, [c.lng,c.lat], s.county); const polys = f.polys.map(p=>({...p, rings:fitRings(toFt(p.ringsLL), s.frame)})).filter(p=>p.rings.length);
      // an empty answer means no FEMA map here, which is not the same as outside the floodplain
      const fs = floodStats(s, s.unionOutline?f.polys.map(p=>({...p,rings:toFt(p.ringsLL)})):polys);
      if((!polys.length || fs.cover < 0.02) && !f.pointZone) return {_status:"none", polys:[], noneText:"No digital FEMA flood data here (unmapped, not cleared). Check the official map at FEMA's Map Service Center", firm:f.firm};
      return {polys, pointZone:f.pointZone, panel:f.panel, firm:f.firm, bfe:f.bfe, ...fs}; }),
    job("wet", async()=>{ const [wx0,wy0,wx1,wy1] = bbox(s.rings), wp = 900, wa = s.P.i([wx0-wp,wy0-wp]), wb = s.P.i([wx1+wp,wy1+wp]);
      const w = await fetchWetlands([Math.min(wa[0],wb[0]), Math.min(wa[1],wb[1]), Math.max(wa[0],wb[0]), Math.max(wa[1],wb[1])]); const polys = w.map(p=>({...p, rings:fitRings(toFt(p.ringsLL), s.frame)})).filter(p=>p.rings.length); return {polys, ...wetStats(s, s.unionOutline?w.map(p=>({...p,rings:toFt(p.ringsLL)})):polys), copy:!!w.copy}; }),
    job("water", async()=>{ const w = await fetchWater(env); const items = w.map(i=>({name:i.name, paths:i.paths?toFt(i.paths):null, rings:i.ringsLL?fitRings(toFt(i.ringsLL), s.frame):null}));
      return waterStats(s, items); }),
    // USDA Soil Data Access drops an occasional query: ask once more after a short pause before showing Retry
    job("soils", async(n)=>({units: await ((!n && takeAhead(s,"soils")) || (s.unionOutline ? soilsFor(s) : fetchSoils(ringsLL,null)))})),
    job("terrain", async(n)=>{ const g = await ((!n && takeAhead(s,"terrain")) || fetchTerrain(s)).then(g=>s._finer||g); const st = terrainStats(s, g); if(!st.ok) throw new Error("no elevation cells on the tract"); return {grid:g, ...st}; }),
    job("power", async()=>{ s.powerMi = (TYPE==="dc" || s.acres >= 40) ? 5 : CONFIG.powerRadiusMi; const lines = (await fetchLines(c, s.powerMi)).map(l=>({kv:l.kv, status:l.status, paths:toFt(l.pathsLL)})); return powerStats(s, lines); }),
    job("juris", async()=>fetchCity(c)),
    job("road", async(n)=>{ const [bx0,by0,bx1,by1] = bbox(s.rings), rp = 1320, ra = s.P.i([bx0-rp,by0-rp]), rb = s.P.i([bx1+rp,by1+rp]);
      const renv = [Math.min(ra[0],rb[0]), Math.min(ra[1],rb[1]), Math.max(ra[0],rb[0]), Math.max(ra[1],rb[1])];
      const [r, rw] = await Promise.all([fetchRoads(renv, n), fetchRowWidths(renv).catch(()=>[])]); s._rowRec = rw.map(x=>({w:x.w, path:x.pathLL.map(s.P.f)})); const rr = r.map(x=>({...x, path:x.pathLL.map(s.P.f)})); rr.src = r.src; return roadStats(s, rr); }),
    job("adj", async()=>{ if(s.sketch) return {items:[]}; const pad = 0.15, w = b[0]-a[0], h = b[1]-a[1];
      const nb = await fetchNeighbors([a[0]+w*pad, a[1]+h*pad, b[0]-w*pad, b[1]-h*pad], s.mapSelected ? null : s.oid);
      const ids = new Set(s.parcels.map(pieceId));
      const items = (s.mapSelected ? nb.flatMap(splitPieces) : nb).filter(n=>!ids.has(pieceId(n))).slice(0,220).map(n=>({...n, rings:toFt(n.ringsLL)}));
      markAdjoiners(s, items); return {items}; })
  ];
  // deed references from the county record, best effort; never part of the layer count
  const deeds = (async () => { if(s.pin || s.sample || s.sketch) return; await Promise.all(tasks);
    const list = [...(s.parcels||[]), ...adjoinersOf(s)];
    const platP = String(s.county||"").toUpperCase() === "DALLAS" && s.parcels && s.parcels.length === 1 ? fetchDallasPlat(s, s.parcels[0]).catch(()=>null) : Promise.resolve(null);
    const got = await enrichDeeds(s, list), plat = await platP; if(plat) s.plat = plat;
    // the statewide feed can carry a blank legal description; the county record fills it in
    if(s.parcels && s.parcels.length === 1 && !s.legal && s.parcels[0].legal){ s.legal = s.parcels[0].legal; s.refs = parseLegal(s.legal); }
    if((got || plat) && s === current){ if(window.LotMap)LotMap.register(s); drawSheet(s); renderBrief(s); renderReadout(s); renderMatch(s); } })();
  const run = Promise.all(tasks); s._run = run; await run; deeds.catch(()=>{});
  if(s === current) renderStatus(s);
}

/* ===== Status / readout ===== */
function stateOf(s, key){ if(key==="parcel") return "ok"; const l = s.layers[key]; return !l ? "wait" : l.status==="ok" ? "ok" : l.status==="wait" ? "wait" : l.status==="na" || l.status==="none" ? "off" : "na"; }
const RO_META = {parcel:["pen","TxGIO StratMap","#ff6a5e"],flood:["wave","FEMA NFHL","#5ab0ff"],wet:["drop","USFWS NWI","#5fd3a8"],water:["drop","USGS NHD","#4fb6e8"],soils:["layers","NRCS SSURGO","#c9a36b"],terrain:["contour","USGS 3DEP","#e0a33b"],power:["bolt","HIFLD","#f0b35a"],juris:["sheet","TxGIO","#b9a7ff"],road:["road","TxDOT roads","#9fb3c2"]};
let RO_S = null; const RO_PREV = {};
function roMeter(k){ const s = RO_S; if(!s) return null; const L = s.layers, ok = x => L[x] && L[x].status==="ok";
  if(k==="flood" && ok("flood")) return {v:L.flood.shareSFHA, lab:`${fmt(L.flood.shareSFHA*100,0)}% in mapped 1%`};
  if(k==="wet" && ok("wet")) return {v:L.wet.share, lab:`${fmt(L.wet.share*100,1)}% mapped`};
  if(k==="soils" && ok("soils") && L.soils.units[0]) return {v:L.soils.units[0].share, lab:`main unit ~${fmt(L.soils.units[0].share*100,0)}%`};
  if(k==="terrain" && ok("terrain")) return {v:Math.min(1,(L.terrain.meanSlope||0)/10), lab:`avg slope ${fmt(L.terrain.meanSlope,1)}% of a 10% scale`};
  return null; }
/* each record row carries a small plat-style thumbnail drawn from that layer's own data on this tract */
function roThumb(k, st){
  const s = RO_S; if(!s || !s.rings || !s.rings.length) return "";
  s._th = s._th || {}; const L = s.layers, key = [k, st, L[k] ? L[k].status : "", s.rings.length, s.rings.reduce((t,r)=>t+r.length,0), Math.round(s.areaSqft||0), s.added ? s.added.length : 0].join("|");
  if(s._th[key]) return s._th[key];
  const N = 52, [x0,y0,x1,y1] = bbox(s.rings), span = Math.max(x1-x0, y1-y0) * (k==="power" ? 4 : 1.7) || 600, cx = (x0+x1)/2, cy = (y0+y1)/2;
  const X = x => ((x-cx)/span + .5) * N, Y = y => (.5 - (y-cy)/span) * N;
  const P = (rings, close=true) => rings.map(r=>r.map((q,i)=>(i?"L":"M")+X(q[0]).toFixed(1)+" "+Y(q[1]).toFixed(1)).join("")+(close?"Z":"")).join("");
  const c = (RO_META[k]||[])[2] || "#9aabb9", ok = L[k] && L[k].status==="ok", id = "th"+k+s.id, o = [];
  o.push(`<defs><clipPath id="${id}"><rect width="${N}" height="${N}" rx="9"/></clipPath><pattern id="${id}h" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0V4" stroke="${c}" stroke-width="1.2" opacity=".8"/></pattern></defs>`);
  o.push(`<g clip-path="url(#${id})"><rect width="${N}" height="${N}" fill="#0b1219"/><path d="M13 0V${N}M26 0V${N}M39 0V${N}M0 13H${N}M0 26H${N}M0 39H${N}" stroke="rgba(255,255,255,.05)"/>`);
  let tractFill = "rgba(255,255,255,.06)";
  if(ok && k==="flood") for(const p of L.flood.polys.filter(p=>p.sfha)) o.push(`<path d="${P(p.rings)}" fill="url(#${id}h)" fill-rule="evenodd" stroke="${c}" stroke-width=".8"/>`);
  if(ok && k==="wet") for(const p of L.wet.polys) o.push(`<path d="${P(p.rings)}" fill="url(#${id}h)" fill-rule="evenodd" stroke="${c}" stroke-width=".8"/>`);
  if(ok && k==="water") for(const i of L.water.items){ if(i.paths) o.push(`<path d="${P(i.paths,false)}" fill="none" stroke="${c}" stroke-width="1.6"/>`); if(i.rings) o.push(`<path d="${P(i.rings)}" fill="${c}" fill-opacity=".3"/>`); }
  if(ok && k==="road") for(const r of L.road.roads) o.push(`<path d="${P([r.path],false)}" fill="none" stroke="${c}" stroke-width="1.6"/>`);
  if(ok && k==="power") for(const l of L.power.lines) o.push(`<path d="${P(l.paths,false)}" fill="none" stroke="${c}" stroke-width="1.4" stroke-dasharray="5 2 1 2"/>`);
  if(ok && k==="terrain" && L.terrain.grid){ const g = L.terrain.grid, fr = frameRelief(g), iv = [1,2,5,10,20,50,100].find(v => fr/v <= 9) || 100;
    const d = contourSegs(g, iv).map(q=>`M${X(q[0]).toFixed(1)} ${Y(q[1]).toFixed(1)}L${X(q[2]).toFixed(1)} ${Y(q[3]).toFixed(1)}`).join(""); o.push(`<path d="${d}" stroke="${c}" stroke-width=".7" fill="none" opacity=".9"/>`); }
  if(ok && k==="soils") tractFill = `url(#${id}h)`;
  if(ok && k==="flood" && L.flood.shareSFHA <= 0.005 && !L.flood.sfhaStrip) tractFill = "rgba(67,194,138,.18)";
  o.push(`<path d="${P(s.rings)}" fill="${k==="parcel"?"rgba(208,49,45,.28)":tractFill}" fill-rule="evenodd" stroke="#fff" stroke-width="1.3" stroke-linejoin="round"/>`);
  if(k==="parcel") for(const r of s.rings) for(const q of r.slice(0,-1).slice(0,40)) o.push(`<circle cx="${X(q[0]).toFixed(1)}" cy="${Y(q[1]).toFixed(1)}" r="1.3" fill="#ff8a7f"/>`);
  if(k==="juris" && ok){ const nm = (L.juris.name || "ETJ").replace(/^city of /i,"").slice(0,4).toUpperCase(); o.push(`<rect x="3" y="3" width="${N-6}" height="${N-6}" rx="6" fill="none" stroke="${c}" stroke-dasharray="3 2" opacity=".8"/><text x="${N/2}" y="${N-6}" text-anchor="middle" font-family="IBM Plex Mono,monospace" font-size="7" fill="${c}">${esc(nm)}</text>`); }
  if(st==="wait") o.push(`<rect class="th-scan" x="-20" y="0" width="16" height="${N}" fill="${c}" opacity=".25"/>`);
  o.push(`<path d="M${N-9} 5l2 4h-4z" fill="rgba(255,255,255,.5)"/></g>`);
  return s._th[key] = `<svg class="ro-th" viewBox="0 0 ${N} ${N}" width="${N}" height="${N}" aria-hidden="true">${o.join("")}</svg>`;
}
function readoutRow(k, label, value, sub, st){
  let [ico, src, c] = RO_META[k] || ["sheet","",""]; if(k==="parcel" && RO_S && RO_S.parcels && RO_S.parcels[0] && RO_S.parcels[0].via) src = titleCase(RO_S.parcels[0].county) + " CAD"; const m = roMeter(k), sig = value + "|" + st, fresh = RO_PREV[k] !== undefined && RO_PREV[k] !== sig && st==="ok"; RO_PREV[k] = sig;
  return `<li class="ro ${st}${fresh?" fresh":""}" style="--c:${c}"><span class="ro-ico" aria-hidden="true">${roThumb(k, st) || `<svg viewBox="0 0 24 24">${WF_ICO[ico]}</svg>`}<span class="st ${st}"></span></span><div class="ro-body"><div class="ro-k">${esc(label)}<span class="ro-src">${esc(src)}</span></div><div class="ro-v">${value}</div>${m?`<div class="ro-m" title="${esc(m.lab)}"><i style="width:${Math.max(2,Math.round(m.v*100))}%"></i></div>`:""}${sub?`<div class="ro-s">${sub}</div>`:""}</div></li>`; }
function failText(l){ return !l || l.status==="wait" ? "Loading…" : l.status==="none" ? (l.noneText || "Nothing mapped here.") : l.status==="fail" ? "Not read this time" : ""; }
/* once the screen has finished, a layer that missed gets one more quiet try before "not read this time" stays up */
// soils and terrain (the two that drop most under load) get a second quiet pass 10 s after the first
function quietRetry(s){ const n = s._quiet || 0; if(s.sample || s.mapSelected || n >= 2) return;
  const keys = (n ? ["soils","terrain"] : ["soils","terrain","wet","flood","water","road"]).filter(k => s.layers[k] && s.layers[k].status === "fail"); if(!keys.length) return;
  s._quiet = n + 1; setTimeout(() => { if(s !== current) return; screenLayers(s, keys).then(() => { if(s === current){ renderBrief(s); renderReadout(s); renderInsights(s); renderMatch(s); renderStatus(s); quietRetry(s); } }); }, n ? 10000 : 3000); }
// Map screens: sources that missed get one more try before the PDF and data buttons open, so nothing changes under a print.
async function secondPass(s){ if(!s.mapSelected || s !== current) return;
  const keys = STEPS.map(x=>x[0]).filter(k=>k!=="parcel" && s.layers[k] && s.layers[k].status==="fail"); if(!keys.length) return;
  s._retrying = true; LotMap.updateReadiness(s); await sleep(1500);
  try { if(s === current) await screenLayers(s, keys); } finally { s._retrying = false; } }
async function retryMissing(only){ const s = current; if(!s) return;
  // coarse stand-in ground and half-read site checks count as missing too
  const all = typeof only !== "string", coarse = (all || only==="terrain") && coarseGround(s), checks = s.mapSelected && (all || only==="flood") && typeof checksMissed === "function" ? checksMissed(s) : [];
  const keys = coarse && only==="terrain" ? [] : typeof only === "string" ? [only] : STEPS.map(x=>x[0]).filter(k=>k!=="parcel" && s.layers[k] && s.layers[k].status==="fail");
  if(s.layers.adj && s.layers.adj.status==="fail") keys.push("adj"); if(s.mapSelected){for(let i=keys.length-1;i>=0;i--)if(s.layers[keys[i]]?.status==="wait")keys.splice(i,1)} if(!keys.length && !coarse && !checks.length) return; toast("Asking the public services again…");
  await Promise.all([keys.length && screenLayers(s, keys), coarse && finerGround(s), checks.length && runChecks(s, checks)]); if(s===current){ renderBrief(s); renderReadout(s); renderInsights(s); renderMatch(s); renderStatus(s); } }
// the 10 m stand-in is on the sheet and nothing finer is on its way
const coarseGround = s => !!(s.mapSelected && s.layers.terrain?.status==="ok" && s.layers.terrain.grid?.standIn && !s._finerAsking);
// ask for the finer ground again and leave the stand-in on the sheet meanwhile
async function finerGround(s){ s._pdfAsked = false; const p = fetchTerrain(s, true).catch(()=>{}); LotMap.updateReadiness(s); await p; }
function renderRetry(s){ const b = $("#retryBox"); if(!b) return; b.hidden = true; return; const miss = STEPS.filter(([k])=>k!=="parcel" && s.layers[k] && s.layers[k].status==="fail");
  b.hidden = !miss.length || s.sample; if(miss.length) $("#retryTxt").textContent = `${miss.length===1?"One public service":miss.length+" public services"} didn't answer: ${miss.map(x=>x[1]).join(", ")}.`; }
/* a pin with no parcel describes the ground around the pin, never "the tract" */
function pinWords(s, t){ if(!s || !s.pin || !t) return t;
  return String(t).replace(/crossing this tract/gi, "near this pin").replace(/crosses this tract|crosses the tract/gi, "runs near this pin").replace(/(touches|on|into|of) (this|the) tract/gi, (m, w) => w.toLowerCase()==="of" ? "of the area near this pin" : "near this pin")
    .replace(/from the tract/gi, "from this pin").replace(/(this|the) tract/gi, "this pin's area").replace(/runs along or near this pin/gi, "runs near this pin"); }
function renderReadout(s){
  RO_S = s; const L = s.layers, rows = [], P = t => pinWords(s, t), row = (k, label, v, sub, st) => rows.push(readoutRow(k, label, P(v), P(sub), st));
  const val = (k, okText) => { const l = L[k]; return l && l.status==="ok" ? okText(l) : esc(failText(l)); };
  const subFail = k => L[k] && L[k].status==="fail" && !s.sample ? `<button type="button" class="linkbtn small" data-retry="${k}">Retry</button>` : "";
  const parcelSub = s.sample ? "Illustrative sample, not a real parcel" : s.pin ? "Pick a nearby parcel or outline your tract for a full screen." : s.sketch ? (s.parent ? `Your outline, part of appraisal parcel ${esc(s.parent.propId||"")}` : "Your outline") : `${s.parcels && s.parcels.length === 1 && s.parcels[0].owner ? ownerHTML(s.parcels[0].owner) + " &middot; " : ""}Appraisal ID ${esc(s.propId||"–")} &middot; ${esc(titleCase(s.source||""))}${s.taxYear?(" "+esc(s.taxYear)):""}`;
  row("parcel", s.pin ? "Near this pin" : s.added.length ? "Assemblage" : "Parcel", s.pin ? `No parcel at the pin; layers read for ${PIN_R} ft around it` : `${acTxt(s.acres)} acres <span class="opt">(drawn, approx.)</span>`, parcelSub, s.pin ? "off" : "ok");
  const f = L.flood; row("flood","FEMA floodplain", val("flood", f => f.shareSFHA>0.005 ? `About ${fmt(f.shareSFHA*100,0)}% in the mapped 1% annual-chance floodplain <span class="opt">(approx.)</span>` : floodOut(f)),
    f && f.status==="ok" ? [f.shareFloodway>0.005 ? `About ${fmt(f.shareFloodway*100,0)}% in mapped floodway.` : "", f.firm && f.firm.eff && !s.sample ? `Map effective ${f.firm.eff}.` : ""].filter(Boolean).join(" ") + floodFlags(f, s).map(x=>`<span class="ro-gap">${esc(x)}</span>`).join("") : subFail("flood"), stateOf(s,"flood"));
  row("wet","Wetlands (NWI)", val("wet", w => wetPositive(w) ? `About ${wetPercent(w)} mapped as wetland or water` : w.nearby ? "None mapped on the tract; some nearby" : "None mapped on or near the tract"),
    L.wet && L.wet.status==="ok" ? esc(L.wet.typesOnTract.join(", ")) : subFail("wet"), stateOf(s,"wet"));
  row("water","Streams and water bodies", val("water", wa => esc(waterText({...wa, names:[]}))), L.water && L.water.status==="ok" ? esc((L.water.names||[]).slice(0,2).join(", ")) : subFail("water"), stateOf(s,"water"));
  row("soils","Soils (SSURGO)", val("soils", so => so.units.length ? esc(mainSoil(so.units)) : "No soil map units returned"),
    L.soils && L.soils.status==="ok" && L.soils.units.length ? `Hydrologic group ${esc(L.soils.units[0].hyd||"n/a")}${L.soils.units[0].drain?", "+esc(L.soils.units[0].drain.toLowerCase()):""}` : subFail("soils"), stateOf(s,"soils"));
  row("terrain",L.terrain&&L.terrain.grid&&L.terrain.grid.standIn?"Terrain (USGS 10 m model)":"Terrain (public lidar)", val("terrain", t => `${fmt(t.relief,0)} ft of relief, average slope ~${fmt(t.meanSlope,1)}%`),
    L.terrain && L.terrain.status==="ok" ? (L.terrain.fallDir ? "Ground generally falls toward the " + L.terrain.fallDir + "." : "Nearly level overall.") : subFail("terrain"), stateOf(s,"terrain"));
  row("power","Transmission lines", val("power", pw => pw.nearest ? lineDistText(pw.nearest.d) : `None mapped within ${s.powerMi||CONFIG.powerRadiusMi} miles`),
    L.power && L.power.status==="ok" ? (L.power.nearest && L.power.nearest.kv ? fmt(L.power.nearest.kv,0)+" kV class" : "") : subFail("power"), stateOf(s,"power"));
  row("juris","Jurisdiction", val("juris", j => j.text ? esc(j.text) : j.name ? "City of " + esc(j.name) : "Outside mapped city limits"),
    L.juris && L.juris.status==="ok" ? (L.juris.name ? "" : "A nearby city's ETJ may still control platting.") : subFail("juris"), stateOf(s,"juris"));
  row("road","Nearby mapped roads", val("road", rd => esc(roadText(rd))), L.road && L.road.status==="ok" ? `From ${esc(L.road.src||"TxDOT")} road lines` : subFail("road"), stateOf(s,"road"));
  $("#readout").innerHTML = rows.join("");
  const adjBox = $("#adjBox"), A = L.adj;
  adjBox.hidden = s.sample || s.sketch || s.pin;
  if(!adjBox.hidden){
    $("#adjText").innerHTML = s.added.length ? `This screen covers ${s.parcels.length} appraisal parcels, about ${acTxt(s.acres)} acres combined. Click a highlighted parcel to drop it, or a neighbor to add it.`
      : A && A.status==="ok" ? `Click a neighboring parcel on the sheet to add it. Layers recompute for the combined outline.`
      : A && A.status==="fail" ? "Neighboring parcels didn't load, so assemblage is off for this site." : "Loading neighboring parcels…";
  }
}

/* ===== Sheet (SVG), laid out on ASC's 24x36 sheet template ===== */
const SW = 1200, SH = 800;                     // sheet, 1.5:1 like a 24x36 plot
const DX = 14, DY = 14, DW = 786, DH = 772;    // drawing area
const NX = 810, NW = 276;                      // notes column
const TX = 1092, TW = 100;                     // title strip
const SF = "IBM Plex Sans Condensed, Arial Narrow, sans-serif";
/* ===== Leroy lettering =====
   Map labels on ASC's plotted sheets are single-stroke uppercase lettering (the CAD "romans" style descended from the
   Leroy template), in a fixed size scale: street names largest, then the tract, then record lines along the boundary.
   Glyphs below are the public-domain Hershey Roman Simplex (s) and Duplex (d) strokes; cap height is 21 units. */
const LEROY = {"s":{" ":"b","A":"d[FS[ [Fc[ VT`T","B":"gVFV[ VF_FbGcHdJdLcNbO_P VP_PbQcRdTdWcYbZ_[V[","C":"gdKcIaG_F[FYGWIVKUNUSVVWXYZ[[_[aZcXdV","D":"gVFV[ VF]F`GbIcKdNdScVbX`Z][V[","E":"eVFV[ VFcF VP^P V[c[","F":"dVFV[ VFcF VP^P","G":"gdKcIaG_F[FYGWIVKUNUSVVWXYZ[[_[aZcXdVdS _SdS","H":"hVFV[ dFd[ VPdP","I":"ZVFV[","J":"b^F^V]Y\\ZZ[X[VZUYTVTT","K":"gVFV[ dFVT [Od[","L":"cVFV[ V[b[","M":"jVFV[ VF^[ fF^[ fFf[","N":"hVFV[ VFd[ dFd[","O":"h[FYGWIVKUNUSVVWXYZ[[_[aZcXdVeSeNdKcIaG_F[F","P":"gVFV[ VF_FbGcHdJdMcObP_QVQ","Q":"h[FYGWIVKUNUSVVWXYZ[[_[aZcXdVeSeNdKcIaG_F[F ^Wd]","R":"gVFV[ VF_FbGcHdJdLcNbO_PVP ]Pd[","S":"fcIaG^FZFWGUIUKVMWNYO_QaRbScUcXaZ^[Z[WZUX","T":"bZFZ[ SFaF","U":"hVFVUWXYZ\\[^[aZcXdUdF","V":"dSF[[ cF[[","W":"jTFY[ ^FY[ ^Fc[ hFc[","X":"fUFc[ cFU[","Y":"dSF[P[[ cF[P","Z":"fcFU[ UFcF U[c[","0":"f[FXGVJUOURVWXZ[[][`ZbWcRcObJ`G]F[F","1":"fXJZI]F][","2":"fVKVJWHXGZF^F`GaHbJbLaN_QU[c[","3":"fWFbF\\N_NaObPcScUbX`Z][Z[WZVYUW","4":"f_FUTdT _F_[","5":"faFWFVOWNZM]M`NbPcScUbX`Z][Z[WZVYUW","6":"fbIaG^F\\FYGWJVOVTWXYZ\\[][`ZbXcUcTbQ`O]N\\NYOWQVT","7":"fcFY[ UFcF","8":"fZFWGVIVKWMYN]O`PbRcTcWbYaZ^[Z[WZVYUWUTVRXP[O_NaMbKbIaG^FZF","9":"fbMaP_R\\S[SXRVPUMULVIXG[F\\F_GaIbMbRaW_Z\\[Z[WZVX",".":"\\WYVZW[XZWY",",":"\\XZW[VZWYXZX\\W^V_","'":"\\WHVGWFXGXIWKVL","\"":"bVFVM ^F^M","(":"`]B[DYGWKVPVTWYY][`]b",")":"`UBWDYG[K\\P\\T[YY]W`Ub","-":"lVRhR","/":"hfBTb","&":"liOiNhMgMfNePcUaX_Z][Y[WZVYUWUUVSWR^N_M`K`I_G]F[GZIZK[N]QbXdZf[h[iZiY","#":"g]BVb cB\\b VOdO UUcU",":":"\\WMVNWOXNWM WYVZW[XZWY",";":"\\WMVNWOXNWM XZW[VZWYXZX\\W^V_","+":"l_I_[ VRhR","=":"lVOhO VUhU","%":"jgFU[ ZF\\H\\J[LYMWMUKUIVGXFZF\\G_HbHeGgF cTaU`W`Yb[d[fZgXgVeTcT"},"d":{" ":"b","A":"f\\FT[ \\IU[T[ \\Ic[d[ \\Fd[ WUaU VVbV","B":"fVFV[ WGWZ VF^FaGbHcJcMbOaP^Q WG^GaHbJbMaO^P WP^PaQbRcTcWbYaZ^[V[ WQ^QaRbTbWaY^ZWZ","C":"gdKcIaG_F[FYGWIVKUNUSVVWXYZ[[_[aZcXdV dKcKbIaH_G[GYHWKVNVSWVYY[Z_ZaYbXcVdV","D":"gVFV[ WGWZ VF]F`GbIcKdNdScVbX`Z][V[ WG]G`HaIbKcNcSbVaX`Y]ZWZ","E":"eVFV[ WGWZ VFbF WGbGbF WP]P]Q WQ]Q WZbZb[ V[b[","F":"dVFV[ WGW[V[ VFbF WGbGbF WP]P]Q WQ]Q","G":"gdKcIaG_F[FYGWIVKUNUSVVWXYZ[[_[aZcXdVdR_R dKcKbIaH_G[GYHXIWKVNVSWVXXYY[Z_ZaYbXcVcS_S_R","H":"hVFV[ VFWFW[V[ dFcFc[d[ dFd[ WPcP WQcQ","I":"[VFV[W[ VFWFW[","J":"c^F^V]Y[ZYZWYVVUV ^F_F_V^Y]Z[[Y[WZVYUV","K":"gVFV[W[ VFWFW[ dFcFWR dFWS ZOc[d[ [Od[","L":"cVFV[ VFWFWZ WZbZb[ V[b[","M":"jVFV[ WKW[V[ WK^[ VF^X fF^X eK^[ eKe[f[ fFf[","N":"hVFV[ WIW[V[ WId[ VFcX cFcX cFdFd[","O":"h[FYGWIVKUNUSVVWXYZ[[_[aZcXdVeSeNdKcIaG_F[F \\GYHWKVNVSWVYY\\Z^ZaYcVdSdNcKaH^G\\G","P":"fVFV[ WGW[V[ VF_FaGbHcJcMbOaP_QWQ WG_GaHbJbMaO_PWP","Q":"h[FYGWIVKUNUSVVWXYZ[[_[aZcXdVeSeNdKcIaG_F[F \\GYHWKVNVSWVYY\\Z^ZaYcVdSdNcKaH^G\\G ^Xc]d] ^X_Xd]","R":"fVFV[ WGW[V[ VF^FaGbHcJcMbOaP^QWQ WG^GaHbJbMaO^PWP \\Qb[c[ ]Qc[","S":"fcIaG^FZFWGUIUKVMWNYO^Q`RaSbUbXaY^ZZZXYWXUX cIaI`H^GZGWHVIVKWMYN^P`QbScUcXaZ^[Z[WZUX","T":"cZGZ[ [G[[Z[ TFaFaG TFTGaG","U":"hVFVUWXYZ\\[^[aZcXdUdF VFWFWUXXYY\\Z^ZaYbXcUcFdF","V":"fTF\\[ TFUF\\X dFcF\\X dF\\[","W":"lTFZ[ TFUFZX _FZX _IZ[ _Id[ _FdX jFiFdX jFd[","X":"fUFb[c[ UFVFc[ cFbFU[ cFV[U[","Y":"eTF[P[[\\[ TFUF\\P cFbF[P cF\\P\\[","Z":"fbFU[ cFV[ UFcF UFUGbG VZcZc[ U[c[","0":"f[FXGVJUOURVWXZ[[][`ZbWcRcObJ`G]F[F YGWJVOVRWWYZ XY[Z]Z`Y _ZaWbRbOaJ_G `H]G[GXH","1":"fXJZI]F][ XJXKZJ\\H\\[][","2":"fVKVJWHXGZF^F`GaHbJbLaN_QV[ VKWKWJXHZG^G`HaJaL`N^QU[ VZcZc[ U[c[","3":"fWFbF[O WFWGaG aFZO [N]N`ObQcTcUbX`Z][Z[WZVYUWVW ZO]O`PbS ^OaQbTbUaX^Z bV`Y]ZZZWYVW YZVX","4":"f_I_[`[ `F`[ `FUVdV _IVV VUdUdV","5":"fWFVO XGWN WFaFaG XGaG WNZM]M`NbPcScUbX`Z][Z[WZVYUWVW VOWOYN]N`ObR ^NaPbSbUaX^Z bV`Y]ZZZWYVW YZVX","6":"f`GaIbIaG^F\\FYGWJVOVTWXYZ\\[][`ZbXcUcTbQ`O]N\\NYOWQ aH^G\\GYH ZGXJWOWTXX[Z WVYY\\Z]Z`YbV ^ZaXbUbTaQ^O bS`P]O\\OYPWS [OXQWT","7":"fUFcFY[ UFUGbG bFX[Y[","8":"fZFWGVIVKWMXNZO^P`QaRbTbWaY^ZZZWYVWVTWRXQZP^O`NaMbKbIaG^FZF XGWIWKXMZN^O`PbRcTcWbYaZ^[Z[WZVYUWUTVRXPZO^N`MaKaI`G aH^GZGWH VXYZ _ZbX","9":"faP_R\\S[SXRVPUMULVIXG[F\\F_GaIbMbRaW_Z\\[Z[WZVXWXXZ aM`P]R aN_Q\\R[RXQVN ZRWPVMVLWIZG VKXH[G\\G_HaK ]G`IaMaR`W^Z _Y\\ZZZWY",".":"]WXVYVZW[X[YZYYXXWX WYWZXZXYWY",",":"]YZX[W[VZVYWXXXYYY\\X^V_ WYWZXZXYWY X[Y\\ YZX^","'":"]YHXIWIVHVGWFXFYGYJXLVM WGWHXHXGWG XIYJ YHXL","\"":"dWFVGVM WGVM WFXGVM `F_G_M `G_M `FaG_M","(":"`\\BZDXGVKUPUTVYX]Z`\\b]b \\B]B[DYGWKVPVTWYY][`]b",")":"`UBWDYG[K\\P\\T[YY]W`UbVb UBVBXDZG\\K]P]T\\YZ]X`Vb","-":"kVQgQgR VQVRgR","/":"ifBTbUb fBgBUb","&":"khMfMdNcPaV`X_Y]ZYZWYVWVUWSXR]O_M`K`I_G]F\\FZGYIYKZN\\QaWdZf[h[ hMhNfNdO eNdPbVaX_Z][Y[WZVYUWUUVSXQ]N^M_K_I^G _H]G\\GZH [GZIZK[N]QbWdYfZhZh[","#":"g]FVb cF\\b VQdQ UWcW",":":"]WMVNVOWPXPYOYNXMWM WNWOXOXNWN WXVYVZW[X[YZYYXXWX WYWZXZXYWY",";":"]WMVNVOWPXPYOYNXMWM WNWOXOXNWN YZX[W[VZVYWXXXYYY\\X^V_ WYWZXZXYWY X[Y\\ YZX^","+":"k^I^Z_Z ^I_I_Z VQgQgR VQVRgR","=":"kVMgMgN VMVNgN VUgUgV VUVVgV","%":"jgFU[ ZF\\H\\J[LYMWMUKUIVGXFZF\\G_HbHeGgF cTaU`W`Yb[d[fZgXgVeTcT"}};
const LEROY_W = {s:0, d:0};
function leroyPath(str, cap, face="s"){
  const G = LEROY[face], k = cap/21; let x = 0, d = "";
  for(const ch of String(str).toUpperCase()){
    if(ch === "°"){ const r = 2.6*k; const cx = x+3*k+r, cy = -cap+r; for(let i=0;i<=12;i++){ const t = i/12*2*Math.PI; d += (i?"L":"M") + (cx+r*Math.cos(t)).toFixed(2) + " " + (cy+r*Math.sin(t)).toFixed(2); } x += 9*k; continue; }
    if(ch === "±"){ const cx = x+8*k; const P = (a,b) => a.toFixed(2) + " " + b.toFixed(2); d += `M${P(cx,-17*k)}L${P(cx,-5*k)}M${P(cx-6*k,-11*k)}L${P(cx+6*k,-11*k)}M${P(cx-6*k,0)}L${P(cx+6*k,0)}`; x += 16*k; continue; }
    const g = G[ch] || G[ch === "…" ? "." : " "]; if(!g){ x += 16*k; continue; }
    const w = g.charCodeAt(0) - 82;
    for(const st of g.slice(1).split(" ")){ if(!st) continue;
      for(let i=0;i<st.length;i+=2){ const px = x + (st.charCodeAt(i)-82)*k, py = (st.charCodeAt(i+1)-82-9)*k; d += (i?"L":"M") + px.toFixed(2) + " " + py.toFixed(2); } }
    x += w*k; }
  return {d, w:x}; }
/* a centered stack of lettered lines; each line is [text, cap height, face]. Returns svg and its box. */
function leroyBlock(x, y, lines, {rot=0, ink="#111", halo="#fff", haloW=2.6} = {}){
  const L = lines.map(([t, cap, face]) => ({...leroyPath(t, cap, face), cap, face}));
  const gap = l => l.cap*0.62, H = L.reduce((t,l,i)=>t + l.cap + (i ? gap(l) : 0), 0), W = Math.max(...L.map(l=>l.w));
  let yy = -H/2, d = "", dd = "";
  L.forEach((l,i)=>{ if(i) yy += gap(l); yy += l.cap; const tx = -l.w/2;
    const p = l.d.replace(/([ML])(-?[\d.]+) (-?[\d.]+)/g, (m, c, a, b) => c + (+a+tx).toFixed(2) + " " + (+b+yy).toFixed(2));
    if(l.face === "d") dd += p; else d += p; });
  const sw = c => Math.max(.55, c*0.11), cs = Math.min(...L.map(l=>l.cap)), cd = Math.max(...L.map(l=>l.cap));
  const tf = `translate(${x.toFixed(1)} ${y.toFixed(1)})${rot ? ` rotate(${rot.toFixed(1)})` : ""}`;
  const svg = `<g transform="${tf}" fill="none" stroke-linecap="round" stroke-linejoin="round" pointer-events="none" class="leroy">`
    + (halo ? `<path d="${d+dd}" stroke="${halo}" stroke-width="${(sw(cd)+haloW).toFixed(2)}" opacity=".92"/>` : "")
    + (d ? `<path d="${d}" stroke="${ink}" stroke-width="${sw(cs).toFixed(2)}"/>` : "")
    + (dd ? `<path d="${dd}" stroke="${ink}" stroke-width="${(sw(cd)*1.25).toFixed(2)}"/>` : "") + `</g>`;
  return {svg, w:W, h:H}; }
const leroyWidth = (t, cap, face="s") => leroyPath(t, cap, face).w;
/* the sheet's lettering scale, in sheet units (cap height): one step apart, like L80 / L100 / L120 / L175 */
const LS = {rec:4.6, row:4.8, tractSub:5.6, tract:8.4, street:9.4};

function sheetXform(s){ const [x0,y0,x1,y1] = s.frame, k = DW/(x1-x0); return { k, X:x=>DX+(x-x0)*k, Y:y=>DY+(y1-y)*k, inv:(px,py)=>[x0+(px-DX)/k, y1-(py-DY)/k] }; }
function pathOf(rings, T, close=true){ return rings.map(r=>r.map((p,i)=>(i?"L":"M")+T.X(p[0]).toFixed(1)+" "+T.Y(p[1]).toFixed(1)).join("")+(close?"Z":"")).join(""); }
function niceStep(span){ const raw=span/5, p=Math.pow(10,Math.floor(Math.log10(raw))); for(const m of [1,2,2.5,5,10]) if(m*p>=raw) return m*p; return 10*p; }
function frameRelief(g){ let mn=Infinity,mx=-Infinity; for(const v of g.z) if(!isNaN(v)){ if(v<mn)mn=v; if(v>mx)mx=v; } return mx-mn; }
function contourSegs(g, iv){ // marching squares, returns [[x1,y1,x2,y2,level],...]
  const out = [], Z=(i,j)=>g.z[j*g.nx+i];
  let mn=Infinity,mx=-Infinity; for(const v of g.z) if(!isNaN(v)){ if(v<mn)mn=v; if(v>mx)mx=v; }
  for(let lv=Math.ceil(mn/iv)*iv; lv<=mx; lv+=iv){
    for(let j=0;j<g.ny-1;j++) for(let i=0;i<g.nx-1;i++){
      const a=Z(i,j), b=Z(i+1,j), c=Z(i+1,j+1), d=Z(i,j+1); if(isNaN(a)||isNaN(b)||isNaN(c)||isNaN(d)) continue;
      const x=g.x0+(i+.5)*g.dx, y=g.ytop-(j+.5)*g.dy, pts=[];
      const e=(v1,v2,x1,y1,x2,y2)=>{ if((v1<lv)!==(v2<lv)){ const t=(lv-v1)/(v2-v1); pts.push([x1+(x2-x1)*t, y1+(y2-y1)*t]); } };
      e(a,b,x,y,x+g.dx,y); e(b,c,x+g.dx,y,x+g.dx,y-g.dy); e(c,d,x+g.dx,y-g.dy,x,y-g.dy); e(d,a,x,y-g.dy,x,y);
      if(pts.length>=2) out.push([pts[0][0],pts[0][1],pts[1][0],pts[1][1],lv]);
      if(pts.length===4) out.push([pts[2][0],pts[2][1],pts[3][0],pts[3][1],lv]);
    }
  }
  return out;
}
let _mctx = null;
function textW(str, fs){ if(!_mctx) _mctx = document.createElement("canvas").getContext("2d"); _mctx.font = `${fs}px ${SF}`; return _mctx.measureText(str).width * 1.04; }
function wrapTxt(s, n){ const out=[]; let line=""; String(s).split(/\s+/).forEach(w=>{ if((line+" "+w).trim().length>n && line){ out.push(line); line=w; } else line=(line+" "+w).trim(); }); if(line) out.push(line); return out; }
const mdY = () => { const d = new Date(); return String(d.getMonth()+1).padStart(2,"0")+"/"+String(d.getDate()).padStart(2,"0")+"/"+d.getFullYear(); };
function screenNo(s){ const h = [...String(listKey(s))].reduce((a,c)=>(a*31 + c.charCodeAt(0))>>>0, 7); return "S" + String(new Date().getFullYear()).slice(2) + "-" + (h % 100000).toString().padStart(5,"0"); }
function sheetTitleLines(s){
  const r = s.refs || {}, j = s.layers.juris, city = j && j.status==="ok" && j.name ? "City of " + titleCase(j.name) + ", " : "";
  const cty = s.counties?.length>1 ? s.counties.join(" / ")+" counties, Texas" : s.county ? titleCase(s.county) + " County, Texas" : "Texas";
  const rec = [r.lot && "Lot " + r.lot, r.block && "Block " + r.block, r.addition && titleCase(r.addition) + (r.platted && !/ADD/.test(r.addition) ? " Addition" : "")].filter(Boolean).join(", ");
  const abs = r.abstract ? "Abstract No. " + r.abstract : "";
  return ["PRELIMINARY SITE SCREEN", String(s.title||"Site").toUpperCase(), (s.pin ? `NO PARCEL MATCHED · ${PIN_R}-FT RADIUS AT PIN` : `BEING ${acTxt(s.acres)} ACRES ±`), rec || abs || (s.sample ? "ILLUSTRATIVE SAMPLE TRACT" : s.pin ? "PARTIAL SCREEN, NOT A PARCEL" : s.sketch ? "SKETCHED OUTLINE" : s.parcels?.length>1 ? `${s.parcels.length} APPRAISAL PARCELS, COMBINED` : "APPRAISAL PARCEL"), city + cty].map(t=>t.length>58?t.slice(0,56)+"…":t);
}
/* Hero demo: a short muted loop of the tool at work. Phones, data savers and reduced-motion visitors keep the still poster. */
// On txasc.com: measure the site header so the hero (headline, box, demo) fills exactly the first screen under it.
function fitFold(){
  const root = document.getElementById("asc-screen"), hero = root && root.querySelector(".hero"); if(!hero) return;
  const f = () => {
    let hb = 0;
    document.querySelectorAll("header,nav,.w-nav,[class*=header],[class*=navbar]").forEach(e => {
      if(root.contains(e)) return;
      const cs = getComputedStyle(e); if(cs.position !== "fixed" && cs.position !== "sticky") return;
      const r = e.getBoundingClientRect(); if(r.top <= 1 && r.height > 0 && r.height < 220 && r.bottom > hb) hb = r.bottom;
    });
    const top = hero.getBoundingClientRect().top + scrollY;
    root.style.setProperty("--hdr-over", Math.max(0, Math.round(hb - top)) + "px");
    root.style.setProperty("--hdr-h", Math.round(Math.max(hb, top)) + "px");
  };
  f(); addEventListener("resize", f, { passive:true }); addEventListener("load", f, { once:true });
}
function heroDemo(){
  const v = $("#heroDemo"); if(!v) return;
  const mm = q => window.matchMedia && matchMedia(q).matches, conn = navigator.connection || {};
  v.muted = true; v.defaultMuted = true; v.playsInline = true; v.setAttribute("webkit-playsinline", "");
  const file = mm("(max-width: 700px)") ? "site-screen-demo-m.mp4" : "site-screen-demo.mp4"; // phone cut has larger captions
  // the run waits on its poster until the visitor plays it: the hero keeps one moving picture, and no video loads unasked
  let inView = true, loaded = false, wanted = false;
  const play = () => { if(!wanted || !inView || document.hidden || v.closest("[hidden]")) return; if(!loaded){ loaded = true; v.preload = "auto"; v.src = BASE + "media/" + file; v.load(); } v.parentNode.classList.add("playing"); const p = v.play(); if(p && p.catch) p.catch(()=>{}); };
  const pause = () => { if(loaded) v.pause(); };
  heroDemo.go = () => { wanted = true; play(); };
  const pb = $("#drPlay"); if(pb) pb.addEventListener("click", () => { track("hero_run_play", {}); heroDemo.go(); });
  if("IntersectionObserver" in window) new IntersectionObserver(es => { es.forEach(e => { inView = e.isIntersecting; inView ? play() : pause(); }); }, { threshold: 0.25 }).observe(v);
  document.addEventListener("visibilitychange", () => { document.hidden ? pause() : play(); });
}
/* the txasc.com home page montage in the lower right corner: muted, looping, loads after the page and only while on screen */
function heroCorner(){
  const v = $("#heroCorner"); if(!v) return;
  const mm = q => window.matchMedia && matchMedia(q).matches, conn = navigator.connection || {};
  v.muted = true; v.defaultMuted = true; v.playsInline = true; v.setAttribute("webkit-playsinline", "");
  const still = mm("(prefers-reduced-motion: reduce)") || conn.saveData;
  const file = "asc-hero-montage.mp4";
  let inView = false, ready = false, loaded = false;
  const play = () => { if(still || !ready || !inView || document.hidden) return; if(!loaded){ loaded = true; v.preload = "auto"; v.src = BASE + "media/" + file; v.load(); } const p = v.play(); if(p && p.catch) p.catch(()=>{}); };
  const pause = () => { if(loaded) v.pause(); };
  const start = () => setTimeout(() => { if(v.dataset.poster) v.setAttribute("poster", v.dataset.poster); ready = true; play(); }, 800);
  if(document.readyState === "complete") start(); else addEventListener("load", start, {once:true});
  if("IntersectionObserver" in window) new IntersectionObserver(es => { es.forEach(e => { inView = e.isIntersecting; inView ? play() : pause(); }); }, { threshold: 0.2 }).observe(v); else inView = true;
  document.addEventListener("visibilitychange", () => { document.hidden ? pause() : play(); });
}
function disposeReviewImages(s){if(!s?._reviewImages)return;for(const entry of s._reviewImages.values()){entry.controller?.abort();if(entry.blob)URL.revokeObjectURL(entry.blob)}s._reviewImages.clear()}
function retryReviewImages(s){if(!s?._reviewImages)return;for(const [key,e] of s._reviewImages)if(e.state==="fail")s._reviewImages.delete(key);drawSheet(s)}
function sheetAerialURL(s, most=1400){ const [x0,y0,x1,y1] = s.frame, a = s.P.i([x0,y0]), b = s.P.i([x1,y1]);
  return CONFIG.imagery + "?" + qs({bbox:[a[0],a[1],b[0],b[1]].join(","), bboxSR:4326, imageSR:4326, size:degSize(a,b,Math.max(Math.min(400, most), Math.min(most, Math.round(Math.max(x1-x0, y1-y0)/0.8)))).join(","), format:"jpg", f:"image"}); }
function reviewSheetImage(s,key,url){
  if(!s.mapSelected)return url;
  const all=s._reviewImages||(s._reviewImages=new Map()),prior=all.get(key);if(prior?.url===url)return prior.state==="ok"?prior.blob:null;
  if(prior){prior.controller?.abort();if(prior.blob)URL.revokeObjectURL(prior.blob)}
  const controller=new AbortController(),entry={url,state:"wait",controller,blob:null};all.set(key,entry);
  const timeout=setTimeout(()=>controller.abort(),14000),held=HELD.get(url);
  (held?Promise.resolve(held):fetch(url,{signal:controller.signal,cache:"no-store",referrerPolicy:"no-referrer"}).then(async r=>{if(!r.ok||!r.headers.get("content-type")?.includes("image"))throw new Error("Image unavailable");const blob=await r.blob();HELD.put(url,blob,blob.size);return blob})).then(blob=>{if(all.get(key)!==entry)return;entry.blob=URL.createObjectURL(blob);entry.state="ok"}).catch(()=>{if(all.get(key)===entry)entry.state="fail"}).finally(()=>{clearTimeout(timeout);if(s===current&&all.get(key)===entry)queueReviewDraw(s)});
  return null;
}
function sheetContourPaths(s,t,T){
  const frameKey=s.frame.join(","),existing=s._contourDraw;
    let d=existing&&existing.grid===t.grid&&existing.frameKey===frameKey?existing:null;
    if(!d){const fr=frameRelief(t.grid),iv=[1,2,5,10,20,50,100].find(v=>fr/v<=16)||100,segs=contourSegs(t.grid,iv),major=iv*5,minor=[],maj=[];
      for(const g of segs)(Math.abs(g[4]/major-Math.round(g[4]/major))<1e-6?maj:minor).push(`M${T.X(g[0]).toFixed(1)} ${T.Y(g[1]).toFixed(1)}L${T.X(g[2]).toFixed(1)} ${T.Y(g[3]).toFixed(1)}`);
      d={grid:t.grid,frameKey,iv,count:segs.length,minor:minor.join(""),major:maj.join("")};s._contourDraw=d;
    }
  return d;
}
function drawSheet(s, target){
  if(!s) return; if(!target && ZM.s !== s){ ZM.s = s; resetZoom(); } const svg = target || $("#sheet"), T = sheetXform(s), L = s.layers, o = [];
  const [x0,y0,x1,y1] = s.frame, seen = s._seen || (s._seen = new Set());
  const fx = k => { if(target || seen.has(k)) return ` data-l="${k}"`; seen.add(k); return ` data-l="${k}" class="fx"`; };
  o.push(`<defs><filter id="fGhost"><feColorMatrix type="saturate" values="0.15"/></filter>
    <clipPath id="cpDraw"><rect x="${DX}" y="${DY}" width="${DW}" height="${DH}"/></clipPath>
    <clipPath id="cpVic"><rect x="${NX+150}" y="${DY+4}" width="${NW-152}" height="112"/></clipPath>
    <pattern id="hFlood" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="8" stroke="#2f6aa8" stroke-width="1.1" stroke-opacity=".8"/></pattern>
    <pattern id="hWay" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)"><line x1="0" y1="0" x2="0" y2="5" stroke="#173f6e" stroke-width="1.3"/></pattern>
    <pattern id="hWet" width="12" height="10" patternUnits="userSpaceOnUse"><path d="M3 8h6M6 5v3M4 6l2 2 2-2" stroke="#2c7a5d" stroke-width=".9" fill="none"/></pattern>
    <filter id="gray"><feColorMatrix type="saturate" values="0"/><feComponentTransfer><feFuncR type="linear" slope="1.08"/><feFuncG type="linear" slope="1.08"/><feFuncB type="linear" slope="1.08"/></feComponentTransfer></filter>
  </defs>`);
  // paper and sheet border (rounded, heavy, like the plotted sheets)
  o.push(`<rect x="0" y="0" width="${SW}" height="${SH}" fill="#fff"/>`);
  o.push(`<g clip-path="url(#cpDraw)">`);
  const aerialOn = LAYER_ON.aerial && !s.sample;
  const ghostOn = LAYER_ON.ghost && !aerialOn && !s.sample;
  if(aerialOn || ghostOn){
    // a shared link opens straight on the sheet, so a small picture comes first and the full one takes its place
    const src=reviewSheetImage(s,"aerial",sheetAerialURL(s))||(s._shared?reviewSheetImage(s,"aerialFirst",sheetAerialURL(s,360)):null);if(src)o.push(aerialOn ? `<image data-basemap="aerial" href="${esc(src)}" x="${DX}" y="${DY}" width="${DW}" height="${DH}" preserveAspectRatio="none" opacity=".62"/>`
      : `<image data-basemap="ghost" href="${esc(src)}" x="${DX}" y="${DY}" width="${DW}" height="${DH}" preserveAspectRatio="none" opacity=".3" filter="url(#fGhost)"/>`); }
  const ink = "#111", halo = "#fff";
  // contours: light index-and-intermediate pattern like a plotted topo
  const t = L.terrain;
  if(LAYER_ON.contours && t && t.status==="ok"){
    const d=sheetContourPaths(s,t,T);
    o.push(`<g${fx("contours")}><path d="${d.minor}" stroke="${aerialOn?"#fff":"#8c8c8c"}" stroke-width=".55" fill="none" opacity="${aerialOn?.55:.9}"/>`);
    o.push(`<path d="${d.major}" stroke="${aerialOn?"#fff":"#555"}" stroke-width="1" fill="none" opacity="${aerialOn?.85:.95}"/></g>`);
    s._contourIv=d.iv;
  }
  // flood
  const f = L.flood;
  if(LAYER_ON.flood && f && f.status==="ok"){ o.push(`<g${fx("flood")}>`);
    for(const p of f.polys.filter(p=>p.sfha && !p.floodway)) o.push(`<path d="${pathOf(p.rings,T)}" fill="url(#hFlood)" fill-rule="evenodd" stroke="#2f6aa8" stroke-width="1" stroke-dasharray="10 3 2 3"/>`);
    for(const p of f.polys.filter(p=>p.floodway)) o.push(`<path d="${pathOf(p.rings,T)}" fill="url(#hWay)" fill-rule="evenodd" stroke="#173f6e" stroke-width="1"/>`);
    for(const p of f.polys.filter(p=>/0\.2/.test(p.zone||""))) o.push(`<path d="${pathOf(p.rings,T)}" fill="none" stroke="#2f6aa8" stroke-dasharray="3 3" stroke-width=".8"/>`);
    o.push(`</g>`); }
  const w = L.wet;
  if(LAYER_ON.wet && w && w.status==="ok"){ o.push(`<g${fx("wet")}>`); for(const p of w.polys) o.push(`<path d="${pathOf(p.rings,T)}" fill="url(#hWet)" fill-rule="evenodd" stroke="#2c7a5d" stroke-width=".9"/>`); o.push(`</g>`); }
  const rd = L.road;
  if(LAYER_ON.road && rd && rd.status==="ok" && rd.roads.length){ o.push(`<g${fx("road")}>`); for(const r of rd.roads) o.push(`<path d="${pathOf([r.path],T,false)}" fill="none" stroke="${aerialOn?"#f4d58d":"#8c99a3"}" stroke-width="1.1" stroke-dasharray="10 3" pointer-events="none"/>`); o.push(`</g>`); }
  const wa = L.water;
  if(LAYER_ON.water && wa && wa.status==="ok"){ o.push(`<g${fx("water")}>`); for(const i of wa.items){
    if(i.paths) o.push(`<path d="${pathOf(i.paths,T,false)}" fill="none" stroke="#2a86c0" stroke-width="1.6"/>`);
    if(i.rings) o.push(`<path d="${pathOf(i.rings,T)}" fill="#2a86c0" fill-opacity=".18" stroke="#2a86c0" stroke-width=".9"/>`); } o.push(`</g>`); }
  // the state line and the far side of it, named, so a border sheet never shows unexplained empty paper
  const ST = s.states;
  if(ST){ const pad = [x0-(x1-x0), y0-(y1-y0), x1+(x1-x0), y1+(y1-y0)], box = [[pad[0],pad[1]],[pad[2],pad[1]],[pad[2],pad[3]],[pad[0],pad[3]]];
    const tint = aerialOn ? "rgba(255,255,255,.28)" : "rgba(120,120,120,.10)";
    for(const n of ST.others) o.push(`<path d="${pathOf(n.rings,T)}" fill="${tint}" stroke="none" pointer-events="none"/>`);
    if(ST.mexico) o.push(`<path d="${pathOf([box, ...ST.txRings],T)}" fill="${tint}" fill-rule="evenodd" stroke="none" pointer-events="none"/>`);
    o.push(`<path d="${pathOf(ST.txRings,T)}" fill="none" stroke="${aerialOn?"#fff":"#333"}" stroke-width="1.8" stroke-dasharray="22 5 4 5 4 5" pointer-events="none"/>`);
    // where two neighbor states meet each other (a tri-state corner), draw that line too; edges shared with Texas are already drawn
    const near = (x,y) => x>=pad[0] && x<=pad[2] && y>=pad[1] && y<=pad[3], eps = Math.max(2, (x1-x0)/400), seg = [];
    for(const n of ST.others) for(const r of n.rings) for(let i=0;i<r.length;i++){ const A = r[i], B = r[(i+1)%r.length], mx = (A[0]+B[0])/2, my = (A[1]+B[1])/2;
      if(!near(mx,my)) continue; const dx = B[0]-A[0], dy = B[1]-A[1], d = Math.hypot(dx,dy) || 1, nx = -dy/d*eps, ny = dx/d*eps;
      if(inRings(mx+nx,my+ny,ST.txRings) || inRings(mx-nx,my-ny,ST.txRings)) continue;
      if(ST.others.filter(m=>m!==n).some(m=>inRings(mx+nx,my+ny,m.rings) || inRings(mx-nx,my-ny,m.rings))) seg.push(`M${T.X(A[0]).toFixed(1)} ${T.Y(A[1]).toFixed(1)}L${T.X(B[0]).toFixed(1)} ${T.Y(B[1]).toFixed(1)}`); }
    if(seg.length) o.push(`<path d="${seg.join("")}" fill="none" stroke="${aerialOn?"#fff":"#333"}" stroke-width="1.8" stroke-dasharray="22 5 4 5 4 5" pointer-events="none"/>`); }
  // neighbors, labeled from the appraisal roll like adjoiner callouts
  const A = L.adj;
  if(LAYER_ON.adj && A && A.status==="ok"){ o.push(`<g${fx("adj")}>`);
    for(const n of A.items) o.push(`<path class="adjp" data-oid="${esc(pieceId(n))}" d="${pathOf(n.rings,T)}" fill="rgba(255,255,255,0.001)" stroke="${aerialOn?"#f2f2f2":"#4a4a4a"}" stroke-width="1"/>`);
    o.push(sheetLabels(s, T, aerialOn));
    o.push(`</g>`); }
  const pw = L.power;
  if(LAYER_ON.power && pw && pw.status==="ok"){ o.push(`<g${fx("power")}>`); for(const l of pw.lines) o.push(`<path d="${pathOf(l.paths,T,false)}" fill="none" stroke="#b2600b" stroke-width="1.6" stroke-dasharray="16 4 3 4"/>`); o.push(`</g>`); }
  // tract: pale tint and a heavy boundary-weight line, as on the plotted sheets
  const probe = !!s.pin;
  if(probe){ o.push(`<path d="${pathOf(s.rings,T)}" fill="rgba(208,49,45,.05)" stroke="#921A1D" stroke-width="1.4" stroke-dasharray="5 4" pointer-events="none"/>`); const px = T.X(0), py = T.Y(0); o.push(`<path d="M${px-9} ${py}H${px+9}M${px} ${py-9}V${py+9}" stroke="#921A1D" stroke-width="1.6"/><circle cx="${px}" cy="${py}" r="3.2" fill="none" stroke="#921A1D" stroke-width="1.2"/>`); }
  if(!probe) o.push(`<path d="${pathOf(s.rings,T)}" fill="${aerialOn?"rgba(146,26,29,.16)":"rgba(208,49,45,.065)"}" fill-rule="evenodd" stroke="${aerialOn?"#fff":"#111"}" stroke-width="2.6" stroke-linejoin="round" class="tract"${target?' data-l="tract"':""}/>`);
  if(aerialOn && !probe) o.push(`<path d="${pathOf(s.rings,T)}" fill="none" stroke="#921A1D" stroke-width="1.2" pointer-events="none"/>`);
  if(s.added.length) for(const p of s.parcels) o.push(`<path class="adjp sel" data-oid="${esc(pieceId(p))}" d="${pathOf(p.ringsLL.map(r=>r.map(s.P.f)),T)}" fill="rgba(146,26,29,.001)" stroke="#921A1D" stroke-width=".9" stroke-dasharray="3 3" fill-rule="evenodd"/>`);
  { const [cx,cy] = interiorPoint(s.rings), lc = aerialOn ? "#fff" : ink, ls = aerialOn ? "#111" : halo;
  // lettered as on ASC's sheets: record lines first, then the acreage one step larger
  const rec = [], r = s.refs || {};
  if(!s.pin && !s.sample && !s.sketch && s.parcels && s.parcels.length === 1){ const p0 = s.parcels[0]; if(p0.owner){ const o = ownerTxt(p0.owner); rec.push(o.length > 40 ? o.slice(0,39)+"…" : o); } }
  if(r.lot || r.block) rec.push([r.lot&&"LOT "+r.lot, r.block&&"BLOCK "+r.block].filter(Boolean).join(", "));
  if(!s.pin && !s.sample && !s.sketch && s.parcels && s.parcels.length === 1){ const d = deedRef(s.parcels[0], s.county); if(d) rec.push(...splitRecord(d)); }
  const lbl = s.pin ? [["AREA READ AROUND YOUR PIN", LS.tractSub], [`${PIN_R}-FT RADIUS - NOT A PARCEL`, LS.rec]]
    : [...rec.map(t=>[t, LS.rec]), [`${acTxt(s.acres)} ACRES ±`, LS.tract, "d"], [`(${fmt(sig2(s.areaSqft),0)} SQ. FT. ±)`, LS.tractSub],
       [s.sample ? "SAMPLE TRACT" : s.sketch ? "SKETCHED OUTLINE" : s.added.length ? "APPRAISAL PARCELS (COMBINED)" : "APPRAISAL PARCEL" + (s.propId ? " " + s.propId : ""), LS.rec]];
  o.push(leroyBlock(T.X(cx), T.Y(cy), lbl, {ink:lc, halo:ls}).svg); }
  if(ST){ const lc = aerialOn ? "#fff" : "#333", ls = aerialOn ? "#111" : halo;
    // name each far side at the middle of its own ground; a narrow strip gets the name turned along it, and no name leaves the drawing
    const place = (name, pts) => { if(!pts.length) return;
      const xs = pts.map(p=>T.X(p[0])), ys = pts.map(p=>T.Y(p[1])), cx = xs.reduce((a,b)=>a+b)/xs.length, cy = ys.reduce((a,b)=>a+b)/ys.length;
      const lines = [[name==="MEXICO" ? "MEXICO" : "STATE OF " + name, LS.street, "d"], ["TEXAS RECORDS END AT THE STATE LINE", LS.rec]];
      const flat = leroyBlock(0, 0, lines, {ink:lc, halo:ls}), sw = Math.max(...xs)-Math.min(...xs), sh = Math.max(...ys)-Math.min(...ys);
      const rot = sw < flat.w && sh > sw ? -90 : 0;
      // a sliver too thin for two lines gets the name alone, small, so it stays on its own side of the line
      const thin = (rot ? sw : sh) < flat.h + 4, use = thin ? [[lines[0][0], LS.rec, "d"]] : lines, blk = thin ? leroyBlock(0, 0, use, {ink:lc, halo:ls}) : flat;
      const hw = (rot ? blk.h : blk.w)/2 + 6, hh = (rot ? blk.w : blk.h)/2 + 6;
      const x = Math.min(Math.max(cx, DX+hw), DX+DW-hw), y = Math.min(Math.max(cy, DY+hh), DY+DH-hh);
      o.push(leroyBlock(x, y, use, {rot, ink:lc, halo:ls}).svg); };
    // sample the frame on a grid, finer when a strip is too thin for the coarse one to land in
    const pick = test => { for(const g of [16, 64, 200]){ const pts = [];
        for(let i=1;i<g;i++) for(let k=1;k<g;k++){ const p = [x0+(x1-x0)*i/g, y0+(y1-y0)*k/g]; if(test(p)) pts.push(p); }
        if(pts.length) return pts; } return []; };
    for(const n of ST.others) place(n.name, pick(p=>inRings(p[0],p[1],n.rings)));
    if(ST.mexico) place("MEXICO", pick(p=>!inRings(p[0],p[1],ST.txRings) && !ST.others.some(n=>inRings(p[0],p[1],n.rings)))); }
  if(SKETCH && SKETCH.pts.length){ o.push(`<path d="${pathOf([SKETCH.pts],T,SKETCH.pts.length>2)}" fill="rgba(146,26,29,.12)" stroke="#921A1D" stroke-width="2" stroke-dasharray="6 3"/>`);
    for(const p of SKETCH.pts) o.push(`<circle cx="${T.X(p[0])}" cy="${T.Y(p[1])}" r="4" fill="#921A1D"/>`); }
  o.push(`<g transform="translate(${DX+DW/2} ${DY+DH/2}) rotate(-30)" font-family="${SF}" font-weight="600" text-anchor="middle" fill="${aerialOn?"#fff":"#921A1D"}" opacity="${aerialOn?.22:.09}" pointer-events="none"><text font-size="64" y="10" letter-spacing="10">PRELIMINARY</text></g>`);
  o.push(`<g pointer-events="none"><rect x="${DX+8}" y="${DY+8}" width="250" height="17" rx="2" fill="#fff" stroke="#921A1D" stroke-width=".8"/><text x="${DX+16}" y="${DY+20}" font-family="${SF}" font-size="8.6" font-weight="600" fill="#921A1D" letter-spacing=".6">PRELIMINARY PUBLIC-RECORD SCREEN · ${esc(today().toUpperCase())}</text></g>`);
  o.push(`</g>`);
  o.push(notesColumn(s, T));
  o.push(titleStrip(s));
  o.push(`<rect x="5" y="5" width="${SW-10}" height="${SH-10}" rx="16" fill="none" stroke="#111" stroke-width="2.2"/>`);
  if(target){ target.innerHTML = o.join("").replace(/id="([^"]+)"/g, 'id="hs-$1"').replace(/url\(#/g, "url(#hs-").replace(/href="#/g, 'href="#hs-'); return; }
  svg.innerHTML = `<title id="sheetTitle">Preliminary site screen sheet for ${esc(s.title||"site")}</title>` + o.join("");
  if(s.mapSelected&&s===current&&window.LotMap)LotMap.updateReadiness(s);
}
/* Adjoiner and road labels, plat style: owner, called acreage or lot/block, deed record; road name with right-of-way width.
   Labels that would collide or fall off the drawing are dropped rather than stacked. */
function sheetLabels(s, T, aerialOn){
  const o = [], boxes = [], L = s.layers, fill = aerialOn ? "#fff" : "#333", stroke = aerialOn ? "#111" : "#fff";
  const inDraw = (x,y,w,h) => x-w/2 > DX+6 && x+w/2 < DX+DW-6 && y-h/2 > DY+30 && y+h/2 < DY+DH-6;
  const free = (x,y,w,h) => !boxes.some(b => Math.abs(b[0]-x) < (b[2]+w)/2+3 && Math.abs(b[1]-y) < (b[3]+h)/2+2);
  { const [cx,cy] = interiorPoint(s.rings); boxes.push([T.X(cx), T.Y(cy), 170, 84]); }
  const block = (x, y, lines, rot) => o.push(leroyBlock(x, y, lines, {rot, ink:fill, halo:stroke}).svg);
  const boxOf = lines => { const b = leroyBlock(0, 0, lines); return [b.w + 6, b.h + 5]; };
  // adjoiners: only parcels that share a boundary line with the tract
  const A = L.adj;
  if(LAYER_ON.adj && A && A.status==="ok" && !s.pin && !s.sample){
    const named = new Set(); // a record in several pieces is labeled once, on its longest shared line
    for(const n of adjoinersOf(s).filter(n=>{ if(!n.piece) return true; const k = String(n.oid); return !named.has(k) && named.add(k); }).slice(0,12)){ const lines = recordLines(n, s.county).flatMap(splitRecord).map(l=>[l.length > 34 ? l.slice(0,33)+"…" : l, LS.rec]); if(!lines.length) continue;
      const [w, h] = boxOf(lines);
      const [mx,my,ux,uy] = n.adjMid, eps = 3, nrm = inRings(mx - uy*eps, my + ux*eps, n.rings) ? [-uy, ux] : [uy, -ux];
      let placed = false;
      for(const k of [1, 1.7, 2.5]){ const off = (Math.abs(nrm[0])*w/2 + Math.abs(nrm[1])*h/2 + 8)*k/T.k, x = mx + nrm[0]*off, y = my + nrm[1]*off, X = T.X(x), Y = T.Y(y);
        if(inRings(x, y, n.rings) && !inTract(s, x, y) && inDraw(X, Y, w, h) && free(X, Y, w, h)){ boxes.push([X, Y, w, h]); block(X, Y, lines); placed = true; break; } }
      if(!placed){ const [cx,cy] = interiorPoint(n.rings), X = T.X(cx), Y = T.Y(cy); if(!inTract(s, cx, cy) && inDraw(X, Y, w, h) && free(X, Y, w, h)){ boxes.push([X, Y, w, h]); block(X, Y, lines); } } } }
  // roads: one label per named road, on its centerline near the tract, with R.O.W. width when known
  const rd = L.road; s._roadLabels = [];
  if(LAYER_ON.road && rd && rd.status==="ok" && rd.roads.length && !s.sample){
    const [cx,cy] = centroid(s.rings), best = new Map();
    for(const r of rd.roads){ if(!r.name) continue; const p = r.path;
      for(let i=0;i<p.length-1;i++){ const x = (p[i][0]+p[i+1][0])/2, y = (p[i][1]+p[i+1][1])/2, d = Math.hypot(x-cx, y-cy), seg = Math.hypot(p[i+1][0]-p[i][0], p[i+1][1]-p[i][1]);
        if(seg*T.k < 30 || !inDraw(T.X(x), T.Y(y), 10, 10)) continue; const k = r.name.toUpperCase(), cur = best.get(k);
        if(!cur || d < cur.d) best.set(k, {name:k, d, x, y, ux:(p[i+1][0]-p[i][0])/seg, uy:(p[i+1][1]-p[i][1])/seg}); } }
    const ringsList = [s.rings, ...(A && A.status==="ok" ? A.items.map(n=>n.rings) : [])];
    for(const c of [...best.values()].sort((a,b)=>a.d-b.d).slice(0,6)){
      let w = null, src = null;
      for(const r of (s._rowRec||[])) for(let i=0;i<r.path.length-1;i++) if(segDist(c.x, c.y, r.path[i], r.path[i+1]) < 60){ w = r.w; src = "TxDOT"; break; }
      if(!w){ w = scaledRow(c.x, c.y, c.ux, c.uy, ringsList); if(w) src = "scaled"; }
      const lines = [[c.name, LS.street, "d"], w ? [src === "TxDOT" ? `(${w}' R.O.W. PER TXDOT)` : `(±${w}' R.O.W. SCALED)`, LS.row] : null].filter(Boolean);
      let ang = Math.atan2(-c.uy, c.ux)*180/Math.PI; if(ang > 90) ang -= 180; if(ang < -90) ang += 180;
      const [tw, th] = boxOf(lines), X = T.X(c.x), Y = T.Y(c.y);
      const bw = Math.abs(Math.cos(ang*Math.PI/180))*tw + Math.abs(Math.sin(ang*Math.PI/180))*th, bh = Math.abs(Math.sin(ang*Math.PI/180))*tw + Math.abs(Math.cos(ang*Math.PI/180))*th;
      if(!inDraw(X, Y, bw, bh) || !free(X, Y, bw, bh)) continue;
      boxes.push([X, Y, bw, bh]); block(X, Y, lines, ang); s._roadLabels.push({name:c.name, row_ft:w, row_src:src}); } }
  return o.join(""); }
function notesColumn(s, T){
  const o = [], L = s.layers, f = L.flood, t = L.terrain, w = L.wet, wa = L.water, so = L.soils, pw = L.power, j = L.juris;
  // vicinity map, north arrow and graphic scale at the top right, as on the plotted sheets
  const vx = NX+150, vy = DY+4, vw = NW-152, vh = 112;
  o.push(`<rect x="${vx}" y="${vy}" width="${vw}" height="${vh}" fill="#f4f4f4" stroke="#111" stroke-width=".8"/>`);
  o.push(`<g clip-path="url(#cpVic)">`);
  const half = Math.max(5200, Math.sqrt(s.areaSqft)*7), hy = half*vh/vw;
  if(!s.sample){ const a = s.P.i([-half,-hy]), b = s.P.i([half,hy]);
    const url = CONFIG.vicinity + "?" + qs({bbox:[a[0],a[1],b[0],b[1]].join(","), bboxSR:4326, imageSR:4326, size:degSize(a,b,Math.round(Math.max(vw,vh)*3)).join(","), format:"png", f:"image"});
    const src=reviewSheetImage(s,"vicinity",url);if(src)o.push(`<image href="${esc(src)}" x="${vx}" y="${vy}" width="${vw}" height="${vh}" preserveAspectRatio="none" filter="url(#gray)"/>`); }
  else for(let i=1;i<6;i++) o.push(`<path d="M${vx} ${vy+i*vh/6+((i*37)%11)}L${vx+vw} ${vy+i*vh/6-((i*23)%9)}M${vx+i*vw/6} ${vy}L${vx+i*vw/6+((i*13)%7)} ${vy+vh}" stroke="#c9c9c9" stroke-width="${i===3?2:.8}"/>`);
  const vk = vw/(2*half), VX = x=>vx+vw/2+x*vk, VY = y=>vy+vh/2-y*vk;
  const vr = s.rings.map(r=>r.map((p,i)=>(i?"L":"M")+VX(p[0]).toFixed(1)+" "+VY(p[1]).toFixed(1)).join("")+"Z").join("");
  o.push(`<path d="${vr}" fill="#111" stroke="#111" stroke-width="1"/><circle cx="${VX(0)}" cy="${VY(0)}" r="7" fill="none" stroke="#111" stroke-width="1"/>`);
  o.push(`<text x="${VX(0)+10}" y="${VY(0)-8}" font-family="${SF}" font-size="11" font-weight="600" fill="#111" paint-order="stroke" stroke="#fff" stroke-width="3">SITE</text></g>`);
  o.push(`<text x="${vx+vw/2}" y="${vy+vh+11}" font-family="${SF}" font-size="8" text-anchor="middle" fill="#111" text-decoration="underline">VICINITY MAP</text><text x="${vx+vw/2}" y="${vy+vh+20}" font-family="${SF}" font-size="7" text-anchor="middle" fill="#111">NOT TO SCALE</text>`);
  const ax = vx+vw/2, ay = vy+vh+30;
  o.push(`<g transform="translate(${ax} ${ay})"><text y="7" text-anchor="middle" font-family="${SF}" font-size="11" font-weight="600" fill="#111">N</text><path d="M0 11L4 40 0 36 -4 40Z" fill="#111"/><line x1="0" y1="36" x2="0" y2="58" stroke="#111" stroke-width=".8"/><circle cy="44" r="4.5" fill="none" stroke="#111" stroke-width=".8"/></g>`);
  const [fx0,,fx1] = s.frame, sb = niceStep((fx1-fx0)/2.6), sbw = sb*T.k, sx = ax - sbw/2, sy = ay + 72;
  if(sbw < vw+20){ o.push(`<g font-family="${SF}" font-size="7" fill="#111"><rect x="${sx}" y="${sy}" width="${sbw/4}" height="4" fill="#111"/><rect x="${sx+sbw/4}" y="${sy}" width="${sbw/4}" height="4" fill="#fff" stroke="#111" stroke-width=".6"/><rect x="${sx+sbw/2}" y="${sy}" width="${sbw/2}" height="4" fill="#111"/>
    <text x="${sx}" y="${sy-3}" text-anchor="middle">0</text><text x="${sx+sbw/2}" y="${sy-3}" text-anchor="middle">${fmt(sb/2,0)}</text><text x="${sx+sbw}" y="${sy-3}" text-anchor="middle">${fmt(sb,0)}</text><text x="${sx+sbw+textW(fmt(sb,0),7)/2+3}" y="${sy-3}">Feet</text>
    <text x="${ax}" y="${sy+14}" text-anchor="middle">GRAPHIC SCALE (APPROX.)</text></g>`); }
  // text blocks. The vicinity map, north arrow and scale bar are a reserved zone: lines beside it wrap short, measured
  // against the real font, and the whole column shrinks a step at a time until it fits above the sheet footer.
  const scaleOn = sbw < vw+20, zoneL = Math.min(vx, scaleOn ? sx : vx) - 6, zoneB = (scaleOn ? sy + 18 : ay + 62) + 3;
  const tb0 = o.length;
  for(const K of [1, .94, .88, .82, .76, .7]){
  o.length = tb0; let over = false, legEnd = 0;
  let y = DY + 8, colX = NX, colW = NW;
  const LH = 9.4*K, FS = 7.3*K;
  const head = h => { if(y - 8*K < zoneB && colX < zoneL) y = Math.max(y, zoneB + 8*K); o.push(`<text x="${colX}" y="${y}" font-family="${SF}" font-size="${8*K}" font-weight="600" fill="#111" text-decoration="underline">${esc(h)}</text>`); y += 11*K; };
  const avail = ind => ((y - FS < zoneB && colX < zoneL) ? Math.min(colW, zoneL - colX) : colW) - ind - (s.mapSelected?9:0);
  const para = (txt, ind=0) => { let line = "";
    const flush = () => { const length=s.mapSelected && line ? ` textLength="${Math.max(1,Math.min(textW(line,FS),avail(ind))).toFixed(1)}" lengthAdjust="spacingAndGlyphs"`:""; o.push(`<text x="${colX+ind}" y="${y}" font-family="${SF}" font-size="${FS}" fill="#1a1a1a"${length}>${esc(line)}</text>`); y += LH; line = ""; };
    for(const w of String(txt).split(/\s+/).filter(Boolean)){ const tl = line ? line + " " + w : w; if(line && textW(tl, FS) > avail(ind)) { flush(); line = w; } else line = tl; }
    if(line) flush(); };
  const num = (k, txt) => { o.push(`<text x="${colX}" y="${y}" font-family="${SF}" font-size="${FS}" fill="#1a1a1a">${k}.</text>`); para(txt, 10*K); y += 2.5*K; };
  const widen = () => {};
  head("RECORD INFORMATION (APPRAISAL ROLL)");
  if(s.sample) para("Illustrative sample tract. Shapes, figures and record data are examples only.");
  else if(s.pin) para(`No appraisal parcel was found at the pin (${s.center.lat.toFixed(6)}, ${s.center.lng.toFixed(6)}). Layers were read for a ${PIN_R}-ft radius around it. This is not a tract.`);
  else if(s.sketch) para(s.parent ? `Outline sketched on the Site Screen page, part of appraisal parcel ${s.parent.propId||""} (${acTxt(s.parent.acres)} ac drawn). No record is attached to the outline itself.` : "Outline sketched on the Site Screen page. No appraisal record is attached to it.");
  else if(s.parcels?.length>1){ para(`Combined screen of ${s.parcels.length} appraisal parcels. Individual appraisal IDs, situs addresses, descriptions and mapped acreage are in the accompanying parcel register.`); if(s.counties?.length>1)para("Counties: "+s.counties.join(" / ")); if(!s.mapSelected)for(const p of s.parcels.slice(0,Math.min(3,s.parcels.length))) para([p.propId||p.oid,p.situs||"No situs address",p.legal||"Legal not listed"].join(" · ")); }
  else { para(s.legal ? String(s.legal) : "No legal description on the appraisal roll for this parcel.");
    y += 2; para([s.propId && "Appraisal ID " + s.propId, s.county && titleCase(s.county) + " County", s.taxYear && "Tax year " + s.taxYear].filter(Boolean).join(" · ")); if(s.mapSelected && s.parcels?.[0]?.pieces) para(pieceNote(s.parcels[0]) + ". This sheet covers this piece only."); }
  if(!s.sample && !s.pin){ const a = acreage(s); y += 2; para("ACREAGE BY SOURCE: " + a.rows.map(([l,v])=>`${l} ${acTxt(v)} ac`).join("; ") + "; county appraisal record not read."); if(a.gap){ y += 1; para("NOTE: " + a.gap); } }
  y += 6; widen();
  head("SOURCES AND DATES"); widen();
  const lid = t && t.grid && t.grid.lidar;
  const gn = [
    "This is not a boundary survey and should not be used as such.",
    "Prepared from public data on " + today() + ". No field work; nothing shown was located on the ground.",
    "Tract lines: county appraisal mapping (TxGIO StratMap), drawn for tax purposes. They can be off by tens of feet. A boundary survey sets the lines.",
    t && t.status==="ok" ? `Contours: USGS 3DEP ${t.grid.standIn?"10 m national elevation":s.mapSelected?"public elevation grid":"public lidar"}${lid&&lid.project&&!s.sample?` (${lid.project}${lid.end?", "+yrs(lid.start,lid.end):""})`:""}, ${s._contourIv||"–"}-ft interval, approximate.` : t && t.status==="wait" ? (s._drafting ? "" : "Contours: public lidar was still loading when this sheet was drawn.") : "Contours: public lidar was not available for this sheet.",
    "Positions: WGS 84 from public map services. No survey datum or coordinate system is established.",
    "Transmission lines: HIFLD public dataset (last edited 2023). Proximity only; says nothing about capacity or service."];
  if(s.mapSelected&&!s._drafting&&["wait","fail"].includes(s._reviewImages?.get("aerial")?.state)){ if(s._reviewImages.get("aerial").state==="fail") gn.splice(2,0,"Aerial imagery was not available when this sheet was drawn; mapped linework is shown without it."); else if(s._reviewImages.get("aerialFirst")?.state!=="ok") gn.splice(2,0,"Aerial imagery is still loading."); }
  gn.filter(Boolean).forEach(g=>{ para(g); y += 1.5*K; widen(); });
  y += 4; widen();
  head("FLOOD (FEMA)");
  if(f && f.status==="ok"){ const pin = f.shareSFHA, zones = f.zonesOnTract.length ? f.zonesOnTract.join(", ") : "not established";
    para(`FEMA National Flood Hazard Layer${f.panel&&!s.sample?`, study ${f.panel}`:""}, read ${today()}. ${floodFinding(f)}. Zones touching the screened area: ${zones}.${f.shareFloodway>0.005?` About ${fmt(f.shareFloodway*100,0)}% is mapped floodway.`:""} Shares are approximate; unmapped and undetermined areas are not cleared.`); for(const x of floodFlags(f, s)) para(x); }
  else para(f && f.status==="none" ? "FEMA has no flood map for this area. Unmapped is not the same as outside the floodplain." : f && f.status==="fail" ? "The FEMA service did not answer, so flood is not shown on this sheet." : s._drafting ? "" : "FEMA flood data was still loading when this sheet was drawn.");
  y += 6; widen();
  head("SITE DATA (APPROXIMATE, PUBLIC SOURCES)");
  const sd = [];
  if(t && t.status==="ok") sd.push(`Ground about ${fmt(t.min,0)} to ${fmt(t.max,0)} ft (${fmt(t.relief,0)} ft relief), average slope about ${fmt(t.meanSlope,1)}%${t.fallDir?`, falling generally ${t.fallDir}`:""}.`);
  if(w && w.status==="ok") sd.push(wetPositive(w) ? `About ${wetPercent(w)} mapped as NWI wetland or water. Not a delineation.` : "No NWI wetland mapped on the tract.");
  if(wa && wa.status==="ok") sd.push(waterText(wa) + ".");
  if(so && so.status==="ok" && so.units.length) sd.push(`Main soil: ${so.units[0].name.split(",")[0]} (~${fmt(so.units[0].share*100,0)}%, hydrologic group ${so.units[0].hyd||"n/a"}).`);
  if(pw && pw.status==="ok") sd.push(pw.nearest ? lineDistText(pw.nearest.d) + "." : `No transmission line mapped within ${s.powerMi||CONFIG.powerRadiusMi} mi.`);
  const rd = L.road; if(rd && rd.status==="ok") sd.push(roadText(rd) + ".");
  if(j && j.status==="ok") sd.push((s.mapSelected?"At the screen reference point: ":"")+(j.text ? j.text : j.name ? `Inside mapped city limits of ${titleCase(j.name)}. Not a zoning finding.` : "Outside mapped city limits; an ETJ may still apply."));
  if(!s.sample){ const miss = STEPS.filter(([k])=>k!=="parcel" && L[k] && L[k].status==="fail").map(x=>x[1]), wait = STEPS.filter(([k])=>k!=="parcel" && (!L[k] || L[k].status==="wait")).map(x=>x[1]);
    if(miss.length) sd.push(`Not available when drawn: ${miss.join(", ")}. Nothing was assumed for these.`); if(wait.length && !s._drafting) sd.push(`Still loading when drawn: ${wait.join(", ")}.`); }
  sd.forEach(x=>{ o.push(`<text x="${colX}" y="${y}" font-family="${SF}" font-size="${FS}" fill="#1a1a1a">•</text>`); para(x, 8); y += 1; widen(); });
  // legend and abbreviations share the last band, two columns
  y += 6; const ly0 = y; colW = 138;
  head("LEGEND");
  const leg = [["tract","SCREENED TRACT"],["adj","NEIGHBOR APPRAISAL PARCEL"],["flood","FEMA 1% ANNUAL-CHANCE"],["way","MAPPED FLOODWAY"],["wet","NWI WETLAND OR WATER"],["stream","MAPPED STREAM"],["major","LIDAR CONTOUR"],["power","TRANSMISSION (HIFLD)"]];
  for(const [k,l] of leg){ if(y > SH-40){ over = true; break; } const sx = colX, yy = y-3;
    o.push(k==="tract"?`<rect x="${sx}" y="${yy-4}" width="16" height="7" fill="rgba(208,49,45,.065)" stroke="#111" stroke-width="1.6"/>`:k==="adj"?`<line x1="${sx}" y1="${yy}" x2="${sx+16}" y2="${yy}" stroke="#4a4a4a" stroke-width="1"/>`:k==="flood"?`<rect x="${sx}" y="${yy-4}" width="16" height="7" fill="url(#hFlood)" stroke="#2f6aa8" stroke-width=".8"/>`:k==="way"?`<rect x="${sx}" y="${yy-4}" width="16" height="7" fill="url(#hWay)" stroke="#173f6e" stroke-width=".8"/>`:k==="wet"?`<rect x="${sx}" y="${yy-4}" width="16" height="7" fill="url(#hWet)" stroke="#2c7a5d" stroke-width=".8"/>`:k==="stream"?`<line x1="${sx}" y1="${yy}" x2="${sx+16}" y2="${yy}" stroke="#2a86c0" stroke-width="1.6"/>`:k==="major"?`<line x1="${sx}" y1="${yy}" x2="${sx+16}" y2="${yy}" stroke="#555" stroke-width="1"/>`:`<line x1="${sx}" y1="${yy}" x2="${sx+16}" y2="${yy}" stroke="#b2600b" stroke-width="1.6" stroke-dasharray="7 2 2 2"/>`);
    o.push(`<text x="${sx+20}" y="${y}" font-family="${SF}" font-size="6.6" fill="#1a1a1a">= ${l}</text>`); y += 9.5; }
  legEnd = y; y = ly0; colX = NX + 140; colW = 134;
  head("ABBREVIATIONS");
  for(const a of ["AC = ACRES","SQ. FT. = SQUARE FEET","NFHL = NATIONAL FLOOD HAZARD LAYER","NWI = NATIONAL WETLANDS INVENTORY","3DEP = USGS 3D ELEVATION PROGRAM","HIFLD = HOMELAND INFRASTRUCTURE FOUNDATION-LEVEL DATA","ETJ = EXTRATERRITORIAL JURISDICTION","± = APPROXIMATE"]){ if(y > SH-40){ over = true; break; } para(a); y += .8; }
  if(!over && Math.max(y, legEnd) <= SH - 30) break;
  }
  const src = s.sample ? "Illustrative sample." : "Sources: TxGIO, FEMA NFHL, USFWS NWI, USDA NRCS SSURGO, USGS 3DEP, HIFLD, Esri.";
  o.push(`<text x="${NX}" y="${SH-24}" font-family="${SF}" font-size="6.4" fill="#444">${esc(src)}</text>`);
  o.push(`<text x="${NX}" y="${SH-14}" font-family="${SF}" font-size="6.4" fill="#444">txasc · site screen · ${esc(screenNo(s))}</text><text x="${TX-8}" y="${SH-14}" text-anchor="end" font-family="${SF}" font-size="7" fill="#111">© ADAMS SURVEYING COMPANY ${new Date().getFullYear()}</text>`);
  return o.join("");
}
function titleStrip(s){
  const o = [], cx = TX + TW/2;
  o.push(`<line x1="${TX}" y1="5" x2="${TX}" y2="${SH-5}" stroke="#111" stroke-width="1.4"/>`);
  o.push(`<image href="${BASE}img/sheet-logo.png" x="${cx-39}" y="20" width="78" height="${(78*950/510).toFixed(1)}"/>`);
  o.push(`<line x1="${TX}" y1="186" x2="${SW-5}" y2="186" stroke="#111" stroke-width="1.2"/>`);
  ["TBPELS Firm No. 10177500","Ph: (469) 317-0250","www.txasc.com","surveytx@txasc.com"].forEach((l,i)=>o.push(`<text x="${cx}" y="${204+i*12}" text-anchor="middle" font-family="${SF}" font-size="${i===0?6.1:7}" fill="#111">${esc(l)}</text>`));
  o.push(`<line x1="${TX}" y1="258" x2="${SW-5}" y2="258" stroke="#111" stroke-width="1.2"/>`);
  const tl = sheetTitleLines(s), mid = 258 + (606-258)/2;
  o.push(`<g transform="translate(${cx} ${mid}) rotate(-90)" font-family="${SF}" text-anchor="middle" fill="#111">${tl.map((l,i)=>`<text y="${(i-(tl.length-1)/2)*14+4}" font-size="${i===0?11:10}" font-weight="${i===0?600:400}">${esc(l)}</text>`).join("")}</g>`);
  o.push(`<line x1="${TX}" y1="606" x2="${SW-5}" y2="606" stroke="#111" stroke-width="1.2"/>`);
  const rows = [["DRAWN BY","AUTO"],["CHECKED BY","NONE"],["DATE",mdY()]];
  rows.forEach(([k,v],i)=>{ const yy = 606 + i*13; o.push(`<line x1="${TX}" y1="${yy+13}" x2="${SW-5}" y2="${yy+13}" stroke="#111" stroke-width=".6"/><text x="${TX+5}" y="${yy+9.5}" font-family="${SF}" font-size="6.6" fill="#111">${k}</text><text x="${SW-9}" y="${yy+9.5}" text-anchor="end" font-family="${SF}" font-size="6.6" fill="#111">${v}</text>`); });
  o.push(`<line x1="${TX+52}" y1="606" x2="${TX+52}" y2="632" stroke="#111" stroke-width=".6"/>`);
  o.push(`<text x="${cx}" y="700" text-anchor="middle" font-family="${SF}" font-size="12.5" font-weight="700" fill="#d0312d" letter-spacing=".5">PRELIMINARY</text>`);
  o.push(`<line x1="${TX}" y1="760" x2="${SW-5}" y2="760" stroke="#111" stroke-width="1.2"/>`);
  o.push(`<text x="${cx}" y="774" text-anchor="middle" font-family="${SF}" font-size="7.6" fill="#111">SHEET 1 OF 1</text><text x="${cx}" y="787" text-anchor="middle" font-family="${SF}" font-size="7" fill="#111">SCREEN No. ${esc(screenNo(s))}</text>`);
  return o.join("");
}

/* ===== Terrain model (canvas, lazy) ===== */
let MODEL = {yaw:-0.7, pitch:0.85, drag:null, raf:0, auto:true};
function drawModel(){
  const s = current, cv = $("#model"); if(!cv || !s) return; const ctx = cv.getContext("2d"), W = cv.width, H = cv.height;
  const warm = !!s.mapSelected; // the map page: warm backdrop, no cell lines, elevation range on the drawing
  if(warm){ const bg = ctx.createRadialGradient(W/2,H*.45,H*.1,W/2,H*.5,W*.62); bg.addColorStop(0,"#2b231a"); bg.addColorStop(1,"#14110d"); ctx.fillStyle = bg; } else ctx.fillStyle = "#0E1F2D";
  ctx.fillRect(0,0,W,H);
  const t = s.layers.terrain;
  if(!t || t.status!=="ok"){ ctx.fillStyle="#a9bdc8"; ctx.font="16px IBM Plex Sans, sans-serif"; ctx.textAlign="center"; ctx.fillText(t && t.status==="wait" ? "Loading USGS elevation…" : "Elevation is not available for this site, so the terrain model cannot be drawn.", W/2, H/2); $("#modelCap").textContent=""; return; }
  const g = t.grid, ex = 3, span = Math.max(g.nx*g.dx, g.ny*g.dy), sc = Math.min(W,H)*0.78/span;
  const cy0 = Math.cos(MODEL.yaw), sy0 = Math.sin(MODEL.yaw), cp = Math.cos(MODEL.pitch), sp = Math.sin(MODEL.pitch);
  const zmid = (t.min+t.max)/2, cx = g.x0 + g.nx*g.dx/2, cyy = g.ytop - g.ny*g.dy/2;
  const pr = (x,y,z) => { const X = x-cx, Y = y-cyy, Z = (z-zmid)*ex; const xr = X*cy0 - Y*sy0, yr = X*sy0 + Y*cy0; return [W/2 + xr*sc, H*0.56 - (yr*sp + Z*cp)*sc, -(yr*cp - Z*sp)]; };
  const step = Math.max(1, Math.round(Math.max(g.nx,g.ny)/80)), quads = [];
  const fl = s.layers.flood && s.layers.flood.status==="ok" ? s.layers.flood.polys.filter(p=>p.sfha) : [];
  const key = step + ":" + fl.length + ":" + s.rings.length + ":" + s.acres.toFixed(3);
  if(!s._mq || s._mq.key !== key){ const meta = [];
    for(let j=0;j<g.ny-step;j+=step) for(let i=0;i<g.nx-step;i+=step){
      const z = [g.z[j*g.nx+i], g.z[j*g.nx+i+step], g.z[(j+step)*g.nx+i+step], g.z[(j+step)*g.nx+i]]; if(z.some(isNaN)) continue;
      const xs = [g.x0+(i+.5)*g.dx, g.x0+(i+step+.5)*g.dx], ys = [g.ytop-(j+.5)*g.dy, g.ytop-(j+step+.5)*g.dy], mx = (xs[0]+xs[1])/2, my = (ys[0]+ys[1])/2;
      const dzx = (z[1]-z[0]+z[2]-z[3])/(2*step*g.dx), dzy = (z[0]-z[3]+z[1]-z[2])/(2*step*g.dy);
      const shade = Math.max(0.5, Math.min(1.1, 0.86 - (dzx*0.7 - dzy*0.55)*ex*2.2));
      meta.push({z, xs, ys, shade, inT:inTract(s,mx,my), inF:fl.some(p=>inRings(mx,my,p.rings)), zr:((z[0]+z[2])/2 - t.min)/(t.relief||1)}); }
    s._mq = {key, meta}; }
  for(const m of s._mq.meta){ const {z,xs,ys} = m;
    const P = [pr(xs[0],ys[0],z[0]), pr(xs[1],ys[0],z[1]), pr(xs[1],ys[1],z[2]), pr(xs[0],ys[1],z[3])];
    quads.push({P, d:(P[0][2]+P[2][2])/2, shade:m.shade, inT:m.inT, inF:m.inF, zr:m.zr}); }
  quads.sort((a,b)=>a.d-b.d);
  for(const q of quads){ ctx.beginPath(); ctx.moveTo(q.P[0][0],q.P[0][1]); for(let k=1;k<4;k++) ctx.lineTo(q.P[k][0],q.P[k][1]); ctx.closePath();
    const base = q.inF ? (q.inT ? [150,182,214] : [92,124,160]) : q.inT ? [226,212,192] : warm ? [134,124,110] : [128,146,156], hi = q.inT ? [168,120,90] : warm ? [104,92,78] : [96,114,126], m = q.zr*0.3;
    const col = base.map((c,k)=>Math.round((c*(1-m)+hi[k]*m)*q.shade)); ctx.fillStyle = `rgb(${col})`; ctx.fill(); ctx.strokeStyle = warm ? ctx.fillStyle : "rgba(14,31,45,.12)"; ctx.lineWidth = warm ? .8 : .5; ctx.stroke(); }
  // tract outline draped
  ctx.strokeStyle = "#ff5a5f"; ctx.lineWidth = 2.5; ctx.beginPath();
  for(const r of s.rings){ r.forEach((p,i)=>{ const z = gridAt(g,p[0],p[1]); const q = pr(p[0],p[1],isNaN(z)?t.min:z+0.5); i?ctx.lineTo(q[0],q[1]):ctx.moveTo(q[0],q[1]); }); ctx.closePath(); }
  ctx.stroke();
  if(warm){ ctx.textAlign = "left"; ctx.font = "600 17px Inter, sans-serif"; ctx.fillStyle = "#f1d49e"; ctx.fillText(`${fmt(t.min,0)} to ${fmt(t.max,0)} ft · about ${fmt(t.relief,0)} ft of relief`, 22, 36); }
  $("#modelCap").textContent = `${s.mapSelected?"Public elevation grid (USGS 3DEP)":"Public lidar surface (USGS 3DEP)"}, vertically exaggerated 3×, ~${t.cellFt} ft cells${s.layers.flood&&s.layers.flood.status==="ok"&&s.layers.flood.shareSFHA>0.005?"; blue = FEMA-mapped floodplain (approx.)":""}. Drag to turn. Approximate. Not a design topo.`;
}
let reviewModelFrame=0,lastReviewModelFrame=0;
function pauseReviewModel(){MODEL.auto=false;cancelAnimationFrame(MODEL.raf);cancelAnimationFrame(reviewModelFrame);reviewModelFrame=0;const b=$("#lotModelRotate");if(b){b.setAttribute("aria-pressed","false");b.textContent="Rotate"}}
function requestReviewModel(){if(reviewModelFrame)return;reviewModelFrame=requestAnimationFrame(()=>{reviewModelFrame=0;if(VIEW==="model"&&document.body.classList.contains("lot-report")&&!document.hidden)drawModel()})}
function modelLoop(now=performance.now()){if(VIEW!=="model")return;if(window.LotMap){if(!MODEL.auto||document.hidden||!document.body.classList.contains("lot-report")){pauseReviewModel();return}if(now-lastReviewModelFrame>=42){lastReviewModelFrame=now;if(!MODEL.drag)MODEL.yaw+=.008;drawModel()}MODEL.raf=requestAnimationFrame(modelLoop);return}if(MODEL.auto&&!MODEL.drag)MODEL.yaw+=.0035;drawModel();MODEL.raf=requestAnimationFrame(modelLoop)}
function initModelInput(){ const cv = $("#model");
  cv.addEventListener("pointerdown", e=>{ MODEL.drag=[e.clientX,e.clientY,MODEL.yaw,MODEL.pitch]; MODEL.auto=false; if(window.LotMap)pauseReviewModel(); cv.setPointerCapture(e.pointerId); });
  cv.addEventListener("pointermove", e=>{ if(!MODEL.drag) return; MODEL.yaw = MODEL.drag[2] + (e.clientX-MODEL.drag[0])*0.008; MODEL.pitch = Math.max(0.35, Math.min(1.35, MODEL.drag[3] + (e.clientY-MODEL.drag[1])*0.006)); if(window.LotMap)requestReviewModel(); });
  cv.addEventListener("pointerup", ()=>{ MODEL.drag=null; }); cv.addEventListener("pointercancel",()=>{MODEL.drag=null});if(window.LotMap){const b=$("#lotModelRotate");b?.addEventListener("click",()=>{if(MODEL.auto){pauseReviewModel();return}MODEL.auto=true;b.setAttribute("aria-pressed","true");b.textContent="Pause";lastReviewModelFrame=0;MODEL.raf=requestAnimationFrame(modelLoop)});document.addEventListener("visibilitychange",()=>{if(document.hidden)pauseReviewModel()})} }

/* ===== Brief ===== */
const SURVEYS = {
  alta:{name:"ALTA/NSPS Land Title Survey", key:"alta"},
  boundary:{name:"Boundary survey", key:"boundary"},
  topo:{name:"Topographic survey", key:"topo"},
  staking:{name:"Construction staking and control", key:"construction"},
  none:{name:"Compare first, survey when the site moves forward", key:"unsure"}
};
const addName = v => { const n = v.name.replace(/^[A-Z][a-z]/, m=>m.toLowerCase()); return (/^[aeiou]/i.test(n) ? "an " : "a ") + esc(n); };
function recommend(s){
  const big = s.acres >= 40, type = TYPE || (s.sample ? s.type : null), commercial = ["ind","dc","mf","retail"].includes(type), notes = [];
  let pri = null, add = null, why = "";
  if(STAGE==="early"){ pri = SURVEYS.none; why = "The public record is enough to compare sites."; add = commercial || big ? SURVEYS.alta : SURVEYS.boundary; }
  else if(STAGE==="option"){ pri = commercial || (big && type!=="land") ? SURVEYS.alta : SURVEYS.boundary; add = SURVEYS.topo;
    why = pri===SURVEYS.alta ? "Buyer, lender and title want the boundary, improvements and easements on one drawing before money goes hard." : "Set the lines and corners before money goes hard."; }
  else if(STAGE==="design"){ pri = SURVEYS.topo; add = SURVEYS.boundary; why = "Your engineer designs to surveyed ground, not public lidar."; }
  else if(STAGE==="sell"){ pri = commercial ? SURVEYS.alta : SURVEYS.boundary; add = null; why = "A current survey in the listing answers the buyer's first questions."; }
  else if(STAGE==="finance"){ pri = commercial || big ? SURVEYS.alta : SURVEYS.boundary; add = null; why = "Lenders and title want a current survey; commercial loans usually call for ALTA/NSPS."; }
  const L = s.layers;
  if(L.flood && L.flood.status==="ok" && L.flood.shareSFHA > 0.005) notes.push("Floodplain on the tract: a survey locates the line on the ground from the base flood elevation.");
  if(L.wet && L.wet.status==="ok" && wetPositive(L.wet)) notes.push("Mapped wetlands: a survey locates the flagged limits after delineation.");
  if(L.terrain && L.terrain.status==="ok" && L.terrain.relief >= 15) notes.push(`${fmt(L.terrain.relief,0)} ft of relief: get design topography early.`);
  if(s.refs && s.refs.abstract && !s.refs.platted) notes.push("Reads as unplatted abstract land: lines come from deed calls, so expect more record research.");
  if(s.added.length) notes.push(`Assemblage of ${s.parcels.length} parcels: the survey resolves the common lines and any gaps.`);
  if(big) notes.push("At this size, we fly the topo on the boundary visit: one basis, one trip.");
  return {pri, add, why, notes};
}
function powerContextHTML(s){
  const pw = s.layers.power; if(!pw || pw.status!=="ok") return "";
  const show = TYPE==="dc" || TYPE==="ind" || (s.sample && (s.type==="dc"||s.type==="ind")) || s.acres >= 40; if(!show) return "";
  const near = pw.nearest;
  return `<div class="b-card power"><h3>Power context, from public maps</h3>
    <p>${near ? lineDistText(near.d) + (near.kv?` (${fmt(near.kv,0)} kV class)`:"") + "." : `No transmission line is mapped within ${s.powerMi||CONFIG.powerRadiusMi} miles.`} ${pw.count>1?`${pw.count} mapped lines fall within ${s.powerMi||CONFIG.powerRadiusMi} miles${pw.kvs.length?`, ${pw.kvs.map(k=>fmt(k,0)+" kV").join(", ")} classes`:""}.`:""}</p>
    <p>Distance is not capacity. The transmission provider and ERCOT answer that through the large-load interconnection process.</p>
    <p><a href="${CONFIG.ercotPlanning}" target="_blank" rel="noopener">ERCOT regional planning filings</a> &middot; <a href="${CONFIG.puctLargeLoad}" target="_blank" rel="noopener">PUCT large-load rule (16 TAC §25.194)</a></p>
    ${pw.nearest && pw.nearest.d < 300 ? "<p>A line this close usually means a recorded easement on or next to the tract.</p>" : ""}</div>`;
}
const KEYOF = {Adjoiners:"adj", Parcel:"parcel", Floodplain:"flood", Wetlands:"wet", Streams:"water", Soils:"soils", Terrain:"terrain", Transmission:"power", Jurisdiction:"juris", "Nearby mapped roads":"road"};
function renderBrief(s){ if(s===current) setTimeout(updRec, 0);
  const L = s.layers, rec = recommend(s), rows = [];
  const row = (k, finding, limit, src, st) => rows.push(`<tr><td class="k">${k}</td><td>${st==="ok"?pinWords(s,finding):`<span class="na">${st==="wait"?"Loading.":st==="none"?"Nothing mapped.":"Not read this time."}</span> ${st==="none"?esc(failText(L[KEYOF[k]])):""}`}<div class="limit">${limit}</div></td><td class="src">${src}</td></tr>`);
  const st = k => L[k] ? L[k].status : "wait";
  row("Parcel", s.pin ? `No appraisal parcel at the pin (${s.center.lat.toFixed(6)}, ${s.center.lng.toFixed(6)}). The layers below were read for ${PIN_R} ft around it; they describe that circle, not a tract.` : `${s.sample?acTxt(s.acres)+" acres (illustrative)":esc(acreLine(s))}.${acreage(s).gap?` <b>${esc(acreage(s).gap)}</b>`:""} ${s.legal?esc(s.legal):""}${!s.sketch && s.parcels && s.parcels.length ? " Owner of record: " + s.parcels.map(p=>p.owner ? ownerHTML(p.owner) : "not listed").join("; ") + "." : ""}${!s.sketch && s.parcels && s.parcels.length === 1 ? esc(deedLine(s)) : ""}${s.plat ? " " + esc(platLine(s.plat)) : ""}${s.parent?` Outline is part of appraisal parcel ${esc(s.parent.propId||"")}.`:""}`, "Tax map lines. Can be off by tens of feet.", s.sample?"Illustrative sample":esc(s.pin?"TxGIO StratMap Land Parcels (no match)":s.parcels && s.parcels[0] && s.parcels[0].via ? s.parcels[0].via + (s.parcels[0].deed ? "; deed reference from the same record" : "") : `${deedSourceText(s)}${s.plat ? "City of Dallas plat parcels (reference only); " : ""}${s.parcels && s.parcels.some(p=>p.deed) ? "outline from " : ""}TxGIO StratMap Land Parcels, from ${titleCase(s.source||"county appraisal district")}${s.taxYear?", tax year "+s.taxYear:""}`), "ok");
  if(!s.pin && !s.sample){ const adj = adjoinersOf(s), st0 = L.adj ? (L.adj.status==="ok" ? "ok" : L.adj.status) : "wait";
    row("Adjoiners", adj.length ? `<ul class="adj-list">${adj.slice(0,20).map(n=>`<li>${esc(recordLines(n, s.county).join(", ") || "Owner not listed")}${n.propId?` <span class="opt">(ID ${esc(n.propId)})</span>`:""}</li>`).join("")}</ul>` : "No neighboring appraisal parcel shares a mapped line with the tract.",
      "Parcels sharing 20 ft or more of line on the appraisal map.", "TxGIO StratMap Land Parcels (county appraisal rolls)", st0==="none"?"ok":st0); }
  const f = L.flood; row("Floodplain", f&&f.status==="ok"?`${floodFinding(f)}.${f.shareFloodway>0.005?` About ${fmt(f.shareFloodway*100,0)}% in mapped floodway.`:""} Zones touching the screened area: ${f.zonesOnTract.length?esc(f.zonesOnTract.join(", ")):"not established"}.${floodFlags(f, s).map(x=>` <b>${esc(x)}</b>`).join("")}`:"",
    "Measured on the FEMA map.", s.sample?"Illustrative sample":`FEMA National Flood Hazard Layer, queried ${today()}${f&&f.panel?` (study ${esc(f.panel)})`:""}`, st("flood"));
  const w = L.wet; row("Wetlands", w&&w.status==="ok"?(wetPositive(w)?`About ${wetPercent(w)} of the tract is mapped as ${esc(w.typesOnTract.join(", ").toLowerCase()||"wetland or water")}.`:w.nearby?"None mapped on the tract. Mapped features nearby are drawn on the sheet.":"None mapped on or near the tract."):"",
    "Mapped from aerials. Not a delineation.", s.sample?"Illustrative sample":wetSource(w), st("wet"));
  const wa = L.water; row("Streams", wa&&wa.status==="ok"?esc(waterText(wa))+".":"", "Regional-scale centerlines.", s.sample?"Illustrative sample":"TxGIO / USGS National Hydrography Dataset", st("water"));
  const so = L.soils; row("Soils", so&&so.status==="ok"&&so.units.length?so.units.slice(0,4).map(u=>`${esc(u.name)} <span class="opt">(~${fmt(u.share*100,0)}%, hydrologic group ${esc(u.hyd||"n/a")}${u.drain?", "+esc(u.drain.toLowerCase()):""})</span>`).join("<br>"):so&&so.status==="ok"?"No soil map units returned.":"",
    "County-scale mapping. Not a geotech report.", s.sample?"Illustrative sample":"USDA NRCS SSURGO via Soil Data Access", st("soils"));
  const t = L.terrain; const lid = t&&t.grid&&t.grid.lidar;
  row("Terrain", t&&t.status==="ok"?`Ground runs from about ${fmt(t.min,0)} to ${fmt(t.max,0)} ft (${fmt(t.relief,0)} ft of relief). Average slope about ${fmt(t.meanSlope,1)}%; about ${fmt((t.over5||0)*100,0)}% of the tract is steeper than 5%. ${t.fallDir?`Ground generally falls toward the ${t.fallDir}`:"Nearly level overall"}${t.lowSide?`, with the lowest ground on the ${t.lowSide} side`:""}.${t.grid&&t.grid.standIn?"":` Rough earthwork to bring the tract to one plane following its natural fall: about ${fmt(sig2(t.balanceCY),0)} cubic yards each of cut and fill.`}`:"",
    (t&&t.grid&&t.grid.standIn?"USGS 10 m national elevation at about ":"Public lidar at about ") + (t&&t.cellFt?t.cellFt:"–") + "-ft cells. Not design topo or bid quantities.",
    s.sample?"Illustrative sample":`USGS 3DEP${lid&&lid.project?`; lidar project ${esc(lid.project)}`:""}${lid&&lid.end?`, collected ${esc(yrs(lid.start, lid.end))}`:""}${lid&&lid.gsd?`, ${esc(lid.gsd)} m DEM`:""}`, st("terrain"));
  const pw = L.power; row("Transmission", pw&&pw.status==="ok"?(pw.nearest?lineDistText(pw.nearest.d)+(pw.nearest.kv?`, ${fmt(pw.nearest.kv,0)} kV class.`:"."):`None mapped within ${s.powerMi||CONFIG.powerRadiusMi} miles.`):"",
    "Distance only, not capacity.", s.sample?"Illustrative sample":"HIFLD Electric Power Transmission Lines (public dataset, last edited 2023)", st("power"));
  const j = L.juris; row("Jurisdiction", j&&j.status==="ok"?((s.mapSelected?"At reference point only: ":"")+(j.text?esc(j.text):j.name?`Inside mapped city limits of ${esc(j.name)}. Zoning, platting and permits run through the city. <a href="https://www.google.com/search?q=${encodeURIComponent("City of "+j.name+" Texas zoning map")}" target="_blank" rel="noopener">Find the city's zoning map</a>.`:"Outside mapped city limits. A city's extraterritorial jurisdiction may still control platting; county rules apply to roads and drainage.")):"",
    "City limits only. The city confirms zoning.", s.sample?"Illustrative sample":`TxGIO / Comptroller city boundaries${j&&j.edited?`, edited ${esc(String(j.edited).split(" ")[0])}`:""}`, st("juris"));
  const rd = L.road; row("Nearby mapped roads", rd&&rd.status==="ok"?esc(roadText(rd))+".":"", `${rd&&rd.src==="OpenStreetMap"?"OpenStreetMap":"TxDOT roadway inventory"} road centerlines within about 100 ft of the tract line.`, s.sample?"Illustrative sample":(rd&&rd.src==="OpenStreetMap"?"OpenStreetMap contributors (ODbL)":"TxDOT Roadways (Geospatial Roadway Inventory)") + ", queried " + today(), st("road"));
  const refs = s.refs || {}, refList = [refs.addition&&`Addition: ${refs.addition}`, refs.lot&&`Lot ${refs.lot}`, refs.block&&`Block ${refs.block}`, refs.abstract&&`Abstract ${refs.abstract}`, refs.instrument&&`Instrument ${refs.instrument}`, refs.volPage, refs.plat&&`Plat ${refs.plat}`].filter(Boolean);
  const still = ["Where the lines and corners are", "Easements and setbacks, located on the ground", "Whether the frontage is public right-of-way",
    "Design-grade ground and the floodplain line", "Improvements and encroachments today"];
  const pid = s.layers.power;
  $("#brief").innerHTML = `
    <h3>The brief</h3>
    <table class="ctable"><thead><tr><th>Layer</th><th>What the public record shows</th><th>Source and date</th></tr></thead><tbody>${rows.join("")}</tbody></table>
    ${refList.length?`<div class="refs"><strong>Record references in the appraisal description</strong> (unverified): ${esc(refList.join(", "))}</div>`:""}
    <div class="b-grid">
      <div class="b-card"><h3>What only a survey answers</h3><ul class="ticks">${still.map(x=>`<li>${x}</li>`).join("")}</ul></div>
      <div class="b-card"><p class="eyebrow-dark">The survey that fits</p>
        <p class="rec-name">${rec.pri===SURVEYS.none&&rec.add ? `Compare first<span class="opt">, then ${addName(rec.add)} once it's under contract</span>` : `${esc(rec.pri.name)}${rec.add?`<span class="opt">, then ${addName(rec.add)}</span>`:""}`}</p>
        <p class="rec-why">${esc(rec.why)}</p>
        ${rec.notes.length?`<ul class="ticks">${rec.notes.map(n=>`<li>${esc(n)}</li>`).join("")}</ul>`:""}
        </div>
      ${powerContextHTML(s)}
      <div class="b-card navy"><h3>If you keep this site</h3><p>Boundary or ALTA, design topo and construction control from one licensed Texas crew.</p><p><a href="#quote" data-from="brief">Request a survey quote for this site</a> or call <a href="tel:+14693170250">(469) 317-0250</a>.</p></div>
    </div>`;
  $("#altLink").href = CONFIG.quoteUrl + "?" + qs({type:FOR ? FOR_MAP[FOR][0] : rec.pri===SURVEYS.none ? (rec.add?rec.add.key:"unsure") : rec.pri.key, loc:s.sample ? "" : (s.situs || `${s.center.lat.toFixed(6)}, ${s.center.lng.toFixed(6)}`)}) + "#quote";
  // proposal context
  $("#pfSite").textContent = s.pin ? `Pin at ${s.center.lat.toFixed(5)}, ${s.center.lng.toFixed(5)}: no parcel matched. Pick a parcel or sketch the tract above for a full screen, or describe it in the note.`
    : `${s.sample?"Sample site":"Site"}: ${s.title}, ${s.area}${s.propId&&!s.sketch?`, Appraisal ID ${s.propId}`:""}, ${s.sample?acTxt(s.acres)+" ac (illustrative)":acreLine(s)}`;
  const gp = $("#pfGap"); if(gp){ const g = acreage(s).gap; gp.hidden = !g; gp.textContent = g ? "Acreage check: " + g : ""; }
  const ts = $("#tractSet"); if(ts) ts.hidden = !!s.sample;
}

/* ===== Render a whole site ===== */
function renderSite(s){
  { const o = document.getElementById("since"); if(o) o.remove(); }
  $("#results").hidden = false; document.body.classList.add("has-results");
  $("#resKind").textContent = s.sample ? "Sample screen" : "Site screen";
  $("#resTitle").textContent = headTitle(s);
  try { document.title = `${headTitle(s)} | Site Screen | Adams Surveying Company`; } catch(_){}
  const matchedAs = "";
  $("#resSub").innerHTML = `${s.sample?'<span class="tag sample">Illustrative sample</span>':s.pin?'<span class="tag sketch">No parcel at this pin</span>':s.sketch?'<span class="tag sketch">Your outline</span>':(s.mapSelected?'<span class="tag live">Public records</span>':'<span class="tag live">Live public data</span>')} ${matchedAs}${esc(s.area)}${s.sample?"":", "+s.center.lat.toFixed(5)+", "+s.center.lng.toFixed(5)}${typedDiffers(s)?`<span class="res-you">You entered: ${esc(fmtEntered(s.input))}</span>`:""}`;
  $("#layers").innerHTML = LAYERS.map(([k,l,c])=>`<button type="button" class="lyr" data-k="${k}" aria-pressed="${LAYER_ON[k]}" ${s.sample&&(k==="aerial"||k==="ghost"||k==="adj")?"disabled":""}><i style="background:${c}"></i>${l}</button>`).join("");
  renderListBtn(s); renderStatus(s); if($("#covers")) $("#covers").hidden = true;
  if(typeof paperPrepare === "function"){ paperPrepare(s); paperRender(s); }
  renderReadout(s); drawSheet(s); renderBrief(s); renderInsights(s); renderMatch(s); updPacketForm(); setView(VIEW); renderWorkflow(); if(window.LotMap) LotMap.onSite(s);
}

/* ===== One quiet status line ===== */
const LAYER_KEYS = () => STEPS.map(x=>x[0]).filter(k=>k!=="parcel");
const LOWER = {flood:"FEMA floodplain", wet:"wetlands", water:"streams", soils:"soils", terrain:"terrain", power:"transmission lines", juris:"city limits", road:"nearby mapped roads"};
function layerCounts(s){ const L = s.layers, keys = LAYER_KEYS(), st = k => L[k] ? L[k].status : "wait";
  const read = keys.filter(k=>st(k)==="ok" || st(k)==="none"), wait = keys.filter(k=>st(k)==="wait"), fail = keys.filter(k=>st(k)==="fail");
  const n = keys.length + (s.pin ? 0 : 1), r = read.length + (s.pin ? 0 : 1); return {n, r, wait, fail}; }
const nameList = ks => { const a = ks.map(k=>LOWER[k]||k); return a.length < 3 ? a.join(" and ") : a.slice(0,-1).join(", ") + " and " + a[a.length-1]; };
function renderStatus(s){ if(s===current&&window.LotMap) LotMap.updateReadiness(s); if(s===current && typeof paperRender === "function") paperRender(s); const el = $("#resStatus"); if(!el) return; if(!s || s.sample){ el.innerHTML = s && s.sample ? `<button type="button" class="linkbtn" data-covers>What this covers</button>` : ""; return; }
  // on the map page the line above the sheet is the one place that counts sources
  if(s.mapSelected){ el.innerHTML = `Screen ${screenNo(s)}, <button type="button" class="linkbtn" data-covers>What this covers</button>`; return; }
  const c = layerCounts(s), parts = [`${s.pin ? "Near this pin, " : ""}${c.r} of ${c.n} layers read`];
  if(c.wait.length) parts.push(c.wait.length > 2 ? "reading the rest" : `${nameList(c.wait)} still loading`);
  if(c.fail.length) parts.push(`${nameList(c.fail)} not read this time <button type="button" class="linkbtn" data-retry="all">Retry</button>`);
  if(!c.wait.length && !c.fail.length) parts.push(`Screen ${screenNo(s)}`);
  el.innerHTML = parts.join(", ") + `, <button type="button" class="linkbtn" data-covers>What this covers</button>`;
  el.classList.toggle("busy", !!c.wait.length); }
function toggleCovers(){ const c = $("#covers"); if(!c) return; c.hidden = !c.hidden; if(!c.hidden) c.scrollIntoView({behavior:"smooth", block:"nearest"}); }
function renderListBtn(s){ const b = $("#btnList"); if(!b) return; b.hidden = !!s.pin; b.textContent = LIST.some(x=>x.key===listKey(s)) ? "On your short list" : "Add to short list"; }
/* the title is the parcel the roll matched (its situs address), never the visitor's typing; what they typed shows under it */
const headTitle = s => s.sample ? s.title : s.pin ? "Near this pin" : s.sketch ? s.title : s.title;
const typedDiffers = s => !s.sample && !s.pin && !s.sketch && s.kind === "Address" && s.input && normAddr(s.input) !== normAddr(s.title);
const fmtEntered = t => { const v = String(t||"").trim(); return v.length > 90 ? v.slice(0,88) + "…" : v; };

/* deed and plat lines for the record row: every value names its source, and a missing record says so */
function deedLine(s){ const p = s.parcels[0], d = deedRef(p, s.county);
  if(d) return ` Deed: ${d.replace(/\.$/,"")}${p.deed && p.deed.date ? `, dated ${p.deed.date}` : ""}.`;
  if(p._deedTried && deedSrcOf(s.county)) return " Deed reference: not published on the current appraisal record. Ask us and we will pull it.";
  return ""; }
function deedSourceText(s){ const d = s.parcels && s.parcels.map(p=>p.deed).find(Boolean);
  if(!d) return s.parcels && s.parcels.some(p=>p.legalFromRoll) ? `Legal description from ${(deedSrcOf(s.county)||{}).label || "the county appraisal district record"}; ` : "";
  return `Deed reference from ${d.src || "the county appraisal district record"}${d.yr ? `, appraisal year ${d.yr}` : ""}; `; }
const platLine = pl => `City plat record (reference only): ${titleCase(pl.name)}${pl.lot ? `, lot ${pl.lot}` : ""}${pl.block ? `, block ${pl.block}` : ""}${pl.doc ? `, county document ${pl.doc}` : ""}${pl.status ? ` (${pl.status})` : ""}.`;

/* ===== "Is this the tract you mean?" ===== */
const CONFIRM_TXT = {whole:"Yes, the whole parcel", more:"More than this parcel", part:"Only part of it", unsure:"Not sure yet"};
const normAddr = t => String(t||"").toUpperCase().replace(/,.*$/,"").replace(/\b(STREET|ST|ROAD|RD|DRIVE|DR|AVENUE|AVE|BOULEVARD|BLVD|PARKWAY|PKWY|LANE|LN|HIGHWAY|HWY)\b/g,"").replace(/[^A-Z0-9]/g,"");
function renderMatch(s){
  if(s?.mapSelected){$("#matchBox").hidden=true;return;}
  const box = $("#matchBox"); if(!box) return; if(!s || s.sample){ box.hidden = true; return; } box.hidden = false;
  const entered = s.sketch ? (s.parent ? `An outline drawn inside ${s.parent.title}` : "An outline drawn on the sheet") : s.input;
  let matched, note = "";
  if(s.pin) matched = `<b>No appraisal parcel at this point.</b>`;
  else if(s.sketch) matched = `<b>Your outline, about ${acTxt(s.acres)} acres.</b>${s.parent ? ` Part of appraisal parcel ${esc(s.parent.propId||"")}${s.parent.situs?` (${esc(s.parent.situs)})`:""}, ${acTxt(s.parent.acres)} acres drawn.` : ""}`;
  else if(s.parcels.length > 1) matched = `<b>${s.parcels.length} appraisal parcels combined, about ${acTxt(s.acres)} acres.</b> IDs ${esc(s.parcels.map(p=>p.propId).filter(Boolean).join(", "))}${s.county?`, ${esc(titleCase(s.county))} County`:""}`;
  else { matched = `<b>${esc(s.situs || "No address on the appraisal roll")}</b>, Appraisal ID ${esc(s.propId||"–")}${s.county?`, ${esc(titleCase(s.county))} County`:""}${s.legal?`<br><span class="opt">${esc(String(s.legal).slice(0,140))}</span>`:""}`;
    const g = s.geo || {};
    if(s.snapFt) note = `Your pin landed on a road, creek or right-of-way, not inside a parcel. We used the closest one on the appraisal roll, about ${fmt(Math.max(10, Math.round(s.snapFt/10)*10),0)} ft away. If that's not it, choose "Not this one" or pick a parcel on the sheet.`;
    else if(g.cityMismatch) note = `We found this address in ${titleCase(g.foundCity)}, not ${titleCase(g.askCity)}. If that's not the place, choose "Not this one" or add the ZIP code.`;
    else if(s.kind === "Address" && g.askNum && s.situs && !situsMatches(s.situs, g)) note = `The appraisal roll lists this parcel as ${titleCase(s.situs)}, not the address you typed. Check that it's the right one.`;
    else if(s.kind === "Address" && s.situs && normAddr(s.situs) !== normAddr(s.input)) note = `The appraisal roll lists this parcel as ${titleCase(s.situs)}.`; }
  const a = acreage(s), acr = a.rows.length ? `<div class="m-acres">${a.rows.map(([l,v])=>`<span><i>${esc(l)}</i><b>${acTxt(v)} ac</b></span>`).join("")}</div>${a.gap?`<p class="m-gap">${esc(a.gap)}</p>`:""}` : "";
  const picks = (s.pin || s._showPicks) && s.layers.adj && s.layers.adj.status==="ok" ? pickItems(s.layers.adj.items, s.P) : "";
  const q = s.pin ? `<div class="m-q"><span>Pick a nearby parcel, or draw the land you mean.</span><div class="m-btns"><button type="button" class="btn btn-red btn-sm" data-m="sketch">Outline your tract</button></div></div>`
    : `<div class="m-q"><span>Is this the tract you mean?</span><div class="m-btns">${["whole","more","part","not"].map(k=>`<button type="button" class="btn btn-sm ${s.confirm===k?"btn-red":"btn-line"}" data-m="${k}" aria-pressed="${s.confirm===k}">${k==="not"?"Not this one":CONFIRM_TXT[k]}</button>`).join("")}</div></div>`;
  const clean = !s.pin && !s.sketch && s.parcels.length === 1 && !note && !a.gap && !picks;
  box.classList.toggle("clean", clean);
  if(clean){ box.innerHTML = `<p class="m-line"><span class="m-k">Matched</span><b>${esc(s.situs || "No address on the appraisal roll")}</b> · Appraisal ID ${esc(s.propId||"–")}${s.county?` · ${esc(titleCase(s.county))} County`:""}${a.rows.length?` · ${acTxt(a.rows[0][1])} ac drawn`:""}</p>${q}`; syncTractField(s); return; }
  box.innerHTML = `<div class="m-row"><div class="m-cell"><p class="m-k">You entered</p><p>${esc(entered)}</p></div><div class="m-cell"><p class="m-k">We matched</p><p>${matched}</p></div></div>${note?`<p class="m-note">${esc(note)}</p>`:""}${acr}${s.sketch?"":q}${s.pin && s.layers.adj && s.layers.adj.status==="wait" ? '<p class="opt">Finding the closest parcels…</p>' : ""}${picks?`<div class="picks"><p class="m-k">Nearby parcels</p>${picks}</div>`:""}`;
  syncTractField(s); }
function syncTractField(s){ const f = $("#reqForm"); if(!f || !f.elements.tract) return; const v = s && (s.sketch ? "part" : s.parcels && s.parcels.length > 1 && !s.confirm ? "more" : s.confirm);
  for(const r of f.querySelectorAll('input[name="tract"]')) r.checked = !!v && r.value === v; }
function onMatch(k){ const s = current; if(!s) return;
  if(k==="sketch"){ $("#btnSketch").click(); $("#sheetWrap").scrollIntoView({behavior:"smooth", block:"center"}); return; }
  if(k==="not"){ s._showPicks = true; s.confirm = null; renderMatch(s); if(s.layers.adj && s.layers.adj.status!=="ok") toast("Neighboring parcels are still loading"); return; }
  s.confirm = k; s._showPicks = false; renderMatch(s);
  if(k==="more"){ toast("Click the neighboring parcels on the sheet to add them"); $("#sheetWrap").scrollIntoView({behavior:"smooth", block:"center"}); }
  if(k==="part"){ toast("Click the corners of the part you mean, then Screen this outline"); startSketch(); $("#sheetWrap").scrollIntoView({behavior:"smooth", block:"center"}); } }

/* ===== Main flow ===== */
let RUN = 0; const SETTLE_MS = 6000;
function waitWorklist(ms=4000){ return new Promise(res=>{ const t0 = performance.now(); (function chk(){ if(WF_SHOWN >= WF.length || performance.now()-t0 > ms) return res(); setTimeout(chk, 150); })(); }); }
// The map and the report use the same selected records, projection and polygon union.
function siteFromSelectedParcels(list){
  if(!Array.isArray(list)||!list.length||list.length>LotGeo.LIMIT) throw new Error("Select 1 to 25 appraisal parcels.");
  const a=list[0], center=centroidLL(list.flatMap(p=>p.ringsLL)), P=proj(center);
  const parts=list.map(p=>p.ringsLL.map(r=>r.map(P.f)));
  if(!LotGeo.connected(parts))throw new Error("The selected appraisal parcels are not adjoining.");
  const outline=LotGeo.union(parts), rings=outline.flat(), at=insideLL(a.ringsLL);
  const counties=[...new Set(list.map(p=>titleCase(p.county)).filter(Boolean))], many=list.length>1;
  const s=newSite({sample:false, mapSelected:true, preparedAt:new Date().toISOString(), kind:"Map",input:`${at.lat.toFixed(7)}, ${at.lng.toFixed(7)}`, label:null,geo:null,center,P,
    rings,parts:many?parts:undefined,unionOutline:outline,parcels:list.slice(),added:list.slice(1).map(p=>p.oid),
    oid:a.oid,county:a.county,counties,source:a.source,taxYear:a.taxYear,situs:a.situs,legal:many?null:a.legal,
    legalAcres:many?null:a.legalAcres,propId:[...new Set(list.map(p=>p.propId).filter(Boolean))].join(", ")});
  s.areaSqft=LotGeo.area(outline);s.acres=ac(s.areaSqft);
  // several lots: street address only, so "1505 Oak Lawn Ave and 2 adjoining lots" fits the sheet's title block. The city and county have their own line.
  const name=a.situs||"Appraisal parcel "+(a.propId||a.oid);
  s.title=many?`${name.split(",")[0].trim()} and ${list.length-1} adjoining lot${list.length===2?"":"s"}`:name;
  s.area=counties.length?counties.join(" / ")+(counties.length===1?" County":" counties"):"Texas";
  s.confirm=many?"more":null;return s;
}
/* The three slow reads (elevation, aerial, soils) start once a selection has sat still for a moment, so the sheet can draw
   as soon as it is asked for. One selection at a time; a changed selection drops the earlier one. */
let EARLY=null, EARLY_T=0;
const earlyKey=list=>list.map(pieceId).join(";");
const soilsFor=s=>fetchSoils(s.rings.map(r=>r.map(s.P.i)),s.unionOutline?s.unionOutline.map(poly=>poly.map(r=>r.map(s.P.i))):null);
function dropEarly(){ clearTimeout(EARLY_T); if(EARLY){ if(typeof LotGround!=="undefined")LotGround.stop(EARLY.site); disposeReviewImages(EARLY.site); EARLY=null; } }
function readAhead(list){
  const key=earlyKey(list); if(EARLY?.key===key) return; dropEarly(); if(!list.length||navigator.connection?.saveData) return;
  EARLY_T=setTimeout(()=>{ let site; try{ site=siteFromSelectedParcels(list) }catch(_){ return }
    const hold=p=>{ p.catch(()=>{}); return p };
    EARLY={key,site}; site._early={terrain:hold(fetchTerrain(site)),soils:hold(soilsFor(site))}; reviewSheetImage(site,"aerial",sheetAerialURL(site)); },900);
}
// a read that started early is used once; a retry asks again
function takeAhead(s,k){ const p=s._early?.[k]; if(p) delete s._early[k]; return p; }
function takeEarly(list){ const e=EARLY?.key===earlyKey(list)?EARLY.site:null; if(e) EARLY=null; dropEarly(); if(e) e.preparedAt=new Date().toISOString(); return e; }
async function screenParcels(list,{replace=false}={}){
  const s=takeEarly(list)||siteFromSelectedParcels(list);
  if(replace)s._shared=s._drafted=true; // someone was sent this sheet: show it finished, not being drawn
  return screen(s.input,{prepared:s,replace});
}
async function screen(raw, {quiet=false,prepared=null,replace=false}={}){
  const my = ++RUN, t0 = performance.now(); if(SKETCH) endSketch(); note(null); $("#noticePicks").hidden = true;
  if(current?.mapSelected)disposeReviewImages(current);current = null; $("#results").hidden = true; document.body.classList.remove("has-results"); $("#sheetWrap").classList.remove("scanning");
  const go = $("#go"), gl = go.querySelector("span"); go.disabled = true; gl.textContent = prepared ? "Find" : "Screening…";
  // the box and the address bar always name the site being screened, even if this screen fails
  if(!prepared && !/^sample:/.test(raw.trim())){ $("#loc").value = raw; safeNav(location.pathname + "?" + qs({loc:raw, ...(TYPE?{type:TYPE}:{}), stage:STAGE})); }
  resetMonitor(); relock();
  try {
    const sm = /^sample:(\w+)$/.exec(raw.trim());
    let s;
    if(prepared){s=prepared; const u=shareURL(s); if(replace) safeReplace(null,"",u);else {try{history.pushState({asc:1},"",u);SHOWN_Q=location.search;}catch(_){}} }
    else if(sm){ const d = SAMPLES.find(x=>x.id===sm[1]); if(!d) throw new Error("Unknown sample."); s = siteFromSample(d); if(!TYPE) setType(d.type, true); STEPS.forEach(([k])=>setStatus(k,"ok")); }
    else { guide("Finding the appraisal parcel at that point…", "busy"); setStatus("parcel","wait"); s = await runLive(raw); }
    if(my !== RUN) return null;
    current = s; hudCoord(s.center); if(!s.sample) setStatus("parcel", s.pin ? "na" : "ok"); renderSite(s);
    if(!quiet) setTimeout(()=>{ if(my===RUN && current===s) $("#sheetStage").scrollIntoView({behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth", block:"start"}); }, 80);
    if(!s.sample){
      guide(s.pin ? "No appraisal parcel at that point. Reading the public layers around the pin and the closest parcels…" : `Parcel found: ${acTxt(s.acres)} acres${s.county?` in ${titleCase(s.county)} County`:""}. Reading the public layers…`, "busy");
      safeReplace(null, "", shareURL(s)); $("#sheetWrap").classList.add("scanning");
      // show what is in after a few seconds; slower layers slide in on their own and the status line follows them
      const all = screenLayers(s).then(()=>secondPass(s)).then(()=>{ s._done = true; quietRetry(s); if(!s.sample) track("screen_run", {county:s.county||"none", acres_band:s.pin?"pin":acreBand(s.acres), kind:s.pin?"pin":s.sketch?"outline":"parcel"}); if(s === current){ $("#sheetWrap").classList.remove("scanning"); renderBrief(s); renderReadout(s); renderInsights(s); renderMatch(s); renderStatus(s); sinceLast(s); } });
      s._all = all;
      await Promise.race([all, sleep(SETTLE_MS)]);
      if(s === current){ s._settled = true; if(window.LotMap)LotMap.register(s); $("#sheetWrap").classList.remove("scanning"); renderBrief(s); renderReadout(s); renderInsights(s); renderMatch(s); renderStatus(s);
        guide(s.pin ? "No parcel at that pin. Results below are for the area around it." : "Results are below.", "ok"); } }
    else { safeNav(location.pathname + "?" + qs({loc:raw, ...(TYPE?{type:TYPE}:{}) , stage:STAGE})); guide("Sample loaded. Try a real address next.", "ok"); }
    return s;
  } catch(e){ try { if(!window.LotMap)console.warn("screen failed", e && String(e.stack).replace(/\n/g," | ")); } catch(_){}
    if(my !== RUN) return null;
    // fail closed: no stale exhibit from another site stays on screen
    current = null; $("#results").hidden = true; document.body.classList.remove("has-results"); $("#sheetWrap").classList.remove("scanning"); resetMonitor();
    // one message at a time: the red notice carries the reason, and the line under the search box stays quiet
    note(e.message || "Something went wrong.", !quiet && e.parcelUnavailable === true); guide(e.outside ? "Nothing was screened: the point is outside Texas." : "");
    if(e.water && e.center) noticePicks(e.center, my);
    if(e.picksHTML){ const box = $("#noticePicks"); box.innerHTML = `<p>Parcels with that ID:</p>${e.picksHTML}`; box.hidden = false; }
    return null;
  } finally { if(my === RUN){ go.disabled = false; gl.textContent = window.LotMap ? "Find" : "Screen this site"; } }
}
/* the closest real parcels to a point, deduplicated, as one-click picks */
function pickItems(items, P, n=4){ const seen = new Set();
  return items.map(it=>{ const rings = it.rings || it.ringsLL.map(r=>r.map(P.f)), [cx,cy] = interiorPoint(rings); return {it, cx, cy, d:Math.max(0, Math.hypot(cx,cy)), ac:polyArea(rings)/SQFT_AC}; })
    .filter(x=>x.ac>=0.05 && x.d<=2640).sort((a,b)=>a.d-b.d).filter(x=>{ const k = [x.it.situs||x.it.legal||x.it.propId||"", x.ac.toFixed(2)].join("|"); if(seen.has(k)) return false; seen.add(k); return true; }).slice(0,n)
    .map(({it,cx,cy,d,ac})=>{ const [lng,lat] = P.i([cx,cy]); const what = it.situs || (it.legal ? titleCase(String(it.legal)).slice(0,48) : "Appraisal parcel");
      return `<button type="button" class="pick" data-ll="${lat.toFixed(6)}, ${lng.toFixed(6)}"><b>${esc(acTxt(ac))} ac</b> <span>${esc(what)}${it.propId?`, ID ${esc(it.propId)}`:""}</span> <i>${d<30?"at the pin":fmt(sig2(d),0)+" ft away"}</i></button>`; }).join(""); }
async function noticePicks(center, my){ const P = proj(center), d = 900, a = P.i([-d,-d]), b = P.i([d,d]);
  let nb; try { nb = await fetchNeighbors([a[0],a[1],b[0],b[1]], null); } catch(_){ return; } if(my !== RUN) return;
  const html = pickItems(nb, P); if(!html) return; const box = $("#noticePicks"); box.innerHTML = `<p>Closest parcels to that point:</p>${html}`; box.hidden = false; }
function prefillContact(){ try { const c = JSON.parse(sessionStorage.getItem("asc_contact")||"null"); if(!c) return; const f = $("#reqForm"); for(const [k,v] of Object.entries(c)) if(f.elements[k] && !f.elements[k].value) f.elements[k].value = v; } catch(_){} }
function relock(){ if(typeof window.resetStageAsk === "function") window.resetStageAsk(); if(document.body.classList.contains("staff")) return; document.body.classList.remove("unlocked"); if(window.LotMap)document.body.classList.remove("owners-open"); $("#reqForm").hidden = false; $("#reqDone").hidden = true; prefillContact(); resetQuote(); }
function note(msg, retry=false){ const n = $("#notice"); $("#noticeText").textContent = msg || ""; $("#retryParcel").hidden = !retry; n.hidden = !msg; }
/* ===== Sketch mode ===== */
function startSketch(){ if(!current) return; SKETCH = {pts:[], base:current}; LAYER_ON.aerial = true; $("#sheetWrap").classList.add("sketching"); $("#sketchBar").hidden = false; setView("sheet"); updSketch(); }
function endSketch(){ SKETCH = null; $("#sheetWrap").classList.remove("sketching"); $("#sketchBar").hidden = true; if(current) drawSheet(current); }
function updSketch(){ const n = SKETCH ? SKETCH.pts.length : 0; $("#sketchCount").textContent = n + (n >= 3 ? `, about ${acTxt(Math.abs(ringArea(SKETCH.pts))/SQFT_AC)} ac` : ""); $("#sketchDone").disabled = !SKETCH || SKETCH.pts.length < 3; drawSheet(current); }
/* sheet zoom: buttons, ctrl/cmd + wheel or trackpad pinch, two-finger pinch on phones, drag to pan once zoomed */
/* ZM.r: a tall view (height / width) for the phone's full-screen sheet; the view then starts on the drawing area at full height */
const ZMAX = 6, ZM = {k:1, x:0, y:0, s:null, r:null};
const zMin = () => ZM.r ? Math.max(1, SW*ZM.r/SH) : 1;
function applyZoom(){
  const svg = $("#sheet"); if(!svg) return; const k0 = zMin(); ZM.k = Math.min(Math.max(ZMAX, k0), Math.max(k0, ZM.k));
  const w = SW/ZM.k, h = ZM.r ? w*ZM.r : SH/ZM.k; ZM.x = Math.min(SW-w, Math.max(0, ZM.x)); ZM.y = Math.min(SH-h, Math.max(0, ZM.y));
  svg.setAttribute("viewBox", `${ZM.x.toFixed(2)} ${ZM.y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)}`);
  const z = ZM.k > k0 + 0.001; $("#sheetWrap").classList.toggle("zoomed", z);
  const lev = $("#zLev"); if(lev) lev.textContent = Math.round(ZM.k*100) + "%";
  if($("#zFit")) $("#zFit").hidden = !z; if($("#zOut")) $("#zOut").disabled = !z; if($("#zIn")) $("#zIn").disabled = ZM.k >= Math.max(ZMAX, k0) - 0.001;
}
function zoomAt(f, px, py){ const k0 = ZM.k, km = zMin(), k1 = Math.min(Math.max(ZMAX, km), Math.max(km, k0*f)); if(px == null){ px = ZM.x + SW/k0/2; py = ZM.y + (ZM.r ? SW/k0*ZM.r : SH/k0)/2; }
  ZM.x = px - (px - ZM.x)*k0/k1; ZM.y = py - (py - ZM.y)*k0/k1; ZM.k = k1; applyZoom(); }
function resetZoom(){ ZM.k = zMin(); ZM.x = ZM.r ? DX + DW/2 - SW/ZM.k/2 : 0; ZM.y = 0; applyZoom(); }
/* phone, upright, sheet in full screen or the overlay: fill the screen below the toolbar instead of a 3:2 strip */
function sheetPortrait(){ const st = $("#sheetStage"), wrap = $("#sheetWrap"); if(!st || !wrap) return;
  const open = document.fullscreenElement === st || st.classList.contains("is-overlay"), tall = innerWidth <= 720 && innerHeight > innerWidth;
  let r = tall && !open && typeof paperWhole !== 'undefined' && !paperWhole ? 1 : null; if(open && tall && (typeof paperWhole === 'undefined' || !paperWhole)){ const top = wrap.getBoundingClientRect().top + (st.scrollTop || 0) - (st.getBoundingClientRect().top || 0), w = wrap.clientWidth || 1;
    const avail = (st.clientHeight || innerHeight) - top - 56; r = Math.max(SH/SW, Math.min(2.2, avail / w)); }
  wrap.style.aspectRatio = open && r ? `1 / ${r.toFixed(4)}` : "";
  if((ZM.r || null) === r) return; ZM.r = r; wrap.classList.toggle("tall", !!r); resetZoom(); }
function initZoom(){
  const svg = $("#sheet"), wrap = $("#sheetWrap"); if(!svg || !wrap) return;
  if(!$("#zoomBar")){ const z = document.createElement("div"); z.className = "zoombar"; z.id = "zoomBar"; z.setAttribute("aria-label", "Zoom the sheet");
    z.innerHTML = `<button type="button" id="zOut" aria-label="Zoom out" title="Zoom out">&minus;</button><span class="zlev" id="zLev" aria-live="polite">100%</span><button type="button" id="zIn" aria-label="Zoom in" title="Zoom in">+</button><button type="button" class="zfit" id="zFit" title="Show the whole sheet" hidden>Fit</button>`;
    wrap.insertBefore(z, $("#sketchBar")); }
  $("#zIn").addEventListener("click", ()=>zoomAt(1.5)); $("#zOut").addEventListener("click", ()=>zoomAt(1/1.5)); $("#zFit").addEventListener("click", resetZoom);
  svg.addEventListener("wheel", e=>{ if(!(e.ctrlKey || e.metaKey)) return; e.preventDefault(); const [px,py] = svgPoint(e); zoomAt(Math.exp(-e.deltaY*0.0022), px, py); }, {passive:false});
  const pts = new Map(); let drag = null, pinch = null, swallow = false;
  svg.addEventListener("pointerdown", e=>{ pts.set(e.pointerId, e);
    if(pts.size === 2){ const [a,b] = [...pts.values()]; pinch = {d:Math.hypot(a.clientX-b.clientX, a.clientY-b.clientY), k:ZM.k}; drag = null; return; }
    if((ZM.k > zMin() + 0.001 || ZM.r) && !SKETCH) drag = {x:e.clientX, y:e.clientY, zx:ZM.x, zy:ZM.y, moved:false, id:e.pointerId}; });
  svg.addEventListener("pointermove", e=>{ if(!pts.has(e.pointerId)) return; pts.set(e.pointerId, e);
    if(pinch && pts.size === 2){ const [a,b] = [...pts.values()], d = Math.hypot(a.clientX-b.clientX, a.clientY-b.clientY); if(pinch.d > 0){ const [px,py] = svgPoint({clientX:(a.clientX+b.clientX)/2, clientY:(a.clientY+b.clientY)/2}); zoomAt(pinch.k*d/pinch.d/ZM.k, px, py); } e.preventDefault(); return; }
    if(!drag) return; const dx = e.clientX-drag.x, dy = e.clientY-drag.y;
    if(!drag.moved && Math.hypot(dx,dy) < 5) return;
    if(!drag.moved){ drag.moved = true; wrap.classList.add("panning"); try { svg.setPointerCapture(drag.id); } catch(_){} $("#cursorHud").hidden = true; }
    const r = svg.getBoundingClientRect(), u = (SW/ZM.k)/r.width; ZM.x = drag.zx - dx*u; ZM.y = drag.zy - dy*u; applyZoom(); });
  const up = e=>{ pts.delete(e.pointerId); if(pts.size < 2) pinch = null; if(drag && drag.id === e.pointerId){ if(drag.moved) swallow = true; drag = null; wrap.classList.remove("panning"); } };
  svg.addEventListener("pointerup", up); svg.addEventListener("pointercancel", up);
  svg.addEventListener("click", e=>{ if(swallow){ swallow = false; e.stopImmediatePropagation(); e.preventDefault(); } }, true);
  document.addEventListener("fullscreenchange", ()=>setTimeout(sheetPortrait, 60)); addEventListener("resize", ()=>setTimeout(sheetPortrait, 60));
  { const st = $("#sheetStage"); if(st) new MutationObserver(()=>setTimeout(sheetPortrait, 60)).observe(st, {attributes:true, attributeFilter:["class"]}); }
  let saved = null;
  addEventListener("beforeprint", ()=>{ saved = svg.getAttribute("viewBox"); svg.setAttribute("viewBox", `0 0 ${SW} ${SH}`); });
  addEventListener("afterprint", ()=>{ if(saved) svg.setAttribute("viewBox", saved); saved = null; });
  applyZoom();
}
function svgPoint(e){ const svg = $("#sheet"), pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY; const p = pt.matrixTransform(svg.getScreenCTM().inverse()); return [p.x, p.y]; }
async function finishSketch(){
  const base = SKETCH.base, pts = SKETCH.pts.slice(); endSketch();
  if(ringArea(pts) < 0) pts.reverse();
  const s = siteFromSketch(pts, base); RUN++; current = s; renderSite(s);
  safeReplace(null, "", location.pathname + "?" + qs({sketch:s.sketchLL.map(p=>p[1].toFixed(6)+","+p[0].toFixed(6)).join(";"), ...(TYPE?{type:TYPE}:{}), stage:STAGE}));
  await screenLayers(s); if(s===current){ renderBrief(s); renderReadout(s); sinceLast(s); }
}

/* ===== Assemblage ===== */
async function toggleNeighbor(oid){
  const s = current; if(!s || s.sample || s.sketch) return;
  if(s.pin){ const n = (s.layers.adj && s.layers.adj.items || []).find(n=>String(n.oid)===String(oid)); if(n){ const [lng,lat] = s.P.i(interiorPoint(n.rings)); const ll = `${lat.toFixed(6)}, ${lng.toFixed(6)}`; $("#loc").value = ll; screen(ll); } return; }
  const inSet = s.parcels.find(p=>pieceId(p)===String(oid));
  if(window.LotMap){const p=inSet||(s.layers.adj?.items||[]).find(n=>pieceId(n)===String(oid));if(p)LotMap.toggleFromSheet(p);return;}
  if(inSet){ if(s.parcels.length===1) return; s.parcels = s.parcels.filter(p=>p!==inSet); s.added = s.added.filter(o=>String(o)!==String(oid)); if(s.layers.adj && s.layers.adj.items) s.layers.adj.items.push({...inSet, rings:inSet.ringsLL.map(r=>r.map(s.P.f))}); }
  else { const n = (s.layers.adj && s.layers.adj.items || []).find(n=>String(n.oid)===String(oid)); if(!n) return; s.parcels.push(n); s.added.push(n.oid); s.layers.adj.items = s.layers.adj.items.filter(x=>x!==n); }
  await rebuildAssemblage(s);
}

async function restoreAssemblage(s, adds, ids){
  let added = 0;
  for(const [lat,lng] of adds){ if(s !== current) return;
    for(let n = 0; n < 2; n++){ try { const p = await fetchParcelAt({lat,lng}); if(p && !s.parcels.some(x=>String(x.oid)===String(p.oid))){ s.parcels.push(p); s.added.push(p.oid); added++; } break; } catch(e){ await sleep(500); } } }
  if(s !== current) return;
  const want = ids && ids.length ? ids.length : adds.length + 1, have = ids && ids.length ? ids.filter(id=>s.parcels.some(p=>String(p.oid)===String(id))).length : s.parcels.length;
  s._restoreMiss = Math.max(0, want - have);
  if(s._restoreMiss) note(`${s._restoreMiss} of the ${want} parcels in this link didn't load, so this screen is not the full tract. Reload the link to try again.`);
  if(!added) return;
  if(s.layers.adj && s.layers.adj.items){ const ids = new Set(s.parcels.map(p=>String(p.oid))); s.layers.adj.items = s.layers.adj.items.filter(n=>!ids.has(String(n.oid))); }
  await rebuildAssemblage(s);
}
async function rebuildAssemblage(s){
  s._th = {}; s.parts = s.parcels.map(p=>p.ringsLL.map(r=>r.map(s.P.f))); s.rings = s.parts.flat(); s.areaSqft = tractArea(s); s.acres = ac(s.areaSqft);
  s.title = s.parcels.length>1 ? `Assemblage of ${s.parcels.length} parcels` : (s.parcels[0].situs || "Parcel " + (s.parcels[0].propId||""));
  if(s.parcels.length===1){ s.legal = s.parcels[0].legal; s.propId = s.parcels[0].propId; s.added = []; } else { s.legal = null; s.propId = s.parcels.map(p=>p.propId).join(", "); }
  s.refs = s.parcels.length===1 ? parseLegal(s.legal) : {};
  if(s.layers.adj && s.layers.adj.items) markAdjoiners(s, s.layers.adj.items);
  const nb = bbox(s.rings), fr = s.frame; if(nb[0]<fr[0]||nb[1]<fr[1]||nb[2]>fr[2]||nb[3]>fr[3]) s.frame = frameFor(s.rings);
  // figures from the old outline must not linger while the new one is read
  const redo = ["flood","wet","water","soils","terrain","power","road"]; for(const k of redo){ s.layers[k] = {status:"wait"}; LST[k] = "wait"; }
  s.confirm = s.parcels.length > 1 ? "more" : null; s._showPicks = false;
  renderSite(s); safeReplace(null, "", shareURL(s)); await screenLayers(s, redo); if(s===current){ renderBrief(s); renderReadout(s); renderInsights(s); renderMatch(s); sinceLast(s); }
}

/* ===== Share link ===== */
// COUNTY|APPRAISAL ID, the lot identity a share link carries. ";" separates lots, so one inside an ID is escaped.
const lotKey = p => (String(p.county||"").toUpperCase()+"|"+String(p.propId||"")).replace(/;/g,"%3B");
function shareURL(s){ const base = location.origin + location.pathname;
  if(s.mapSelected){const pt=p=>{const a=insideLL(p.ringsLL);return a.lat.toFixed(7)+","+a.lng.toFixed(7)};const ps=s.parcels;return keepFlags(base+"?"+qs({loc:pt(ps[0]),parcel:ps[0].oid,keys:ps.map(lotKey).join(";"),...(ps.length>1?{add:ps.slice(1).map(pt).join(";"),ids:ps.map(p=>p.oid).join(",")}:{}),...(TYPE?{type:TYPE}:{}),stage:STAGE}));}
  if(s.sketch) return keepFlags(base + "?" + qs({sketch:s.sketchLL.map(p=>p[1].toFixed(6)+","+p[0].toFixed(6)).join(";"), ...(TYPE?{type:TYPE}:{}), stage:STAGE}));
  const ip = p => { const P = proj(s.center), ll = P.i(interiorPoint(p.ringsLL.map(x=>x.map(P.f)))); return ll[1].toFixed(6)+","+ll[0].toFixed(6); };
  const moved = !s.sample && s.parcels && s.parcels.length && String(s.parcels[0].oid) !== String(s.oid);
  const loc = s.sample ? "sample:"+s.sampleId : moved ? ip(s.parcels[0]) : s.input && !/^sample:/.test(s.input) ? s.input : s.parcels && s.parcels.length ? ip(s.parcels[0]) : `${s.center.lat.toFixed(6)}, ${s.center.lng.toFixed(6)}`;
  const add = !s.sample && s.parcels && s.parcels.length > 1 ? s.parcels.slice(1).map(p=>{ const P = proj(s.center), r = p.ringsLL.map(x=>x.map(P.f)), ll = P.i(interiorPoint(r)); return ll[1].toFixed(6)+","+ll[0].toFixed(6); }).join(";") : null;
  const ids = add ? s.parcels.map(p=>p.oid).join(",") : null;
  return keepFlags(base + "?" + qs({loc, ...(add?{add, ids}:{}), ...(TYPE?{type:TYPE}:{}), stage:STAGE})); }

/* ===== Short list (this browser only) ===== */
function loadList(){ try { return JSON.parse(localStorage.getItem("ascScreenListPaperV1")||"[]"); } catch(e){ return []; } }
function saveList(){ try { localStorage.setItem("ascScreenListPaperV1", JSON.stringify(LIST)); } catch(e){} renderList(); updPacketForm(); }
const listKey = s => s.sample ? "sample:"+s.sampleId : s.pin ? `pin:${s.center.lat.toFixed(6)},${s.center.lng.toFixed(6)}` : s.sketch ? "sketch:"+(s.sketchLL||[]).map(p=>p[1].toFixed(6)+","+p[0].toFixed(6)).join(";") : "p:"+s.parcels.map(pieceId).sort().join("+");
function mainSoil(units){ if(!units || !units.length) return null; const nm = u => u.name.split(",")[0];
  if(/^urban land/i.test(units[0].name)){ const nx = units.find(u=>!/^urban land/i.test(u.name)); return nx ? `${nm(nx)} (~${fmt(nx.share*100,0)}%; rest mapped as urban land)` : "Mapped as urban land only"; }
  return `${nm(units[0])} (~${fmt(units[0].share*100,0)}%)`; }
function summary(s){ const L = s.layers, ok = k => L[k] && L[k].status==="ok", st = {};
  for(const [k] of STEPS) if(k!=="parcel") st[k] = L[k] ? L[k].status : "wait";
  return { v:3, key:listKey(s), title:s.title, head:headTitle(s), area:s.area, sample:!!s.sample, pin:!!s.pin, entered: s.sample ? null : s.sketch ? "sketched outline" : s.input, propId: s.propId || null,
    acres: s.pin ? null : +s.acres.toFixed(2), feed: s.sample || s.pin ? null : ((acreage(s).rows.find(r=>/^Roll acreage/.test(r[0])) || [])[1] || null), gap: !!acreage(s).gap, st,
    flood: ok("flood") ? +(L.flood.shareSFHA*100).toFixed(0) : null, floodway: ok("flood") ? +(L.flood.shareFloodway*100).toFixed(0) : null,
    femaUncertain: ok("flood") && !s.sample && floodUncertain(L.flood), narrowFlood:ok("flood") && L.flood.sfhaStrip,
    vzone: ok("flood") && (L.flood.zonesOnTract||[]).some(z=>/^V/.test(z)), femaYear: ok("flood") && L.flood.firm && L.flood.firm.effMs ? new Date(L.flood.firm.effMs).getUTCFullYear() : null,
    wet: ok("wet") ? +(L.wet.share*100).toFixed(1) : null, stream: ok("water") ? (L.water.share > 0.02 ? `${fmt(L.water.share*100,0)}% under water` : L.water.crossing ? "Yes" : "No") : null,
    road: ok("road") ? roadText(L.road, true) : null,
    relief: ok("terrain") ? +L.terrain.relief.toFixed(0) : null, slope: ok("terrain") ? +L.terrain.meanSlope.toFixed(1) : null,
    soil: ok("soils") ? mainSoil(L.soils.units) : null,
    line: ok("power") ? (L.power.nearest ? lineDistText(L.power.nearest.d, true) : `None within ${s.powerMi||CONFIG.powerRadiusMi} mi`) : null, kv: ok("power") && L.power.nearest ? L.power.nearest.kv : null,
    juris: ok("juris") ? (L.juris.text || (L.juris.name ? "City of "+L.juris.name : "Outside city limits")) : null,
    url: shareURL(s), date: new Date().toISOString().slice(0,10) }; }
function addCurrentToList(tries = 0){ if(!current) return false; if(current.pin){ toast("Pick a parcel or outline your tract first"); return false; }
  if(!current.sample && STEPS.some(([k])=>k!=="parcel" && (!current.layers[k] || current.layers[k].status==="wait"))){ if(tries >= 3 || !current._run){ toast("Wait for the screen to finish, then add it"); return false; }
    toast("Adding it as soon as the last layer is in"); const s = current; s._run.then(()=>{ if(s===current) addCurrentToList(tries + 1); }); return false; } const sum = summary(current); LIST = LIST.filter(x=>x.key!==sum.key); LIST.push(sum); saveList(); $("#btnList").textContent = "On your short list"; toast("Added to your short list"); track("list_add", {list_size:LIST.length}); return true; }
function renderList(){
  renderMine();
  const t = $("#slTable"), n = LIST.length; const nc = $("#navCount"); if(nc){ nc.hidden = !n; nc.textContent = n; } $("#slEmpty").hidden = !!n; $("#slNote").hidden = !n; const slp = $("#slPacket"); if(slp) slp.hidden = !n;
  if(!n){ t.innerHTML = ""; return; }
  // a cell says why it is empty: not read (the service didn't answer), not mapped, or simply absent on an older entry
  const c = (x, k, val) => { const st = x.st && x.st[k]; if(st === "fail") return '<span class="opt">not read, rescreen</span>'; if(st === "none") return '<span class="opt">not mapped</span>'; return val == null ? '<span class="opt">–</span>' : val; };
  t.innerHTML = `<thead><tr><th>Site</th><th>Acres</th><th>In mapped 1% floodplain</th><th>Mapped wetland</th><th>Stream or water</th><th>Nearby mapped roads</th><th>Relief / avg slope</th><th>Soil</th><th>Nearest line</th><th>Jurisdiction</th><th></th></tr></thead><tbody>` +
    LIST.map((x,i)=>`<tr><td><a href="${esc(x.url)}">${esc(x.head||x.title)}</a>${x.head && x.head !== x.title ? `<div class="opt">Parcel at ${esc(x.title)}</div>` : ""}<div class="opt">${esc(x.area)}${x.sample?", sample":""}${x.propId?`, ID ${esc(x.propId)}`:""}</div>${x.entered && x.entered !== x.title && x.entered !== x.head ? `<div class="opt">You entered: ${esc(x.entered)}</div>` : ""}</td>
      <td class="num">${x.pin ? '<span class="opt">no parcel</span>' : acTxt(x.acres)}${x.feed ? `<div class="opt">roll ${acTxt(x.feed)}</div>` : ""}${x.gap ? '<div class="flag">check acreage</div>' : ""}</td>
      <td class="num">${c(x,"flood", x.flood==null?null:x.narrowFlood?"Narrow overlap":x.femaUncertain&&x.flood===0?"Coverage incomplete":`${x.flood}%${x.femaUncertain?'<span class="opt"> · Coverage incomplete</span>':""}${x.floodway?` <span class="opt">(${x.floodway}% floodway)</span>`:""}`)}${x.vzone?'<div class="flag">coastal V zone</div>':""}${x.femaYear && new Date().getFullYear()-x.femaYear >= 10 ? `<div class="opt">map from ${x.femaYear}</div>` : ""}</td>
      <td class="num">${c(x,"wet", x.wet==null?null:x.wet+"%")}</td><td>${c(x,"water", x.stream==null?null:(x.stream===true?"Yes":x.stream===false?"No":esc(x.stream)))}</td>
      <td>${c(x,"road", x.road==null?null:esc(x.road))}</td>
      <td class="num">${c(x,"terrain", x.relief==null?null:`${x.relief} ft / ${x.slope}%`)}</td><td>${c(x,"soils", x.soil==null?null:esc(x.soil))}</td>
      <td class="num">${c(x,"power", x.line==null?null:`${esc(typeof x.line==="number"?lineDistText(x.line*5280, true):x.line)}${x.kv?`, ${x.kv} kV`:""}`)}</td><td>${c(x,"juris", x.juris==null?null:esc(x.juris))}</td><td><button type="button" data-rm="${i}">Remove</button></td></tr>`).join("") + `</tbody>`;
}
/* ===== Exact tract for the estimator ===== */
const r7 = v => +(+v).toFixed(7);
function tractGeometry(s){
  if(s.pin) return {kind:"pin", lat:r7(s.center.lat), lng:r7(s.center.lng), radius_ft:PIN_R};
  if(s.sketch) return {kind:"outline", corners:s.sketchLL.length, vertices:s.sketchLL.map(p=>[r7(p[1]), r7(p[0])]), acres:+s.acres.toFixed(3)};
  const P = proj(s.center), pts = s.parcels.map(p=>{ const ll = P.i(interiorPoint(p.ringsLL.map(x=>x.map(P.f)))); return [r7(ll[1]), r7(ll[0])]; });
  const rings = s.rings.map(r=>r.map(s.P.i).map(p=>[r7(p[1]), r7(p[0])])), nPts = rings.reduce((t,r)=>t+r.length,0);
  return {kind:"parcels", count:s.parcels.length, acres:+s.acres.toFixed(3),
    parcels:s.parcels.map((p,i)=>({object_id:p.oid, prop_id:p.propId||null, county:p.county||s.county||null, situs:p.situs||null, point:pts[i]})),
    outline: nPts <= 6000 ? rings : null, outline_points:nPts};
}
function geometryIntact(s, g){ try {
  const u = new URL(shareURL(s)), q = u.searchParams;
  if(g.kind === "outline"){ const back = (q.get("sketch")||"").split(";").map(t=>t.split(",").map(Number));
    return back.length === s.sketchLL.length && g.vertices.length === s.sketchLL.length && back.every((p,i)=>Math.abs(p[0]-s.sketchLL[i][1]) < 2e-6 && Math.abs(p[1]-s.sketchLL[i][0]) < 2e-6); }
  if(g.kind === "parcels"){ const adds = (q.get("add")||"").split(";").filter(Boolean), ids = (q.get("ids")||"").split(",").filter(Boolean);
    return g.parcels.length === s.parcels.length && (s.parcels.length === 1 || (adds.length === s.parcels.length - 1 && ids.length === s.parcels.length)); }
  return true; } catch(_){ return false; } }

/* ===== Packet request (the gate: contact details in, packet by email) ===== */
function updPacketForm(){ updRec(); const n = LIST.length; $("#listOpt").hidden = !n; $("#listN").textContent = n; $("#pkListItem").hidden = !n; }
/* the brief is always open; "unlocked" only lets the page print as the packet PDF */
function unlockBrief(){ const was = ownersOpen(); document.body.classList.add("unlocked", "owners-open"); try { sessionStorage.setItem("asc_open", "1"); localStorage.removeItem("asc_open"); } catch(_){} /* this tab session only: a shared computer doesn't keep names open */
  if(!was && typeof current !== "undefined" && current){ try { drawSheet(current); renderReadout(current); renderBrief(current); if(typeof renderChecks === "function") renderChecks(current); } catch(_){} } }
/* Owner names from the appraisal roll stay pixelated until the visitor saves, exports or asks for something with an email.
   The real name is never put in the page while it's locked, so the blur can't be lifted. */
const ownersOpen = () => document.body.classList.contains("owners-open"); // kept across sites and visits; "unlocked" is the per-site packet
const maskWord = w => w.replace(/[A-Za-z0-9]/g, (c, i) => "ABCDEFGHJKLMNPRSTUVWXYZ"[(i * 13 + 5) % 23]);
const ownerMask = name => String(name).split(/\s+/).map(w => "█".repeat(Math.min(w.length, 9))).join(" ");
function ownerHTML(name){ if(!name) return ""; if(ownersOpen()) return esc(name); if(window.LotMap) return "<span class=\"own-lock\">Appraisal name hidden until packet opened</span>";
  return `<span class="own-lock" title="Save or export this site to see the owner of record"><span aria-hidden="true">${esc(maskWord(String(name)))}</span><span class="vh">Owner name shows once you save or export</span></span>`; }
const ownerTxt = name => !name ? name : ownersOpen() ? name : window.LotMap ? "Name hidden" : ownerMask(name);
/* one request row for both the packet (PDF) and the survey quote; d = the visitor's answers */
function buildRequest(d, mode){
  const s = current, rec = s ? recommend(s) : null, L = s ? s.layers : {};
  const clip = (v,n) => v == null || v === "" ? null : String(v).slice(0,n);
  const siteRef = s ? (s.sample ? "sample:"+s.sampleId : s.pin ? `pin (no parcel): ${s.center.lat.toFixed(6)}, ${s.center.lng.toFixed(6)}` : s.sketch ? `outline drawn on the screen, ${s.sketchLL.length} corners` : (s.situs || s.input)) : null;
  // the estimator reopens exactly what the client screened: every corner of an outline, every selected parcel
  const geometry = s && !s.sample ? tractGeometry(s) : null;
  if(geometry && !geometryIntact(s, geometry)) return {error:"The outline didn't save completely. Please draw it again, then send the request."};
  const list = d.withList && LIST.length ? LIST.slice(-30).map(x=>({title:String(x.title).slice(0,120), url:String(x.url).slice(0,2000), acres:x.acres})) : [];
  const p0 = s && s.parcels && s.parcels.length === 1 ? s.parcels[0] : null;
  const record = p0 && !s.sketch ? { legal: clip(s.legal, 300), deed: deedRef(p0, s.county), deed_date: p0.deed && p0.deed.date || null, deed_source: p0.deed && p0.deed.src || null,
    appraisal_year: p0.deed && p0.deed.yr || null, plat: s.plat ? clip(platLine(s.plat), 300) : null } : null;
  const t = L.terrain && L.terrain.status==="ok" ? L.terrain : null, dirt = t ? dirtAnswer(s) : null;
  const packet = { v:3, page:"screen", mode, record, link: s ? shareURL(s) : null, geometry, screen_no: s ? screenNo(s) : null, title: s ? String(s.title).slice(0,160) : null, stage:STAGE, type:TYPE, list,
    failed_layers: s && !s.sample ? Object.keys(L).filter(k=>L[k] && L[k].status==="fail") : [], unmapped_layers: s && !s.sample ? Object.keys(L).filter(k=>L[k] && L[k].status==="none") : [],
    fema_effective: L.flood && L.flood.firm ? L.flood.firm.eff : null,
    entered: s ? clip(s.input, 300) : null, matched: s ? clip(s.pin ? "no parcel at pin" : s.sketch ? "sketched outline" : s.situs || s.title, 300) : null, tract_confirm: d.tract || (s && s.confirm) || null,
    parent: s && s.parent ? {prop_id:s.parent.propId, acres:+s.parent.acres.toFixed(2)} : null,
    acreage: s ? acreage(s).rows.map(([l,v])=>({source:l, acres:+v.toFixed(3)})) : [], acreage_gap: s ? acreage(s).gap : null,
    road_touch: L.road && L.road.status==="ok" ? L.road.touches : null, access_verified: false,
    owner: s && s.parcels && s.parcels.length ? s.parcels.map(p=>p.owner||null) : null,
    adjoiners: s && !s.pin && !s.sample ? adjoinersOf(s).slice(0,40).map(n=>({prop_id:n.propId||null, owner:n.owner||null, legal:clip(n.legal,300), deed:deedRef(n, s.county), shared_ft:Math.round(n.adjoins)})) : [],
    roads: s && s._roadLabels ? s._roadLabels : [],
    dirt: dirt && dirt.ok ? {cut_cy:Math.round(dirt.cut), fill_cy:Math.round(dirt.fill), band_cy:dirt.band, loads:dirt.loads, relief_ft:+t.relief.toFixed(1), cell_ft:t.cellFt} : null,
    findings: s ? quoteFindings(s) : [], source: {came_from: FOR || "direct", first_tool: "site_screen", page: ON_SITE ? location.pathname : "preview"} };
  const suggested = rec ? (rec.pri===SURVEYS.none ? (rec.add?rec.add.key:"unsure") : rec.pri.key) : null;
  return { kind:"request", trap: spamTrap(d), mode, goal:(mode==="quote"?"quote:":mode==="watch"?"watch:":"packet:")+STAGE, site_type:TYPE || (s&&s.sample?s.type:null), survey: mode==="quote" && d.need ? d.need : suggested,
    location: clip(siteRef, 400), lat: s ? +s.center.lat.toFixed(6) : null, lng: s ? +s.center.lng.toFixed(6) : null, acres: s && !s.pin ? +s.acres.toFixed(2) : null,
    flood_zones: L.flood && L.flood.status==="ok" ? clip(L.flood.zonesOnTract.join(", ") || "Not established", 200) : null, pct_outside_floodplain: L.flood && L.flood.status==="ok" && !floodUncertain(L.flood) ? +((1-L.flood.shareSFHA)*100).toFixed(1) : null,
    county: s ? clip(s.counties?.join(" / ")||s.county,80) : null, legal: s ? clip(s.legal,1000) : null, prop_id: s ? clip(s.parcels?.length>1 ? String(s.parcels[0].propId||s.parcels[0].oid)+" and "+(s.parcels.length-1)+" more" : s.propId,80) : null, is_sample: !!(s && s.sample),
    name: d.name.slice(0,200), email: d.email.slice(0,320), phone: clip(d.phone,40), company: clip(d.company,200), note: clip(d.note,1000),
    role: clip(d.role,60), timing: clip(d.timing,60), wants_records: !!d.records, wants_proposal: mode==="quote", packet,
    table_a: d.table_a && d.table_a.length ? d.table_a.slice(0,30) : null, prior_survey: clip(d.prior,20) };
}
/* send a row the way the page is set up: Webflow's hidden form on txasc.com, nothing off the site or in test mode */
/* Spam trap. Each form carries a field people never see (hp_extra); bots that fill every field fill it.
   A request sent within a few seconds of the page opening is a bot too, since a person has to screen a site first.
   A trapped request looks sent to the bot and goes nowhere. */
const PAGE_T0 = Date.now(), TRAP_MS = 4000;
function spamTrap(d, now = Date.now(), t0 = PAGE_T0){
  if(d && String(d.hp_extra || "").trim()) return "field";
  if(now - t0 < TRAP_MS) return "fast";
  return null; }
async function sendRequest(row){
  if(row.trap){ track("spam_trap", {why:row.trap}); await sleep(600); return false; }
  const requestSite=current;
  const dry = DRY || /^TEST\b/i.test(row.name);
  const wf = webflowForm();
  if(dry) await sleep(500);
  else if(wf) await sendWebflow(wf, requestFields(row, current));
  else if(ON_SITE) throw new Error("Site Screen request form missing"); // on txasc.com a request must never vanish silently
  else await sleep(200); // GitHub preview: nothing is sent
  if(window.LotMap && current!==requestSite)throw new Error("The selected site changed. Reopen the packet for the current site.");
  unlockBrief();
  try { sessionStorage.setItem("asc_contact", JSON.stringify({name:row.name, email:row.email, company:row.company||"", phone:row.phone||"", role:row.role||""})); } catch(_){}
  prefillContact(); // the packet form picks up what the quote or watch form already asked for
  return dry;
}
const validEmail = v => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v||"");
async function submitRequest(e){
  e.preventDefault(); const f = e.target, err = $("#reqErr"); err.hidden = true;
  const d = Object.fromEntries(new FormData(f).entries());
  if(!d.name || !validEmail(d.email)){ err.textContent = "Please add your name and a valid email. The rest is optional."; err.hidden = false; return; }
  const s = current, row = buildRequest(d, "packet");
  if(row.error){ err.textContent = row.error; err.hidden = false; return; }
  const btn = f.querySelector("button[type=submit]"); btn.disabled = true; btn.textContent = "Opening…";
  try {
    const dry = await sendRequest(row);
    track("packet_request", {county:row.county||"none", acres_band:acreBand(row.acres), survey:row.survey||"none"});
    f.hidden = true; $("#doneEmail").textContent = d.email; $("#doneH").textContent = s ? `The packet for ${s.title} is ready to download.` : "Your request is in.";
    $("#reqDone").hidden = false; if(!window.STAGE_ASK) $("#reqDone").focus(); unlockBrief(); toast(dry ? "Test mode: nothing was sent." : "Packet ready to download.");
  } catch(ex){
    err.innerHTML = `The request didn't go through. Please email <a href="mailto:surveytx@txasc.com?subject=${encodeURIComponent("Site Screen packet: "+(s?s.title:"site"))}&body=${encodeURIComponent((s?shareURL(s)+"\n\n":"")+(d.note||""))}">surveytx@txasc.com</a> or call (469) 317-0250.`; err.hidden = false;
  } finally { btn.disabled = false; btn.textContent = "Download the packet"; }
}

/* The page on txasc.com carries a hidden native Webflow form ("Site Screen request").
   The request goes through it, so it lands in Webflow's form submissions and the site's notification email.
   Off the site (the GitHub preview) there is no form and nothing is sent. */
const tc = v => v ? String(v).toLowerCase().replace(/\b[a-z]/g, c=>c.toUpperCase()) : "";
function webflowForm(){ return document.querySelector('form[data-name="Site Screen request"]'); }
function requestFields(row, s){
  const P = row.packet || {}, yn = v => v ? "Yes" : "No", lines = [];
  if(P.record){ const r = P.record; if(r.legal) lines.push("Legal (appraisal): " + r.legal); if(r.deed) lines.push("Deed: " + r.deed + (r.deed_date ? " (" + r.deed_date + ")" : "")); if(r.plat) lines.push("Plat: " + r.plat); }
  if(P.acreage && P.acreage.length) lines.push("Acreage: " + P.acreage.map(a=>a.source + " " + a.acres).join("; ") + (P.acreage_gap ? " | " + P.acreage_gap : ""));
  if(P.owner && P.owner.some(Boolean)) lines.push("Owner of record: " + P.owner.filter(Boolean).join("; "));
  if(P.adjoiners && P.adjoiners.length) lines.push("Adjoiners: " + P.adjoiners.slice(0,12).map(a=>(a.owner||"owner not listed") + (a.deed ? " [" + a.deed + "]" : "") + " " + a.shared_ft + " ft").join("; ") + (P.adjoiners.length > 12 ? "; +" + (P.adjoiners.length-12) + " more" : ""));
  if(P.roads && P.roads.length) lines.push("Roads: " + P.roads.slice(0,6).map(r=>r.name + (r.row_ft ? " (" + r.row_ft + " ft ROW" + (r.row_src ? ", " + r.row_src : "") + ")" : "")).join("; "));
  if(P.road_touch != null) lines.push("Mapped road within ~100 ft: " + yn(P.road_touch) + " (not legal access)");
  if(P.fema_effective) lines.push("FEMA map effective: " + P.fema_effective);
  if(P.failed_layers && P.failed_layers.length) lines.push("Layers that did not load: " + P.failed_layers.join(", "));
  if(P.tract_confirm) lines.push("Tract check: " + P.tract_confirm);
  if(P.dirt) lines.push("Dirt estimate (public lidar, one plane on the natural fall): about " + P.dirt.cut_cy + " CY cut and " + P.dirt.fill_cy + " CY fill, about " + P.dirt.loads + " truckloads");
  if(P.findings && P.findings.length) lines.push("From the screen: " + P.findings.join("; "));
  if(row.table_a) lines.push("Table A items asked for: " + row.table_a.join(", "));
  if(row.prior_survey) lines.push("Earlier survey: " + ({yes:"client has a copy", seller:"seller may have one", no:"no or not sure"}[row.prior_survey] || row.prior_survey));
  if(row.mode === "watch") lines.push("Asked to watch this site for public-record changes (preview; no alerts are sent yet)");
  return {
    "Name": row.name, "Email": row.email, "Phone": row.phone || "", "Company": row.company || "",
    "Role": row.role || "", "Timing": row.timing || "", "Wants": row.wants_proposal ? "Survey quote: " + (NEED_NAME[row.survey] || row.survey || "not sure") : row.mode === "watch" ? "Watch this site" : "Packet",
    "Wants-Records": yn(row.wants_records), "Note": row.note || "",
    "Site": row.location || "", "Screen-No": P.screen_no || "", "County": tc(row.county), "Acres": row.acres == null ? "" : String(row.acres),
    "Coordinates": row.lat == null ? "" : row.lat + ", " + row.lng, "Appraisal-ID": row.prop_id || "",
    "Flood": row.flood_zones ? row.flood_zones + (row.pct_outside_floodplain != null ? " | about " + row.pct_outside_floodplain + "% outside mapped floodplain (approximate)" : "") : "",
    "Suggested-Survey": row.survey || "", "Stage": STAGE, "Site-Type": row.site_type || "", "Came-From": FOR || "direct",
    "Reopen-Link": P.link || "", "Short-List": (P.list||[]).map(x=>x.title + " | " + x.url).join("\n"),
    "Record-Notes": lines.join("\n").slice(0, 4000)
  };
}
function sendWebflow(form, fields){
  const wrap = form.parentElement, done = wrap.querySelector(".w-form-done"), fail = wrap.querySelector(".w-form-fail");
  [done, fail].forEach(x=>{ if(x) x.style.display = "none"; }); form.style.display = "";
  form.querySelectorAll("input[data-asc]").forEach(x=>x.remove());
  Object.entries(fields).forEach(([k,v])=>{ const i = document.createElement("input"); i.type = "hidden"; i.name = k; i.setAttribute("data-name", k); i.setAttribute("data-asc", "1"); i.value = v == null ? "" : String(v); form.appendChild(i); });
  return new Promise((ok, no)=>{
    const t0 = Date.now(), seen = x => x && x.style.display && x.style.display !== "none";
    (function wait(){ if(seen(done)) return ok(); if(seen(fail)) return no(new Error("webflow form failed")); if(Date.now() - t0 > 20000) return no(new Error("timeout")); setTimeout(wait, 150); })();
    const b = form.querySelector('[type="submit"]'); if(b) b.click(); else if(form.requestSubmit) form.requestSubmit(); else form.submit();
  });
}
/* Hand the screen to the quote form on /contact so nothing is typed twice */

function quoteHandoff(){ const s = current; if(!s) return;
  const L = s.layers || {}, rec = recommend(s);
  const h = { title: s.sample ? "" : String(s.title).slice(0,160), loc: s.sample ? "" : (s.situs || `${s.center.lat.toFixed(6)}, ${s.center.lng.toFixed(6)}`), county: tc(s.county),
    acres: s.pin || s.sample ? null : +s.acres.toFixed(2), flood: L.flood && L.flood.status==="ok" ? (L.flood.zonesOnTract.join(", ") || "Not established") : "", link: s.sample ? "" : shareURL(s),
    no: screenNo(s), survey: FOR ? FOR_MAP[FOR][0] : rec.pri===SURVEYS.none ? (rec.add?rec.add.key:"unsure") : rec.pri.key };
  try { sessionStorage.setItem("asc_screen", JSON.stringify(h)); } catch(_){}
  track("quote_click", {county:h.county||"none", acres_band:acreBand(h.acres), survey:h.survey});
}
/* ===== Survey quote: four short steps, pre-filled from the screen ===== */
const NEEDS = [["boundary","Boundary survey"],["alta","ALTA/NSPS land title survey"],["topo","Topographic survey"],["construction","Construction staking"],["elevation","Elevation certificate"],["plat","Platting or an ETJ release description"],["unsure","Not sure, tell me what fits"]];
const NEED_NAME = Object.fromEntries(NEEDS);
let QSTEP = 1, QFROM = "link";
function suggestedNeed(s){ if(FOR) return FOR_MAP[FOR][0]; if(!s) return "unsure"; const r = recommend(s); return r.pri===SURVEYS.none ? (r.add ? r.add.key : "unsure") : r.pri.key; }
/* the few findings an estimator wants first, worded as plain facts */
function quoteFindings(s){ if(!s || !s.layers) return []; const L = s.layers, out = [];
  const f = L.flood; if(f && f.status==="ok"){ if(f.shareSFHA > 0.005) out.push(`mapped floodplain on about ${fmt(f.shareSFHA*100,0)}% (FEMA)`); else if(f.unstudied) out.push("FEMA map unstudied here"); }
  const w = L.wet; if(w && w.status==="ok" && wetPositive(w)) out.push(`mapped wetland on about ${wetPercent(w)} (NWI)`);
  const t = L.terrain; if(t && t.status==="ok" && t.relief >= 10) out.push(`about ${fmt(t.relief,0)} ft of relief (public lidar)`);
  const r = L.road; if(r && r.status==="ok" && !r.touches) out.push("no mapped road touches the tract");
  const j = L.juris; if(j && j.status==="ok") out.push(j.name ? `inside ${j.name} city limits` : "outside mapped city limits");
  if(s.refs && s.refs.abstract && !s.refs.platted) out.push("unplatted abstract land per the appraisal record");
  if(s.added && s.added.length) out.push(`assemblage of ${s.parcels.length} appraisal parcels`);
  const g = s.extra && s.extra.gov; if(g && g.etj && g.etj.status==="ok" && g.etj.name && !(j && j.status==="ok" && j.name)) out.push(`about ${fmt(g.etj.mi,1)} mi from ${g.etj.name} city limits (possible ETJ)`);
  return out.slice(0,7); }
function openQuote(from, need){ QFROM = from || "link"; const sec = $("#quote"); sec.hidden = false; $("#qForm").hidden = false; $("#qDone").hidden = true;
  fillQuote(need); qGo(1); window.LotQuote?.open(need); sec.scrollIntoView({behavior:"smooth", block:"start"}); if(current) quoteHandoff();
  // keyboard and screen-reader users land in the form that just opened
  if(!window.LotQuote) setTimeout(() => { const f = sec.querySelector('.q-step:not([hidden]) input:not([type=hidden]), .q-step:not([hidden]) select, .q-step:not([hidden]) textarea'); try { (f || sec).focus({preventScroll:true}); } catch(_){} }, 450);
  track("quote_open", {from:QFROM, county:current&&current.county||"none", acres_band:current&&!current.pin?acreBand(current.acres):"none"}); }
function resetQuote(){ const sec = $("#quote"); if(!sec) return; sec.hidden = true; const f = $("#qForm"); if(f){ f.reset(); f.hidden = false; } $("#qDone").hidden = true; QSTEP = 1; }
function fillQuote(need){ const s = current, f = $("#qForm");
  $("#qFor").innerHTML = s ? `For: <b>${esc(s.sample ? s.title + " (sample)" : headTitle(s))}</b>${!s.pin?` · ${esc(s.sample?acTxt(s.acres)+" ac":acreLine(s))}`:""}${s.county?` · ${esc(titleCase(s.county))} County`:""} <a href="#console" class="q-edit">Screen a different site</a>` : `No site screened yet. <a href="#console" class="q-edit">Screen one first</a>, or describe it in ${window.LotQuote?"the note":"step 3"}.`;
  const fs = s ? quoteFindings(s) : []; $("#qFrom").hidden = !fs.length; $("#qFrom").textContent = fs.length ? "From your screen: " + fs.join(" · ") : "";
  const sug = need || suggestedNeed(s);
  $("#qNeed").innerHTML = NEEDS.map(([k,l])=>`<label class="q-opt"><input type="radio" name="need" value="${k}"${k===sug?" checked":""}><span>${esc(l)}${k===sug && !need?` <i>suggested from your screen</i>`:""}</span></label>`).join(""); updAlta();
  $("#qStages").innerHTML = STAGES.map(([k,l])=>`<button type="button" class="chip" data-k="${k}" aria-pressed="${k===STAGE}">${l}</button>`).join("");
  const showTract = !!(s && !s.sample && !s.pin); $("#qTractH").hidden = !showTract; $("#qTract").hidden = !showTract;
  if(showTract && s.confirm){ const r = f.querySelector(`input[name="tract"][value="${s.confirm}"]`); if(r) r.checked = true; }
  try { const c = JSON.parse(sessionStorage.getItem("asc_contact")||"null"); if(c) ["name","email","phone","company"].forEach(k=>{ if(c[k] && !f.elements[k].value) f.elements[k].value = c[k]; }); } catch(_){} }
function qGo(n){ QSTEP = n; document.querySelectorAll("#qForm .q-step").forEach(x=>{ x.hidden = +x.dataset.step !== n; });
  const qc = $("#qCount"), rv = $("#qReview"); if(qc) qc.textContent = `Step ${n} of 4`; $("#qBack").hidden = n===1; $("#qNext").hidden = n===4; $("#qSend").hidden = n!==4; $("#qErr").hidden = true;
  if(n===4 && rv) rv.innerHTML = qReviewHTML(); window.LotQuote?.paint(); track("quote_step", {step:n}); }
/* a step marked data-only="alta" is passed over unless that survey is picked */
const qStep = n => document.querySelector(`#qForm .q-step[data-step="${n}"]`);
function qTurn(n, by){ const need = qData().need; do n += by; while(n > 1 && n < 4 && qStep(n).dataset.only && qStep(n).dataset.only !== need); return Math.max(1, Math.min(4, n)); }
const TABLE_A = [["1","Monuments set or found at the corners"],["2","Street address"],["3","Flood zone from the FEMA map"],["4","Gross land area"],["6","Zoning information the lender supplies"],["7a","Building outside dimensions"],["7b1","Building square footage"],["7c","Building height"],["8","Visible features (signs, paving, fences)"],["9","Parking spaces and striping"],["11a","Utilities from plans and surface marks"],["11b","Utilities with a locate request"],["13","Adjoining owners' names"],["14","Distance to the nearest intersecting street"],["16","Signs of recent earth moving"],["17","Proposed street right-of-way changes"],["18","Wetland flags placed by a consultant"],["19","Off-site easements"]];
function qData(){ const fd = new FormData($("#qForm")), d = Object.fromEntries(fd.entries()); d.records = !!d.records; d.table_a = fd.getAll("ta"); delete d.ta; return d; }
function updAlta(){ const v = ($("#qForm").querySelector('input[name="need"]:checked')||{}).value, box = $("#qAlta"); if(box) box.hidden = v !== "alta"; }
function qReviewHTML(){ const d = qData(), s = current, fs = s ? quoteFindings(s) : [];
  const row = (k,v) => v ? `<dt>${esc(k)}</dt><dd>${v}</dd>` : "";
  return row("Site", s ? esc(s.sample ? s.title+" (sample)" : headTitle(s)) + (s.pin ? "" : " · " + esc(s.sample?acTxt(s.acres)+" ac":acreLine(s))) : "Described in your note")
    + row("Survey", esc(NEED_NAME[d.need]||"Not sure") + (d.records ? ", with deed and plat research" : ""))
    + row("Table A", d.need==="alta" && d.table_a.length ? esc(d.table_a.join(", ")) : "")
    + row("Earlier survey", d.need==="alta" && d.prior ? esc({yes:"Yes, they have a copy", seller:"The seller may have one", no:"No or not sure"}[d.prior]) : "")
    + row("Stage", esc((STAGES.find(x=>x[0]===STAGE)||["",""])[1]))
    + row("Tract", d.tract ? esc({whole:"The whole parcel", more:"More than this parcel", part:"Only part of it", unsure:"Not sure yet"}[d.tract]) : "")
    + row("From the screen", fs.length ? esc(fs.join("; ")) : "")
    + row("Contact", esc([d.name, d.email, d.phone, d.company].filter(Boolean).join(" · ")))
    + row("Note", d.note ? esc(d.note) : ""); }
function qCheck(n){ const d = qData(), err = $("#qErr"), say = m => { err.textContent = m; err.hidden = false; return false; };
  const has = k => !!qStep(n).querySelector(`[name="${k}"]`); // each step checks the fields it holds
  if(has("need") && !d.need) return say("Pick the survey you need, or Not sure.");
  if(has("tract") && current && !current.sample && !current.pin && !d.tract) return say("Please tell us whether this is the tract you mean, so nobody scopes the wrong land.");
  if(has("name") && (!d.name || !validEmail(d.email))) return say("Please add your name and a valid email. Phone is optional.");
  return true; }
async function sendQuote(e){ e.preventDefault(); if(QSTEP !== 4 || !qCheck(4)) return; const d = qData(), err = $("#qErr"); err.hidden = true;
  if(current && d.tract) current.confirm = d.tract;
  const row = buildRequest(d, "quote"); if(row.error){ err.textContent = row.error; err.hidden = false; return; }
  const btn = $("#qSend"); btn.disabled = true; btn.textContent = "Sending…";
  try { const dry = await sendRequest(row);
    track("quote_sent", {need:d.need, from:QFROM, county:row.county||"none", acres_band:acreBand(row.acres)});
    $("#qDoneReview").innerHTML = qReviewHTML(); $("#qDoneEmail").textContent = d.email; $("#qDoneH").textContent = DRY ? "Review request completed. Nothing sent." : current ? `Your request for ${current.sample?current.title:headTitle(current)} is in.` : "Your request is in.";
    $("#qForm").hidden = true; $("#qDone").hidden = false; $("#qDone").focus(); toast(dry ? "Test mode: nothing was sent." : "Request sent.");
  } catch(ex){ err.innerHTML = `The request didn't go through. Please email <a href="mailto:surveytx@txasc.com?subject=${encodeURIComponent("Survey quote: "+(current?current.title:"site"))}&body=${encodeURIComponent((current?shareURL(current)+"\n\n":"")+(d.note||""))}">surveytx@txasc.com</a> or call (469) 317-0250.`; err.hidden = false; }
  finally { btn.disabled = false; btn.textContent = "Send the request"; } }
function initQuote(){ const f = $("#qForm"); if(!f) return;
  $("#qNext").addEventListener("click", ()=>{ if(qCheck(QSTEP)) qGo(qTurn(QSTEP, 1)); });
  $("#qBack").addEventListener("click", ()=>qGo(qTurn(QSTEP, -1)));
  $("#qStages").addEventListener("click", e=>{ const b = e.target.closest(".chip"); if(!b) return; setStage(b.dataset.k); document.querySelectorAll("#qStages .chip").forEach(c=>c.setAttribute("aria-pressed", String(c.dataset.k===STAGE))); });
  f.addEventListener("submit", sendQuote);
  $("#qTableA").innerHTML = TABLE_A.map(([k,l])=>`<label class="check"><input type="checkbox" name="ta" value="${k}"> <b>${k}</b> ${esc(l)}</label>`).join("");
  $("#qNeed").addEventListener("change", updAlta);
  f.addEventListener("keydown", e=>{ if(e.key==="Enter" && e.target.tagName==="INPUT" && QSTEP<4){ e.preventDefault(); $("#qNext").click(); } });
  $("#qAgain").addEventListener("click", ()=>{ resetQuote(); $("#loc").focus(); window.scrollTo({top:0, behavior:"smooth"}); }); }

/* ===== Bulk ===== */
async function runBulk(){
  const lines = $("#bulkText").value.split(/\n+/).map(x=>x.trim()).filter(Boolean).slice(0,30); if(!lines.length) return;
  const st = $("#bulkStatus"), btn = $("#bulkGo"), out = $("#bulkList"); btn.disabled = true;
  const res = lines.map(l=>({l, st:"queued", why:""}));
  const paint = () => { if(out){ out.hidden = false; out.innerHTML = res.map(r=>`<li class="b-${r.st}"><b>${{queued:"Queued",run:"Screening",added:"Added",partial:"Added, partial",failed:"Not added"}[r.st]}</b> ${r.st==="failed"?`<button type="button" class="linkbtn" data-open="${esc(r.l)}">${esc(r.l)}</button>`:`<span>${esc(r.l)}</span>`}${r.why?` <i>${esc(r.why)}</i>`:""}</li>`).join(""); } };
  paint();
  for(let i=0;i<lines.length;i++){
    st.textContent = `Screening ${i+1} of ${lines.length}…`; res[i].st = "run"; paint();
    const s = await screen(lines[i], {quiet:true});
    if(!s){ res[i].st = "failed"; res[i].why = ($("#noticeText").textContent || "not found").replace(/\.$/,""); }
    else if(s.pin){ res[i].st = "failed"; res[i].why = "no parcel at that point; open it to pick one or outline the tract"; }
    else { if(s._all) await s._all; if(s !== current){ res[i].st = "failed"; res[i].why = "interrupted"; }
      else { addCurrentToList(); const c = layerCounts(s); res[i].st = c.fail.length ? "partial" : "added"; res[i].why = c.fail.length ? `${nameList(c.fail)} not read` : ""; } }
    paint(); await sleep(200);
  }
  const n = k => res.filter(r=>r.st===k).length, added = n("added") + n("partial");
  btn.disabled = false; st.textContent = `${added} of ${lines.length} added to your short list${n("failed")?`, ${n("failed")} not added`:""}.`;
  note(null); $("#shortlist").scrollIntoView({behavior:"smooth"});
}

/* ===== View switching ===== */
function setView(v){ VIEW = v; $("#tabSheet").setAttribute("aria-selected", String(v==="sheet")); $("#tabModel").setAttribute("aria-selected", String(v==="model"));
  $("#sheetWrap").hidden = v!=="sheet"; $("#modelWrap").hidden = v!=="model"; $("#layers").hidden = v!=="sheet";
  cancelAnimationFrame(MODEL.raf); if(window.LotMap){pauseReviewModel();if(v==="model")requestReviewModel();if(current)LotMap.updateReadiness(current)}else if(v==="model"){ MODEL.auto = !matchMedia("(prefers-reduced-motion: reduce)").matches; modelLoop(); } }
const art = n => /^[AEIOU]/i.test(n) ? "an" : "a";
function updRec(){ const el = $("#pfRec"), hd = $("#resRec"); if(!el) return; if(!current || current.pin || current.sketch && !current.layers.flood){ el.hidden = true; if(hd) hd.hidden = true; return; }
  const r = recommend(current); el.hidden = false;
  const add = r.add ? r.add.name.toLowerCase().replace("alta/nsps","ALTA/NSPS") : null;
  el.innerHTML = r.pri===SURVEYS.none ? `<b>Next survey:</b> ${add?`${art(add)} ${esc(add)} once it's under contract.`:"none yet."} ${esc(r.why)}`
    : `<b>Next survey:</b> ${art(r.pri.name)} ${esc(r.pri.name)}${add?`, then ${art(add)} ${esc(add)}`:""}. ${esc(r.why)}`;
  if(hd){ hd.hidden = false; hd.innerHTML = (r.pri===SURVEYS.none ? `<b>Next survey:</b> ${add?`${art(add)} ${esc(add)} once it's under contract`:"none yet"}.`
    : `<b>Next survey:</b> ${art(r.pri.name)} ${esc(r.pri.name)}${add?`, then ${art(add)} ${esc(add)}`:""}.`); } }
function setType(k, silent){ TYPE = TYPE===k && !silent ? null : k; document.querySelectorAll("#types .chip").forEach(c=>c.setAttribute("aria-pressed", String(c.dataset.k===TYPE))); if(current && !silent) renderBrief(current); updRec(); }
function setStage(k){ STAGE = k; document.querySelectorAll("#stages .chip, #heroStages button").forEach(c=>c.setAttribute("aria-pressed", String(c.dataset.k===STAGE))); if(current) renderBrief(current); updRec(); }

/* ===== Surveyor's worklist: the layer jobs told as the steps a surveyor takes ===== */
const WF_ICO = {
  search:'<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5"/><path class="a" d="M8 10.5h5"/>',
  pen:'<path d="M4 20l1-4L16 5l3 3L8 19z"/><path class="a" d="M3 21h9"/>',
  wave:'<path class="a" d="M2 15c2.5-2 4.5-2 7 0s4.5 2 7 0 4.5-2 6 0"/><path d="M2 10c2.5-2 4.5-2 7 0s4.5 2 7 0 4.5-2 6 0"/>',
  drop:'<path d="M12 3c3 4 6 7.5 6 11a6 6 0 0 1-12 0c0-3.5 3-7 6-11z"/><path class="a" d="M9 15a3 3 0 0 0 3 3"/>',
  layers:'<path d="M12 3l9 5-9 5-9-5z"/><path class="a" d="M3 13l9 5 9-5"/>',
  contour:'<path d="M3 17c3-5 6-7 9-7s6 2 9 7"/><path class="a" d="M6 17c2-3 4-4 6-4s4 1 6 4"/><path d="M3 20h18"/>',
  bolt:'<path d="M13 2L5 13h6l-1 9 8-12h-6z"/>',
  road:'<path d="M8 3L5 21M16 3l3 18"/><path class="a" d="M12 4v3M12 10v3M12 16v3"/>',
  sheet:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M16 4v16"/><path class="a" d="M6 15l3-5 3 3 2-3"/>'
};
const WF = [
  {id:"rec",   t:"Researching the record",       d:"Appraisal roll and legal description", keys:["parcel"], ico:"search"},
  {id:"sketch",t:"Preparing the tract sketch",   d:"Outline from county appraisal mapping", keys:["parcel"], ico:"pen"},
  {id:"flood", t:"Checking the flood map",       d:"FEMA National Flood Hazard Layer",      keys:["flood"],  ico:"wave"},
  {id:"water", t:"Tracing water and wetlands",   d:"USFWS NWI and USGS NHD",                keys:["wet","water"], ico:"drop"},
  {id:"soils", t:"Reading the soils",            d:"NRCS SSURGO",                           keys:["soils"],  ico:"layers"},
  {id:"topo",  t:"Gathering the topo",           d:"USGS 3DEP public lidar",                keys:["terrain"],ico:"contour"},
  {id:"power", t:"Checking roads, power and city limits",d:"TxDOT roads, HIFLD lines, TxGIO city limits", keys:["road","power","juris"], ico:"bolt"},
  {id:"exhibit",t:"Drafting the exhibit",        d:"Laying it out on the ASC sheet",        keys:"all",      ico:"sheet"}
];
const LST = {}, MON_T = {}, WF_T = {};
/* a sketched outline has no appraisal record: once its layers start, the record steps count as done */
function lst(k){ const v = LST[k] || "idle"; if(k==="parcel" && v==="idle" && current && current.sketch && STEPS.some(([x])=>x!=="parcel" && LST[x] && LST[x]!=="idle")) return "ok"; return v; }
function wfState(step){
  const keys = step.keys === "all" ? STEPS.map(x=>x[0]) : step.keys, st = keys.map(lst);
  if(step.keys === "all"){ if(st.every(x=>x==="idle")) return "idle"; return st.some(x=>x==="wait"||x==="idle") ? (lst("parcel")==="ok"||lst("parcel")==="na"?"wait":"idle") : st.some(x=>x==="fail") ? "part" : "ok"; }
  if(st.some(x=>x==="wait")) return "wait"; if(st.every(x=>x==="idle")) return "idle";
  if(st.every(x=>x==="ok"||x==="na")) return "ok"; return st.some(x=>x==="ok"||x==="na") ? "part" : "fail";
}
const WF_SRC_NAME = {road:"road map", wet:"wetlands map", water:"stream map", power:"transmission map", juris:"city limits map"};
function wfDetail(step, s){
  if(!s) return step.d;
  if(Array.isArray(step.keys) && step.keys.length > 1){ const miss = step.keys.filter(k=>lst(k)==="fail").map(k=>WF_SRC_NAME[k]||k);
    if(miss.length){ const rest = wfDetail0(step, s); return (rest && rest !== step.d ? rest + ", " : "") + miss.join(", ") + " not read this time"; } }
  return wfDetail0(step, s); }
function wfDetail0(step, s){ const L = s.layers, ok = k => L[k] && L[k].status==="ok", r = s.refs || {};
  switch(step.id){
    case "rec": return s.sample ? "Illustrative sample record" : s.pin ? "No appraisal parcel at the pin" : s.sketch ? "Sketched outline, no record attached" : [s.propId && "ID " + s.propId, r.abstract && "Abstract " + r.abstract, r.lot && "Lot " + r.lot, r.block && "Block " + r.block].filter(Boolean).slice(0,3).join(", ") || (s.county ? titleCase(s.county) + " County roll" : step.d);
    case "sketch": return s.pin ? `${PIN_R}-ft circle around the pin` : `${acTxt(s.acres)} acres ±, ${s.rings.reduce((t,x)=>t+x.length,0)} vertices`;
    case "flood": return ok("flood") ? floodFinding(L.flood) + (L.flood.panel && !s.sample ? `, ${L.flood.panel}` : "") + (L.flood.firm && L.flood.firm.eff && !s.sample ? `, map effective ${L.flood.firm.eff}` : "") : step.d;
    case "water": return ok("wet") || ok("water") ? [ok("wet") ? (wetPositive(L.wet) ? `~${fmt(L.wet.share*100,1)}% mapped wetland` : "No mapped wetland on tract") : null, ok("water") ? (L.water.crossing ? "stream touches tract" : "no mapped stream across") : null].filter(Boolean).join(", ") : step.d;
    case "soils": return ok("soils") && L.soils.units[0] ? `${L.soils.units[0].name.split(",")[0]}, group ${L.soils.units[0].hyd||"n/a"}` : step.d;
    case "topo": return ok("terrain") ? `${fmt(L.terrain.min,0)}–${fmt(L.terrain.max,0)} ft, ${s._contourIv||"–"}-ft contours` : step.d;
    case "power": return [ok("power") ? (L.power.nearest ? lineDistText(L.power.nearest.d, true).toLowerCase() : "no line nearby") : null, ok("juris") ? (L.juris.name ? titleCase(L.juris.name) : L.juris.text || "outside city limits") : null, ok("road") ? roadText(L.road,true) : null].filter(Boolean).join(", ") || step.d;
    case "exhibit": { const c = layerCounts(s); return wfState(step)==="ok" ? `Sheet 1 of 1, ${screenNo(s)}` : c.fail.length ? `${c.r} of ${c.n} layers on the sheet, ${nameList(c.fail)} not read` : step.d; }
  }
  return step.d;
}
function wfHTML(step, s, compact, st){
  st = st || wfState(step); const t = WF_T[step.id];
  const ms = st==="wait" ? "on it" : st==="ok" ? (t && +t >= 0.2 ? t + " s" : "done") : st==="part" ? "partial" : st==="fail" ? "not read" : "queued";
  return `<li class="wf ${st}" data-id="${step.id}"><span class="wf-ico" aria-hidden="true"><svg viewBox="0 0 24 24">${WF_ICO[step.ico]}</svg></span>
    <span class="wf-txt"><span class="wf-t">${esc(step.t)}</span>${compact?"":`<span class="wf-d">${esc(st==="idle"||st==="wait"?step.d:wfDetail(step, s))}</span>`}</span><span class="wf-ms">${ms}</span></li>`;
}
/* the worklist plays in order, one step at a time, so it reads like a surveyor working down the list */
let WF_SHOWN = 0, WF_TICK = 0;
function wfShown(i){ const real = wfState(WF[i]); if(i < WF_SHOWN) return real; if(i === WF_SHOWN && WF.some(w=>wfState(w)!=="idle")) return "wait"; return "idle"; }
function wfAdvance(){ WF_TICK = 0; if(WF_SHOWN >= WF.length) return; const r = wfState(WF[WF_SHOWN]);
  if(r === "ok" || r === "part" || r === "fail"){ WF_SHOWN++; paintWorkflow(); }
  if(WF_SHOWN < WF.length && WF.some(w=>wfState(w)!=="idle")) WF_TICK = setTimeout(wfAdvance, matchMedia("(prefers-reduced-motion: reduce)").matches || (current && current._done) ? 40 : 420); }
function renderWorkflow(){
  WF.forEach(w=>{ const st = wfState(w); if(st==="wait" && !WF_T["_"+w.id]) WF_T["_"+w.id] = performance.now(); if((st==="ok"||st==="part") && WF_T["_"+w.id] && !WF_T[w.id]) WF_T[w.id] = ((performance.now()-WF_T["_"+w.id])/1000).toFixed(1); });
  paintWorkflow(); if(!WF_TICK) WF_TICK = setTimeout(wfAdvance, 260); }
function paintWorkflow(){
  const s = current, sts = WF.map((w,i)=>wfShown(i)), done = sts.filter(x=>x==="ok"||x==="part"||x==="fail").length, busy = sts.some(x=>x==="wait");
  const row = (w,i,c) => wfHTML(w, s, c, sts[i]);
  const m = $("#monList"); if(m) m.innerHTML = WF.map((w,i)=>row(w,i,false)).join("");
  const strip = $("#wfStrip"); if(strip) strip.innerHTML = WF.map((w,i)=>row(w,i,true)).join("");
  const pct = Math.round(done/WF.length*100); document.querySelectorAll(".wf-bar i").forEach(b=>b.style.width = pct+"%");
  renderPanelHead();
  const c = s && !s.sample ? layerCounts(s) : null, fin = done===WF.length, full = fin && (!c || (!c.fail.length && !c.wait.length));
  const ms = $("#monState"); if(ms){ ms.textContent = busy ? `Working, ${done} of ${WF.length}` : full ? "Sheet complete" : fin ? `${c.r} of ${c.n} layers read` : "Builds as records come in"; ms.classList.toggle("run", busy); }
  paintPlates();
  const ww = document.querySelector(".wf-strip-wrap"); if(ww) ww.classList.toggle("done", full);
  const ws = $("#wfState"); if(ws) ws.textContent = busy ? `Step ${Math.min(done+1, WF.length)} of ${WF.length}, ${WF[Math.min(done, WF.length-1)].t}` : full ? "Sheet complete" : fin ? `${c.r} of ${c.n} layers read` : "";
}
function renderMonitor(){ renderWorkflow(); }
/* hero record plates: each lights as its public record is read */
const PLATE_WORD = {idle:"Ready", wait:"Reading", ok:"Read", na:"Not here", fail:"Not read", part:"Partial"};
function paintPlates(){ document.querySelectorAll("#shCols [data-k]").forEach(el=>{ const k = el.dataset.k;
  let st = k === "util" ? (current && current._checks && current._checks.water ? ({ok:"ok", wait:"wait", fail:"fail"}[current._checks.water.status] || "idle") : (current && LST.parcel && LST.parcel !== "idle" ? "wait" : "idle")) : lst(k);
  if(st === "none") st = "na"; el.dataset.st = st; const em = el.querySelector("em"); if(em) em.textContent = PLATE_WORD[st] || "Ready";
  const pv = el.querySelector(".pv"); if(pv) pv.textContent = st === "ok" && current ? plateValue(k, current) : ""; }); }
/* one short fact per plate, from the same layer the results show */
function plateValue(k, s){ const L = s.layers, X = s._checks || {}, ok = x => L[x] && L[x].status === "ok";
  try { switch(k){
    case "parcel": return s.pin ? "No parcel at pin" : acTxt(s.acres) + " acres";
    case "flood": return ok("flood") ? floodFinding(L.flood) : "";
    case "wet": return ok("wet") ? (wetPositive(L.wet) ? `~${fmt(L.wet.share*100,1)}% mapped` : "None mapped") : "";
    case "water": return ok("water") ? (L.water.crossing ? "Stream on tract" : "None across") : "";
    case "soils": return ok("soils") && L.soils.units[0] ? `Group ${L.soils.units[0].hyd || "n/a"} soils` : "";
    case "terrain": return ok("terrain") ? `${fmt(L.terrain.relief,0)} ft of relief` : "";
    case "road": return ok("road") ? (L.road.touches ? "Frontage mapped" : "None mapped") : "";
    case "power": return ok("power") ? (L.power.nearest ? lineDistText(L.power.nearest.d, true) : "None nearby") : "";
    case "juris": return ok("juris") ? (L.juris.name ? titleCase(L.juris.name) : L.juris.text ? (/outside/i.test(L.juris.text) ? "Unincorporated" : "Inside a city") : "Unincorporated") : "";
    case "util": { const w = X.water; return w && w.status === "ok" ? (w.water && w.water.length ? w.water[0].replace(/ \(CCN.*$/,"") : w.water ? "No provider mapped" : "") : ""; }
  } } catch(_){} return ""; }
function setStatus(key, st){
  LST[key] = st === "fail" ? "fail" : st;
  if(st==="wait") MON_T[key] = performance.now();
  renderWorkflow(); renderPanelHead();
}
function resetMonitor(){ STEPS.forEach(([k])=>{ LST[k] = "idle"; }); Object.keys(WF_T).forEach(k=>delete WF_T[k]); WF_SHOWN = 0; clearTimeout(WF_TICK); WF_TICK = 0; renderWorkflow(); renderPanelHead(); }
function renderPanelHead(){
  const pl = $("#panelLive"); if(!pl) return; const n = STEPS.length, ok = STEPS.filter(([k])=>LST[k]==="ok"||LST[k]==="na").length, busy = STEPS.some(([k])=>LST[k]==="wait") || (WF_SHOWN < WF.length && STEPS.some(([k])=>LST[k] && LST[k]!=="idle"));
  pl.textContent = busy ? `Reading, ${ok}/${n}` : `${ok}/${n} layers read`; pl.classList.toggle("busy", busy);
}

/* ===== Guide line and insights ===== */
let GUIDE_T = 0;
function guide(msg, cls){ const g = $("#guide"); if(!g) return; clearInterval(GUIDE_T); g.className = "guide" + (cls?" "+cls:"");
  if(matchMedia("(prefers-reduced-motion: reduce)").matches || msg.includes("<")){ g.innerHTML = msg; return; }
  let i = 0; g.textContent = ""; GUIDE_T = setInterval(()=>{ i += 2; g.innerHTML = esc(msg.slice(0,i)) + (i < msg.length ? '<span class="caret"></span>' : ""); if(i >= msg.length) clearInterval(GUIDE_T); }, 14); }
function guessKind(v){ v = v.trim(); if(!v) return null;
  if(/^-?\d{1,2}\.\d+\s*,\s*-?\d{2,3}\.\d+$/.test(v)) return "Coordinates recognized. Press Enter to screen that point.";
  if(/[23456789CFGHJMPQRVWX]{4,8}\+[23456789CFGHJMPQRVWX]{0,3}/i.test(v)) return "Plus code recognized. Press Enter to screen it.";
  if(appraisalId(v)) return CONFIG.idSearch ? "Appraisal ID recognized. Add the county if it's in more than one (\"Dallas CAD 00000101154000000\")." : "That looks like an appraisal ID. Search by ID isn't available yet: enter the street address, or drop a pin on the tract.";
  if(/^https?:\/\//i.test(v)) return /@-?\d|[?&](q|ll)=-?\d|!3d/.test(v) ? "Map link recognized. The screen reads the pin from it." : "If that link carries a pin, the screen reads it. Coordinates work best.";
  if(/\d/.test(v) && v.length > 8) return "Looks like an address. The screen finds the parcel at that address.";
  if(v.length > 3) return "Add a street number or city, or paste coordinates, for the best match.";
  return null; }
function hudCoord(c){ const h = $("#hudCoord"); if(h && c) h.textContent = `Lat ${c.lat.toFixed(5)}, Lng ${c.lng.toFixed(5)}`; }
function floodSide(s){ const f = s.layers.flood; if(!f || f.status!=="ok" || f.shareSFHA <= 0.005) return null;
  const sf = f.polys.filter(p=>p.sfha), [x0,y0,x1,y1] = bbox(s.rings), n = 40; let sx=0, sy=0, k=0;
  for(let i=0;i<n;i++) for(let j=0;j<n;j++){ const x = x0+(i+.5)*(x1-x0)/n, y = y0+(j+.5)*(y1-y0)/n; if(inTract(s,x,y) && sf.some(p=>inRings(x,y,p.rings))){ sx+=x; sy+=y; k++; } }
  if(!k || f.shareSFHA > 0.8) return null; const [cx,cy] = centroid(s.rings); const dx = sx/k-cx, dy = sy/k-cy;
  return Math.hypot(dx,dy) < Math.sqrt(s.areaSqft)*0.12 ? null : compass(dx,dy); }
function insights(s){
  const L = s.layers, out = [], ok = k => L[k] && L[k].status==="ok", type = TYPE || (s.sample ? s.type : null);
  if(ok("flood")){ const f = L.flood, side = floodSide(s);
    out.push(f.shareSFHA > 0.005 ? {c:"#5ab0ff", h:"Floodplain", p:`${fmt(f.shareSFHA*100,0)}% of the tract is in FEMA's 1% floodplain${side?`, mostly the ${side} side`:""}.${f.shareFloodway>0.005?` ${fmt(f.shareFloodway*100,0)}% is mapped floodway.`:""}`}
      : f.sfhaStrip ? {c:"#5ab0ff", h:"Floodplain", p:"A thin strip of FEMA's 1% floodplain touches the tract, under 1% of it."}
      : {c:"#79b6ef", h:"Floodplain", p:floodOut(f)+"."}); }
  else if(L.flood && L.flood.status==="none") out.push({c:"#5ab0ff", h:"Floodplain", p:"FEMA has no flood map here. Unstudied, not cleared."});
  else if(!L.flood || L.flood.status==="wait") out.push({wait:true, h:"Floodplain", p:"Reading FEMA's flood map…"});
  if(ok("terrain")){ const t = L.terrain;
    out.push({c:"#e0a33b", h:"Ground", p:`${fmt(t.relief,0)} ft of relief${t.fallDir?`, falling to the ${t.fallDir}`:""}. Average slope ${fmt(t.meanSlope,1)}%. ${t.relief >= 15 ? "Grading is a real cost here." : t.meanSlope < 2 ? "Gentle ground." : "Moderate ground."}`}); }
  else if(!L.terrain || L.terrain.status==="wait") out.push({wait:true, h:"Ground", p:"Reading public lidar…"});
  const wetOn = ok("wet") && wetPositive(L.wet), strOn = ok("water") && L.water.crossing;
  if(wetOn || strOn) out.push({c:"#5fd3a8", h:"Water features", p:`${wetOn?`${fmt(L.wet.share*100,1)}% mapped wetland or water`:""}${wetOn&&strOn?". A":strOn?"A":""}${strOn?` mapped stream touches the tract${L.water.names&&L.water.names.length?` (${L.water.names[0]})`:""}`:""}.`});
  const r = s.refs || {};
  if(!s.sample && !s.sketch && !s.pin){ if(r.lot && r.block) out.push({c:"#ff6a5e", h:"Record", p:`Platted: Lot ${r.lot}, Block ${r.block}${r.addition?`, ${titleCase(r.addition)}`:""}.`});
    else if(r.abstract) out.push({c:"#ff6a5e", h:"Record", p:`Reads as unplatted acreage, Abstract ${r.abstract}. Lines come from deed calls.`});
    if(s.added.length) out.push({c:"#ff6a5e", h:"Assemblage", p:`${s.parcels.length} appraisal parcels combined.`}); }
  if(ok("power") && (type==="dc" || type==="ind" || s.acres >= 40)){ const n = L.power.nearest;
    out.push({c:"#f0b35a", h:"Transmission", p:`${n ? lineDistText(n.d) + (n.kv?` (${fmt(n.kv,0)} kV)`:"") : `No transmission line mapped within ${s.powerMi||CONFIG.powerRadiusMi} mi`}.`}); }
  return out.slice(0,4);
}
/* motion cards: each theme gets a quiet b-roll loop under its text (a drawn motif stands in until the clip loads) */
const INS_THEME = {"Floodplain":"flood","Ground":"ground","Water features":"water","Record":"record","Assemblage":"record","Transmission":"power"};
const INS_CLIP = {flood:BASE+"img/clips/flood.mp4", ground:BASE+"img/clips/ground.mp4", water:BASE+"img/clips/water.mp4", power:BASE+"img/clips/power.mp4"}; /* records.mp4 joins when the file-room footage is picked */
function insMedia(th){
  const m = document.createElement("div"); m.className = "ins-media"; m.setAttribute("aria-hidden","true");
  m.innerHTML = `<div class="ins-motif m-${th}"></div>`;
  const src = INS_CLIP[th], still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if(src){ const v = document.createElement("video"); v.muted = true; v.playsInline = true; v.setAttribute("muted",""); v.setAttribute("playsinline","");
    v.addEventListener("error", ()=>v.remove());
    if(still){ v.preload = "auto"; v.addEventListener("loadeddata", ()=>{ v.currentTime = Math.min(1.5, (v.duration||2)/2); }, {once:true}); v.addEventListener("seeked", ()=>m.classList.add("has-clip"), {once:true}); }
    else { v.loop = true; v.autoplay = true; v.preload = "metadata"; v.addEventListener("playing", ()=>m.classList.add("has-clip"), {once:true}); }
    v.src = src; m.prepend(v); }
  return m; }
function renderInsights(s){
  const box = $("#insights"); if(!box || !s) return; if(s.layers && !s.layers.flood && s.sketch){ box.innerHTML = ""; return; }
  const list = insights(s).map(x=>({...x, p:pinWords(s, x.p)})), have = [...box.children];
  list.forEach((x,i)=>{ const el = have[i], key = x.h + (x.wait?":w:":":") + x.p, th = INS_THEME[x.h] || "record";
    if(el && el.dataset.h === key) return;
    if(el && el.dataset.th === th){ el.dataset.h = key; el.className = "ins" + (x.wait?" wait":""); if(x.c) el.style.setProperty("--c", x.c);
      const body = el.querySelector(".ins-body"); body.innerHTML = `<b>${esc(x.h)}</b><p>${esc(x.p)}</p>`; body.classList.remove("swap"); void body.offsetWidth; body.classList.add("swap"); return; }
    const d = document.createElement("div"); d.className = "ins" + (x.wait?" wait":""); d.dataset.h = key; d.dataset.th = th; if(x.c) d.style.setProperty("--c", x.c); d.style.animationDelay = (i*90)+"ms";
    d.appendChild(insMedia(th)); const body = document.createElement("div"); body.className = "ins-body"; body.innerHTML = `<b>${esc(x.h)}</b><p>${esc(x.p)}</p>`; d.appendChild(body);
    if(el) box.replaceChild(d, el); else box.appendChild(d); });
  while(box.children.length > list.length) box.lastChild.remove();
  if(typeof renderChecks === "function") renderChecks(s);
}
/* hero reel: project-showcase aerials, played through slowly and cross-faded, one after another */
const HERO_REEL = ["img/reel/1.mp4","img/reel/2.mp4","img/reel/3.mp4"].map(u=>BASE+u);
function heroReel(){
  const box = $("#heroReel"); if(!box || !HERO_REEL.length || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  let i = 0; const mk = () => { const v = document.createElement("video"); v.muted = true; v.playsInline = true; v.preload = "auto"; v.setAttribute("muted",""); v.setAttribute("playsinline",""); box.appendChild(v); return v; };
  const A = mk(), B = mk(); let cur = A;
  const play = (v, src) => { v.src = src; v.addEventListener("loadedmetadata", ()=>{ v.playbackRate = 0.6; }, {once:true}); return v.play().catch(()=>{}); };
  const next = () => { const nxt = cur===A ? B : A; i = (i+1) % HERO_REEL.length; play(nxt, HERO_REEL[i]).then(()=>{ const old = cur; old.classList.add("under"); old.classList.remove("on"); nxt.classList.add("on"); cur = nxt;
    let done = false; const drop = () => { if(done) return; done = true; old.pause(); old.classList.remove("under"); };
    nxt.addEventListener("transitionend", e=>{ if(e.propertyName === "opacity") drop(); }, {once:true}); setTimeout(drop, 5000); }); };
  A.addEventListener("timeupdate", ()=>{ if(cur===A && A.duration && A.currentTime > A.duration - 1.6 && !A._x){ A._x = 1; next(); } });
  B.addEventListener("timeupdate", ()=>{ if(cur===B && B.duration && B.currentTime > B.duration - 1.6 && !B._x){ B._x = 1; next(); } });
  [A,B].forEach(v=>v.addEventListener("play", ()=>{ v._x = 0; }));
  const hero = box.closest(".hero");
  A.addEventListener("playing", ()=>{ if(hero) hero.classList.add("reel-live"); }, {once:true});
  play(A, HERO_REEL[0]).then(()=>A.classList.add("on"));
  if(HERO_REEL.length === 1){ A.loop = true; }
  document.addEventListener("visibilitychange", ()=>{ if(document.hidden) cur.pause(); else cur.play().catch(()=>{}); });
}
/* cursor readout on the sheet */
function sheetHover(e){
  const hud = $("#cursorHud"), s = current; if(!s) return;
  const [px,py] = svgPoint(e); if(px<DX||px>DX+DW||py<DY||py>DY+DH){ hud.hidden = true; return; }
  const [x,y] = sheetXform(s).inv(px,py), ll = s.P.i([x,y]), t = s.layers.terrain, f = s.layers.flood;
  const z = t && t.status==="ok" ? gridAt(t.grid, x, y) : NaN;
  const inFlood = f && f.status==="ok" && f.polys.some(p=>p.sfha && inRings(x,y,p.rings));
  hud.innerHTML = `<b>${s.sample?"sample":ll[1].toFixed(5)+", "+ll[0].toFixed(5)}</b>${isFinite(z)?`, ~${fmt(z,0)} ft (lidar)`:""}${inFlood?", mapped 1% floodplain":""}${inTract(s,x,y)?", on tract":""}`;
  const r = $("#sheetWrap").getBoundingClientRect(); hud.style.left = (e.clientX-r.left)+"px"; hud.style.top = (e.clientY-r.top)+"px"; hud.hidden = false;
}

/* ===== Hero stage: the sites and deliverables stream, your saved sites, depth ===== */
const MON = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const dayTxt = d => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(d||""); return m ? `${MON[+m[2]-1]} ${+m[3]}` : ""; };
const daysAgo = d => { const t = Date.parse(d+"T12:00:00"); return isFinite(t) ? Math.max(0, Math.round((Date.now()-t)/864e5)) : null; };
function heroStage(){
  const walk = $("#shWalk"); if(!walk || walk.hidden) return;
  const films = !!document.querySelector("[data-fp]");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches, save = (navigator.connection||{}).saveData;
  const tabs = [...walk.querySelectorAll(".wk-list button")], ORDER = ["boundary","flood","water","governs","access","topo","dirt","soils"], DUR = 7000;
  let cur = null, timer = 0, hold = false, seen = false, paused = reduce;
  const PLATE = {boundary:"parcel", flood:"flood", water:"util", governs:"juris", access:"road", topo:"terrain", dirt:"terrain", soils:"soils"};
  const media = k => walk.querySelector(`.wk-m[data-k="${k}"]`);
  // only the first still is in the page's first paint; the others (and the run's poster on wider screens) arrive once the page has loaded
  const posterOn = v => { if(v && v.dataset.poster && !v.getAttribute("poster")) v.setAttribute("poster", v.dataset.poster); };
  const allPosters = () => walk.querySelectorAll(".wk-m video").forEach(posterOn);
  if(!matchMedia("(max-width: 720px)").matches) posterOn(document.getElementById("heroDemo"));
  if(document.readyState === "complete") setTimeout(allPosters, 600); else addEventListener("load", () => setTimeout(allPosters, 600), {once:true});
  // the right-hand steps hold a still of the survey-style sheet: the walkthrough on the left is the one moving picture
  const pick = (k, user) => {
    if(k === cur) return; const prev = cur; cur = k;
    // one tab stop for the list (arrow keys move inside it) and one for the open card's buttons
    tabs.forEach(b => { b.setAttribute("aria-selected", String(b.dataset.k === k)); b.tabIndex = b.dataset.k === k ? 0 : -1; });
    walk.querySelectorAll(".wk-c").forEach(c => { const on = c.dataset.k === k; c.classList.toggle("on", on); c.querySelectorAll("button, a[href]").forEach(x => { x.tabIndex = on ? 0 : -1; }); });
    walk.querySelectorAll(".wk-m").forEach(m => { m.classList.remove("out"); if(m.dataset.k === prev) m.classList.add("out"); m.classList.toggle("on", m.dataset.k === k);
      const v = m.querySelector("video"); if(!v) return; if(m.dataset.k === k) posterOn(v);
      if(m.dataset.k === k && !reduce && !save && seen){ if(!v.src){ v.src = BASE + "img/" + v.dataset.v; } m.classList.add("played"); v.currentTime = 0; const p = v.play(); if(p && p.catch) p.catch(()=>{}); }
      if(m.dataset.k !== k && v.src) setTimeout(() => { if(cur !== m.dataset.k) v.pause(); }, 1100); });
    if(!films) document.querySelectorAll("#shCols [data-k]").forEach(el => el.classList.toggle("lit", el.dataset.k === PLATE[k]));
    if(user) track("hero_walk", {item:k});
    walk.classList.remove("run"); void walk.offsetWidth; if(!reduce && ORDER.includes(k)) walk.classList.add("run");
    clearTimeout(timer); if(!films && !reduce && ORDER.includes(k)) timer = setTimeout(next, DUR);
  };
  const next = () => { if(hold || paused || !seen){ timer = setTimeout(next, 800); return; } pick(ORDER[(ORDER.indexOf(cur)+1) % ORDER.length]); };
  walk.style.setProperty("--dur", DUR+"ms");
  tabs.forEach(b => { b.addEventListener("click", () => pick(b.dataset.k, true)); b.addEventListener("keydown", e => {
    if(!/^(ArrowDown|ArrowUp|ArrowLeft|ArrowRight|Home|End)$/.test(e.key)) return; e.preventDefault(); const vis = tabs.filter(t => !t.closest("li").hidden), i = vis.indexOf(b), d = /Down|Right/.test(e.key) ? 1 : -1, n = e.key === "Home" ? vis[0] : e.key === "End" ? vis[vis.length-1] : vis[(i+d+vis.length) % vis.length]; n.focus(); pick(n.dataset.k, true); }); });
  const setHold = h => { hold = h; walk.classList.toggle("hold", h); };
  walk.addEventListener("pointerenter", () => setHold(true)); walk.addEventListener("pointerleave", () => setHold(false));
  walk.addEventListener("focusin", () => setHold(true)); walk.addEventListener("focusout", () => setHold(false));
  const start = () => { seen = true; const m = media(cur), v = m && m.querySelector("video"); if(v && !reduce && !save){ if(!v.src) v.src = BASE + "img/" + v.dataset.v; v.play().catch(()=>{}); } };
  if("IntersectionObserver" in window) new IntersectionObserver(es => es.forEach(e => { if(e.isIntersecting && !seen) start(); seen = e.isIntersecting || seen; }), {threshold:.3}).observe(walk); else start();
  heroStage.pick = pick;
  const pz = $("#wkPause"); if(pz){ const paint = () => { pz.setAttribute("aria-pressed", String(paused)); pz.setAttribute("aria-label", paused ? "Play the walkthrough" : "Pause the walkthrough"); walk.classList.toggle("paused", paused); };
    pz.addEventListener("click", () => { paused = !paused; paint(); if(!paused){ clearTimeout(timer); timer = setTimeout(next, 2500); } }); paint(); }
  walk.addEventListener("click", e => { const g = e.target.closest(".wk-go"); if(!g) return; track("hero_walk_go", {item:cur}); $("#loc").value = ""; screen("sample:"+g.dataset.s); });
  // chapters under the run follow the video
  const dv = $("#heroDemo"), steps = [...document.querySelectorAll("#drSteps li")];
  steps.forEach(li => li.querySelector("button").addEventListener("click", () => { if(!dv) return; track("hero_chapter", {t:li.dataset.t}); if(heroDemo.go) heroDemo.go(); const seek = () => { try { dv.currentTime = +li.dataset.t + .2; } catch(_){} }; if(dv.readyState >= 1) seek(); else dv.addEventListener("loadedmetadata", seek, {once:true}); }));
  if(dv && steps.length) dv.addEventListener("timeupdate", () => { const t = dv.currentTime; let on = 0; steps.forEach((li,i) => { if(t >= +li.dataset.t) on = i; }); steps.forEach((li,i) => { li.classList.toggle("on", i === on); li.classList.toggle("done", i < on); }); });
  // the run: a small closable player in the corner of the right-hand steps
  const pop = $("#drPop"), open = $("#drOpen");
  if(pop && open && dv){
    const shut = (keep) => { pop.hidden = true; open.hidden = false; document.body.classList.remove("run-on"); dv.pause(); if(keep) try { sessionStorage.setItem("asc_run_closed", "1"); } catch(_){} };
    const show = () => { pop.hidden = false; open.hidden = true; document.body.classList.add("run-on"); if(dv.dataset.poster && !dv.getAttribute("poster")) dv.setAttribute("poster", dv.dataset.poster); try { sessionStorage.removeItem("asc_run_closed"); } catch(_){} if(heroDemo.go) heroDemo.go(); };
    try { if(sessionStorage.getItem("asc_run_closed") === "1") shut(false); } catch(_){}
    $("#drClose").addEventListener("click", () => { track("hero_run_close", {}); shut(true); });
    open.addEventListener("click", () => { track("hero_run_open", {}); show(); });
    $("#drBig").addEventListener("click", () => { track("hero_run_full", {}); dv.controls = true; dv.muted = true;
      const fs = dv.requestFullscreen || dv.webkitRequestFullscreen || dv.webkitEnterFullscreen; if(fs) try { const r = fs.call(dv); if(r && r.catch) r.catch(()=>{}); } catch(_){}
      if(heroDemo.go) heroDemo.go(); });
    document.addEventListener("fullscreenchange", () => { if(!document.fullscreenElement) dv.controls = false; });
  }
  pick("boundary");
  const back = $("#shBack"); if(back) back.addEventListener("click", () => { pick("mine", true); walk.scrollIntoView({block:"center", behavior:"smooth"}); });
  renderMine(true);
  // depth: the terrain and the stage lean with the pointer, the terrain drifts with the scroll
  const hero = $(".sh"); if(!hero || reduce) return;
  let mx = 0, my = 0, raf = 0; const put = () => { raf = 0; hero.style.setProperty("--mx", mx.toFixed(3)); hero.style.setProperty("--my", my.toFixed(3)); hero.style.setProperty("--sy", Math.min(scrollY, 1200).toFixed(0)); };
  const ask = () => { if(!raf) raf = requestAnimationFrame(put); };
  if(matchMedia("(pointer: fine)").matches){ hero.addEventListener("pointermove", e => { const r = hero.getBoundingClientRect(); mx = (e.clientX - r.left)/r.width*2 - 1; my = (e.clientY - r.top)/r.height*2 - 1; ask(); }, {passive:true});
    hero.addEventListener("pointerleave", () => { mx = 0; my = 0; ask(); }); }
  addEventListener("scroll", () => { if(scrollY < 1400) ask(); }, {passive:true});
}
function renderMine(first){
  const box = $("#feedMine"), li = $("#wkMineLi"); if(!box || !li) return;
  const mine = LIST.filter(x => !x.sample).slice().reverse().slice(0, 12), n = mine.length;
  li.hidden = !n; $("#mineN").textContent = n || "";
  const back = $("#shBack"); if(back && !n) back.hidden = true; if(back && first){ back.hidden = !n; if(n) back.textContent = `Welcome back. ${n} saved site${n>1?"s":""}, see what changed`; }
  if(!n){ box.innerHTML = ""; if(heroStage.pick && $("#shWalk .wk-c.on[data-k=mine]")) heroStage.pick("boundary"); return; }
  box.innerHTML = `<p>Screen one again to see what the public record says now, next to what you saved.</p>` + mine.map(x => { const d = daysAgo(x.date);
    return `<div class="ms"><svg viewBox="0 0 64 40" aria-hidden="true"><path d="M8 30 L14 8 L44 6 L56 18 L50 34 Z"/></svg><span><b>${esc(x.head||x.title)}</b><small>${x.acres!=null?acTxt(x.acres)+" ac · ":""}${d===0?"saved today":d===1?"saved yesterday":d!=null?`saved ${d} days ago`:"saved"}</small></span><a href="${esc(x.url)}">Screen again</a></div>`; }).join("");
  if(first && heroStage.pick) heroStage.pick("mine");
}
/* what changed since the saved copy: only layers read both times are compared, so an outage never reads as a change */
const SINCE_F = [["acres",null,"Tract acres"],["flood","flood","In mapped 1% floodplain",v=>v+"%"],["floodway","flood","In mapped floodway",v=>v+"%"],["femaYear","flood","FEMA map effective year"],
  ["wet","wet","Mapped wetland",v=>v+"%"],["stream","water","Stream or water"],["road","road","Nearby mapped roads"],["line","power","Nearest mapped power line"],["kv","power","Line voltage",v=>v+" kV"],["juris","juris","Jurisdiction"],["soil","soils","Main soil"]];
function sinceLast(s){
  const old = $("#since"); if(old) old.remove();
  if(!s || s.sample || s.pin) return; const key = listKey(s), prev = LIST.find(x => x.key === key); if(!prev || !prev.date) return;
  const today = new Date().toISOString().slice(0,10); if(prev.date === today) return;
  const now = summary(s), ch = [], skipped = new Set();
  for(const [f,k,label,fm] of SINCE_F){
    if(k && now.st[k] !== "ok"){ if(now.st[k] === "fail") skipped.add(label); continue; }
    if(k && prev.st && prev.st[k] && prev.st[k] !== "ok") continue;
    const a = prev[f], b = now[f]; if(a == null || b == null) continue;
    if(f === "acres" ? Math.abs(a-b) < 0.05 : String(a) === String(b)) continue;
    const t = fm || (v => typeof v === "number" ? fmt(v, f==="acres"?2:0) : v); ch.push(`<li>${esc(label)}: now ${esc(String(t(b)))}, was ${esc(String(t(a)))}</li>`);
  }
  const el = document.createElement("div"); el.className = "since"; el.id = "since"; el.setAttribute("role","status");
  el.innerHTML = `<h3>Since you saved this on ${dayTxt(prev.date)}</h3>` + (ch.length ? `<ul>${ch.join("")}</ul>` : `<p>The public records this screen reads give the same answers as when you saved it.</p>`)
    + (skipped.size ? `<p>Not read this time, so not compared: ${esc([...skipped].join(", "))}.</p>` : "")
    + `<button type="button" class="linkbtn" id="sinceSave">Keep today's answers as your saved copy</button>`;
  const head = $(".res-head"); if(!head) return; head.parentNode.insertBefore(el, head); track("since_view", {changes:ch.length});
  $("#sinceSave").addEventListener("click", () => { const i = LIST.findIndex(x => x.key === key); if(i >= 0){ LIST[i] = summary(s); saveList(); track("since_keep"); } el.remove(); toast("Saved today's answers"); });
}

/* ===== Wire up ===== */
function init(){
  $("#types").innerHTML = TYPES.map(([k,l])=>`<button type="button" class="chip" data-k="${k}" aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg>${l}</button>`).join("");
  $("#stages").innerHTML = STAGES.map(([k,l])=>`<button type="button" class="chip" data-k="${k}" aria-pressed="${k===STAGE}">${l}</button>`).join("");
  $("#samples").innerHTML = SAMPLES.map(s=>`<button type="button" class="linkbtn" data-s="${s.id}">${s.label}</button>`).join("");
  $("#types").addEventListener("click", e=>{ const b = e.target.closest(".chip"); if(b) setType(b.dataset.k); });
  $("#stages").addEventListener("click", e=>{ const b = e.target.closest(".chip"); if(b) setStage(b.dataset.k); });
  fitFold(); heroDemo(); heroCorner(); heroStage();
  // the terrain backdrop (300 KB) waits for the load event, so it doesn't compete with the first paint
  { const ter = document.querySelector(".sh-terrain"); if(ter){ const on = () => { ter.style.backgroundImage = `url("${BASE}img/hero-terrain.jpg")`; };
    if(document.readyState === "complete") on(); else addEventListener("load", on, {once:true}); } }
  const hs = $("#heroStages"); if(hs){ const paintHs = () => { hs.innerHTML = STAGES.map(([k,l])=>`<button type="button" data-k="${k}" aria-pressed="${k===STAGE}">${l}</button>`).join(""); };
    paintHs(); hs.addEventListener("click", e=>{ const b = e.target.closest("button"); if(!b) return; setStage(b.dataset.k); paintHs(); }); }
  $("#samples").addEventListener("click", e=>{ const b = e.target.closest("[data-s]"); if(b){ $("#loc").value = ""; screen("sample:"+b.dataset.s); } });
  $("#console").addEventListener("submit", e=>{ e.preventDefault(); if(window.LotMap)LotMap.find($("#loc").value);else screen($("#loc").value); });
  $("#retryParcel").addEventListener("click", ()=>{ if($("#go").disabled) return; $("#loc").focus({preventScroll:true}); if(window.LotMap){const q=new URLSearchParams(location.search); if(q.get("parcel")||q.get("ids"))LotMap.fromLink(q);else LotMap.find($("#loc").value);}else screen($("#loc").value); });
  const stage = $("#sheetStage"), exit = $("#reviewExit"), full = $("#btnStageFull");
  const fullState = () => stage.classList.contains("is-overlay") || document.fullscreenElement === stage || document.webkitFullscreenElement === stage;
  let wasFull = false;
  const syncExit = () => {
    const open = fullState();
    if(open && !wasFull) (exit.offsetParent ? exit : full).focus({preventScroll:true});
    if(!open && wasFull) full.focus({preventScroll:true});
    wasFull = open;
  };
  exit.addEventListener("click", ()=>{ if(fullState()) full.click(); });
  new MutationObserver(syncExit).observe(stage,{attributes:true,attributeFilter:["class"]});
  document.addEventListener("fullscreenchange",syncExit);
  document.addEventListener("webkitfullscreenchange",syncExit);
  $("#bulkToggle").addEventListener("click", ()=>{ const b = $("#bulk"); b.hidden = !b.hidden; if(!b.hidden) $("#bulkText").focus(); });
  $("#bulkGo").addEventListener("click", runBulk);
  $("#layers").addEventListener("click", e=>{ const b = e.target.closest(".lyr"); if(!b) return; const k = b.dataset.k; LAYER_ON[k] = !LAYER_ON[k]; if(LAYER_ON[k] && (k==="aerial"||k==="ghost")) LAYER_ON[k==="aerial"?"ghost":"aerial"] = false; document.querySelectorAll("#layers .lyr").forEach(x=>x.setAttribute("aria-pressed", String(!!LAYER_ON[x.dataset.k]))); drawSheet(current); if(window.LotMap&&current)LotMap.updateReadiness(current); });
  $("#tabSheet").addEventListener("click", ()=>setView("sheet")); $("#tabModel").addEventListener("click", ()=>setView("model"));
  $("#btnRetry").addEventListener("click", ()=>retryMissing());
  document.addEventListener("click", e=>{ const r = e.target.closest("[data-retry]"); if(r){ retryMissing(r.dataset.retry === "all" ? undefined : r.dataset.retry); return; }
    if(e.target.closest("[data-covers]")) toggleCovers();
    const o = e.target.closest("[data-open]"); if(o) screen(o.dataset.open); });
  $("#btnSavePdf").addEventListener("click", ()=>{ if(current){ setView("sheet"); drawSheet(current); } window.print(); });
  $("#btnShare").addEventListener("click", ()=>{ if(current && typeof paperCopy === "function") paperCopy(current); });
  $("#btnList").addEventListener("click", ()=>addCurrentToList());
  $("#slClear").addEventListener("click", ()=>{ LIST = []; saveList(); if(current) $("#btnList").textContent = "Add to short list"; });
  $("#slTable").addEventListener("click", e=>{ const b = e.target.closest("[data-rm]"); if(b){ LIST.splice(+b.dataset.rm,1); saveList(); } });
  $("#btnSketch").addEventListener("click", ()=>{ if(SKETCH) endSketch(); else startSketch(); });
  $("#sketchUndo").addEventListener("click", ()=>{ if(SKETCH){ SKETCH.pts.pop(); updSketch(); } });
  $("#sketchCancel").addEventListener("click", ()=>endSketch());
  $("#sketchDone").addEventListener("click", finishSketch);
  $("#sheet").addEventListener("click", e=>{
    if(SKETCH){ const [px,py] = svgPoint(e); if(px<DX||px>DX+DW||py<DY||py>DY+DH) return; SKETCH.pts.push(sheetXform(SKETCH.base).inv(px,py)); updSketch(); return; }
    const p = e.target.closest(".adjp"); if(p) toggleNeighbor(p.dataset.oid);
  });
  document.addEventListener("click", e=>{ const b = e.target.closest(".pick"); if(!b) return; if(SKETCH) endSketch(); b.classList.add("on"); toast("Opening that parcel…"); screen(b.dataset.ll); });
  $("#matchBox").addEventListener("click", e=>{ const b = e.target.closest("[data-m]"); if(b) onMatch(b.dataset.m); });
  document.addEventListener("click", e=>{ const a = e.target.closest('a[href="#quote"]'); if(!a) return; e.preventDefault(); openQuote(a.id === "btnProposal" ? "result_head" : a.dataset.from || "link"); });
  initQuote();
  if(DRY) document.body.classList.add("dry");
  $("#reqForm").addEventListener("submit", submitRequest);
  $("#altLink").addEventListener("click", quoteHandoff);
  if(FOR){ const ey = document.querySelector(".hero .eyebrow"); if(ey) ey.lastChild.textContent = "Free site screen, ahead of " + FOR_MAP[FOR][1]; }
  const slp = $("#slPacket"); if(slp) slp.addEventListener("click", e=>{ if(current || !LIST.length) return; e.preventDefault(); location.href = LIST[LIST.length-1].url.replace(/#.*$/,"") + "#packet"; });
  $("#again").addEventListener("click", ()=>{ $("#reqForm").reset(); $("#reqForm").hidden = false; $("#reqDone").hidden = true; $("#loc").focus(); window.scrollTo({top:0, behavior:"smooth"}); });
  { const xo = $("#exOpen"); if(xo) xo.addEventListener("click", ()=>{ const o = !document.body.classList.contains("ex-shown"); document.body.classList.toggle("ex-shown", o); xo.setAttribute("aria-expanded", String(o)); }); }
  initModelInput(); renderList(); renderMonitor(); heroReel(); initZoom();
  const staff = !window.LotMap && /[?&]staff=1/.test(location.search); if(staff){ document.body.classList.add("staff"); unlockBrief(); }
  try { localStorage.removeItem("asc_open"); if(!window.LotMap && sessionStorage.getItem("asc_open") === "1") document.body.classList.add("owners-open"); } catch(_){}
  $("#loc").addEventListener("input", e=>{ const m = guessKind(e.target.value); if(m) guide(m); });
  $("#sheet").addEventListener("mousemove", sheetHover); $("#sheet").addEventListener("mouseleave", ()=>{ $("#cursorHud").hidden = true; });
  $("#sheetWrap").addEventListener("contextmenu", e=>{ if(!staff) e.preventDefault(); });
  // aerial imagery that the service can't serve at that size (small tracts, rural areas): ask again smaller, twice at most
  $("#sheet").addEventListener("error", e=>{ const im = e.target; if(!im || im.tagName.toLowerCase()!=="image") return; const u = im.getAttribute("href")||"";
    if(!/World_Imagery|ImageServer|MapServer/.test(u)) return; const n = +(im.dataset.retry||0); if(n >= 2) return;
    const m = u.match(/size=(\d+)%2C(\d+)/); if(!m) return; im.dataset.retry = n+1;
    im.setAttribute("href", u.replace(m[0], `size=${Math.max(200,Math.round(m[1]/2))}%2C${Math.max(200,Math.round(m[2]/2))}`)); }, true);
  const hdr = $("#hdr"); if(hdr){ const onScroll = ()=>hdr.classList.toggle("is-scrolled", scrollY > 40); addEventListener("scroll", onScroll, {passive:true}); onScroll(); }
  // phones: once the results scroll by, a slim quote bar stays in reach until the quote form itself is on screen
  { const bar = $("#qBar"), res = $("#results"), q = $("#quote"); if(bar && res && q){ let qIn = false;
    if("IntersectionObserver" in window) new IntersectionObserver(es => es.forEach(e => { qIn = e.isIntersecting; tick(); })).observe(q);
    function tick(){ const small = matchMedia("(max-width: 720px)").matches, r = res.getBoundingClientRect();
      bar.hidden = !(small && !res.hidden && r.top < -400 && r.bottom > innerHeight && !(qIn && !q.hidden)); }
    addEventListener("scroll", tick, {passive:true}); addEventListener("resize", tick); } }
  // phones: a placeholder that fits the box
  if(matchMedia("(max-width: 560px)").matches){ const li = $("#loc"); if(li) li.placeholder = window.LotMap?"Address, pin or plus code":"Address, pin or map link"; }
  // Back and Forward between screened sites re-run the site in the address bar; Back past the first returns to the hero
  // (the same path as a deep link, so an assemblage's added parcels come back too)
  if(window.LotMap)LotMap.init();
  const fromLoc = async q => { if(window.LotMap && await LotMap.fromLink(q))return; if(typeof paperFromLink === "function") paperFromLink(q); const l = q.get("loc"); $("#loc").value = /^sample:/.test(l) ? "" : l;
    const adds = (q.get("add")||"").split(";").map(t=>t.split(",").map(Number)).filter(p=>p.length===2&&p.every(isFinite)).slice(0,80), ids = (q.get("ids")||"").split(",").filter(Boolean);
    return screen(l).then(async s=>{ if(!s)return; if(adds.length) await restoreAssemblage(s, adds, ids); if(s===current && typeof paperVerifyLink === "function") paperVerifyLink(s,q); }); };
  addEventListener("popstate", () => { if(location.search === SHOWN_Q) return; SHOWN_Q = location.search;
    const q = new URLSearchParams(location.search), l = q.get("loc");
    if(l) fromLoc(q);
    else if(q.get("sketch")) location.reload();
    else { ++RUN; if(current?.mapSelected)disposeReviewImages(current);current=null; if(window.LotMap){LotMap.register(null);LotMap.showMap({fresh:true})} $("#results").hidden=true; document.body.classList.remove("has-results"); const h = document.getElementById("h1"); if(h) h.scrollIntoView({behavior:"smooth", block:"start"}); } });
  // deep links: ?loc=…&type=…&stage=…  or ?sketch=lat,lng;…
  const u = new URLSearchParams(location.search);
  if(u.get("type") && ICON[u.get("type")]) setType(u.get("type"), true);
  if(u.get("stage") && STAGES.some(s=>s[0]===u.get("stage"))) setStage(u.get("stage"));
  if(u.get("loc")) fromLoc(u);
  else if(u.get("sketch")){ if(typeof paperFromLink === "function") paperFromLink(u); const pts = u.get("sketch").split(";").map(t=>t.split(",").map(Number)).filter(p=>p.length===2&&p.every(isFinite)).map(([la,lo])=>[lo,la]);
    if(pts.length>=3){ const c = {lat:pts.reduce((t,p)=>t+p[1],0)/pts.length, lng:pts.reduce((t,p)=>t+p[0],0)/pts.length}, P = proj(c);
      const base = {P, county:null, area:"Texas"}; const s = siteFromSketch(pts.map(P.f), base); current = s; renderSite(s); screenLayers(s).then(()=>{ if(s===current){ renderBrief(s); renderReadout(s); sinceLast(s); } }); } }
}
/* txasc.com runs the site-wide Field Notes theme. It stays on, so the site header and footer match every other page;
   the tool's own CSS raises the properties the theme forces (see embed/build.py). Here we only keep the theme's
   fn-* tagging off the tool's own elements, so its dark/light flip doesn't recolor them. */
function keepToolStyles(){ const root = document.getElementById("asc-screen"); if(!root) return;
  const strip = el => { if(el.classList) [...el.classList].forEach(c=>{ if(c.startsWith("fn-")) el.classList.remove(c); }); };
  strip(root); root.querySelectorAll('[class*="fn-"]').forEach(strip);
  new MutationObserver(ms=>{ for(const m of ms){ if(m.type === "attributes") strip(m.target); else m.addedNodes.forEach(n=>{ if(n.nodeType===1){ strip(n); n.querySelectorAll('[class*="fn-"]').forEach(strip); } }); } })
    .observe(root, {subtree:true, childList:true, attributes:true, attributeFilter:["class"]}); }
keepToolStyles();
if(window.LotOpen) LotOpen.ready(init); else if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();

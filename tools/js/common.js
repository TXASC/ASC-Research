/* ASC free tools: page shell and shared public-record lookups. Loads after engine.js.
   Every lookup goes straight from the visitor's browser to a public service. Nothing is stored. */

/* ---------- page shell ---------- */
const ROOT = (()=>{ const s = document.currentScript; return s && s.src ? s.src.replace(/js\/common\.js.*$/, "") : "../"; })();
const SITE = "https://www.txasc.com";
const CDN = "https://cdn.prod.website-files.com/688241b065a92cf70b5b8969/";
const HERO = {apt:CDN+"6afdc568006b4d14ba1bed66_asc-v2-ortho-apartments.jpg", hill:CDN+"6afdc5684d2d00f568f5f959_asc-v2-ortho-hillside.jpg", crane:CDN+"6afdc56c6d85fcd0654bd4ef_asc-v2-aerial-crane.jpg"};
function heroFor(){
  const path = location.pathname, pre = new URLSearchParams(location.search).get("preset");
  if(/title-commitment|multi-site/.test(path) || /lender|investor/.test(pre||"")) return HERO.apt;
  if(/cut-fill|grid-surface/.test(path) || pre === "contractor") return HERO.crane;
  return HERO.hill;
}
const setHero = url => document.body.style.setProperty("--hero", `url("${url}")`);
const EMBED = new URLSearchParams(location.search).has("embed");
function shell(current){
  setHero(heroFor());
  if(EMBED){ document.body.classList.add("embed"); return; }
  const hdr = document.createElement("div");
  hdr.innerHTML = `
  <div class="ribbon"><b>TEST PAGE.</b> A working preview of how these tools would sit on txasc.com. Public records only, nothing is saved.</div>
  <header class="hdr"><div class="hdr-in">
    <a class="brand" href="${SITE}/" aria-label="Adams Surveying Company home"><img src="${ROOT}img/logo.png" alt="Adams Surveying Company" width="140" height="54"></a>
    <nav class="nav" aria-label="Main">
      <a href="${SITE}/services">Survey Services</a>
      <a href="${SITE}/projects">Our Projects</a>
      <a href="${SITE}/site-screen">Site Screen</a>
      <a href="${ROOT}" ${current==="hub"?'aria-current="page"':""}>Free Tools</a>
      <a href="${SITE}/about">About ASC</a>
      <a href="${SITE}/contact">Contact Us</a>
    </nav>
    <div class="hdr-r"><a class="phone" href="tel:+14693170250"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/></svg>(469) 317-0250</a>
    <a class="btn btn-red" href="${SITE}/contact#quote">Request a Quote</a></div>
  </div></header>`;
  document.body.prepend(...hdr.children);
  document.querySelectorAll(".phero").forEach(h=>{ const n = document.createElement("div"); n.className = "neat"; n.innerHTML = "<i></i><i></i>"; h.prepend(n); });
  const ft = document.createElement("footer"); ft.className = "ft";
  ft.innerHTML = `<div class="wrap">
    <div class="ft-top"><div><img src="${ROOT}img/logo.png" alt="Adams Surveying Company"><div>Land surveying across Texas.</div></div>
      <div class="ft-links"><a href="${ROOT}">All free tools</a><a href="${SITE}/services">Survey services</a><a href="${SITE}/site-screen">Site Screen</a><a href="${SITE}/contact#quote">Request a quote</a><a href="tel:+14693170250">(469) 317-0250</a></div></div>
    <div class="tblock"><div><svg width="18" height="30" viewBox="0 0 18 30" aria-hidden="true"><path d="M9 1 16 22 9 17 2 22Z" fill="none" stroke="currentColor" stroke-width="1.2"/><text x="9" y="29" font-size="7" text-anchor="middle" fill="currentColor">N</text></svg></div>
      <div><small>Firm</small><span>Adams Surveying Company, LLC</span></div><div><small>Registration</small><span>TBPELS Firm No. 10177500</span></div>
      <div><small>Certification</small><span>TxDOT pre-certified</span></div><div><small>Practice</small><span>Across Texas</span></div></div>
    <div class="tblock-note">Free tools read public records in your browser. They are a head start for planning, not a survey.</div></div>`;
  document.body.append(ft);
}

/* ---------- small UI helpers ---------- */
const el = (tag, attrs={}, html="") => { const e = document.createElement(tag); for(const [k,v] of Object.entries(attrs)) e.setAttribute(k, v); e.innerHTML = html; return e; };
function setStatus(node, text, err){ node.textContent = text || ""; node.classList.toggle("err", !!err); node.classList.remove("done"); }
function quoteHref(type, loc, note){
  const p = new URLSearchParams(); if(type) p.set("type", type); if(loc) p.set("loc", String(loc).slice(0, 300)); if(note) p.set("note", String(note).slice(0, 300));
  return `${SITE}/contact?${p}#quote`;
}
function screenHref(loc){ return `${SITE}/site-screen${loc ? "?loc=" + encodeURIComponent(loc) : ""}`; }
const ftTxt = n => n == null || !isFinite(n) ? "–" : n >= 5280*0.5 ? `${fmt(n/5280, n >= 52800 ? 0 : 1)} mi` : `${fmt(sig2(n), 0)} ft`;
const yearOf = ms => ms ? new Date(ms).getFullYear() : null;
const card = (h, body, src, cls="") => `<div class="card ${cls}"><h3>${h}</h3>${body}${src ? `<div class="src">${src}</div>` : ""}</div>`;

/* ---------- locate ---------- */
// One field: address, coordinates, plus code or a map link (the same parser as Site Screen).
async function locate(raw){
  const p = await parseLocation(raw);
  if(!inTexas(p)) throw new Error("That point is outside Texas. These tools cover Texas sites.");
  return {lat:p.lat, lng:p.lng, label:p.label || raw.trim(), kind:p.kind};
}

/* ---------- public-record reads ---------- */
const ptGeom = p => ({geometry:p.lng.toFixed(7)+","+p.lat.toFixed(7), geometryType:"esriGeometryPoint", inSR:4326});
const polyGeom = rings => ({geometry:JSON.stringify({rings, spatialReference:{wkid:4326}}), geometryType:"esriGeometryPolygon", inSR:4326});
async function arcQuery(url, geom, extra={}, ms=14000){
  const j = await getJSON(url + "/query?" + qs({...geom, spatialRel:"esriSpatialRelIntersects", returnGeometry:false, outFields:"*", f:"json", ...extra}), {}, ms);
  return j.features || [];
}
// The parcel the point falls in (TxGIO StratMap statewide parcels, the appraisal districts' rolls).
async function parcelAt(p){
  const d = 0.003, ext = [p.lng-d, p.lat-d, p.lng+d, p.lat+d].join(",");
  const j = await getJSON(CONFIG.parcels + "/identify?" + qs({geometry:p.lng+","+p.lat, geometryType:"esriGeometryPoint", sr:4326, layers:"all:0", tolerance:0,
    mapExtent:ext, imageDisplay:"600,600,96", returnGeometry:true, maxAllowableOffset:0.000002, f:"json"}));
  const r = (j.results||[])[0]; if(!r) return null;
  const a = {}; for(const [k,v] of Object.entries(r.attributes||{})) a[k.toUpperCase()] = (v === "Null" || v === "") ? null : v;
  const rings = (r.geometry && r.geometry.rings) || [];
  const P = proj(p), ft2 = rings.length ? polyArea(rings.map(x=>x.map(P.f))) : null;
  const out = {county:a.COUNTY ? titleCase(a.COUNTY) : null, owner:ownerName(a.OWNER_NAME), legal:a.LEGAL_DESC, legalAcres:+a.LEGAL_AREA || null,
    mapAcres: ft2 ? ft2/SQFT_AC : null, situs:a.SITUS_ADDR ? fmtAddr(a.SITUS_ADDR) : null, propId:a.PROP_ID, taxYear:a.TAX_YEAR, rings};
  if(!out.legal && /DALLAS/i.test(a.COUNTY||"")){ try { out.legal = await dallasLegal(p, rings); out.legalFrom = "Dallas CAD roll"; } catch(_){} }
  return out;
}
// Dallas County leaves the statewide legal description blank; the City of Dallas copy of the Dallas CAD roll carries it.
async function dallasLegal(p, rings){
  const [x0,y0,x1,y1] = bbox(rings.length ? rings : [[[p.lng,p.lat]]]);
  const j = await getJSON(CONFIG.dallasCrm + "/query?" + qs({geometry:[x0,y0,x1,y1].map(v=>v.toFixed(6)).join(","), geometryType:"esriGeometryEnvelope", inSR:4326,
    spatialRel:"esriSpatialRelIntersects", outFields:"AppraisalYr,Legal1,Legal2,Legal3", returnGeometry:true, outSR:4326, resultRecordCount:40, f:"json"}), {}, 9000);
  const inside = (j.features||[]).filter(f=>f.geometry && (!rings.length || inRings(f.geometry.x, f.geometry.y, rings)));
  inside.sort((m,n)=>((n.attributes||{}).AppraisalYr||0) - ((m.attributes||{}).AppraisalYr||0));
  for(const f of inside){ const t = [f.attributes.Legal1, f.attributes.Legal2, f.attributes.Legal3].map(v=>String(v||"").trim()).filter(Boolean).join(" "); if(t) return t; }
  return null;
}
async function cityAt(p){
  const d = 0.01, ext=[p.lng-d,p.lat-d,p.lng+d,p.lat+d].join(",");
  const j = await getJSON(CONFIG.cities + "/identify?" + qs({geometry:p.lng+","+p.lat, geometryType:"esriGeometryPoint", sr:4326, layers:"all", tolerance:0, mapExtent:ext, imageDisplay:"400,400,96", returnGeometry:false, f:"json"}));
  const r = (j.results||[])[0]; return r ? titleCase(r.attributes.city_name) : null;
}
// The city at a point, or undefined when the boundary service didn't answer (never "outside city limits" by mistake).
async function cityOrUnknown(p){ for(let k=0;k<2;k++){ try { return await cityAt(p); } catch(_){ if(k === 0) await sleep(800); } } return undefined; }
async function countyAt(p){
  const f = await arcQuery(CONFIG.counties, ptGeom(p), {outFields:"CNTY_NM"}); return f[0] ? f[0].attributes.CNTY_NM : null;
}
// Every public lidar collection that covers the point, newest first (USGS 3DEP index).
async function lidarAt(p){
  const f = await arcQuery(CONFIG.lidarIndex, ptGeom(p), {outFields:"project,collect_start,collect_end,dem_gsd_meters,ql", orderByFields:"collect_end DESC"});
  return f.map(x=>x.attributes).map(a=>({project:a.project, start:a.collect_start, end:a.collect_end, gsd:a.dem_gsd_meters, ql:a.ql, year:yearOf(a.collect_end)}));
}
// A grid of ground elevations (feet) from the USGS 3DEP elevation service for a lng/lat box.
async function demGrid(a, b, long=160){
  const [nx, ny] = degSize(a, b, long).map(v=>Math.max(16, v));
  const url = CONFIG.dem + "/exportImage?" + qs({bbox:[a[0],a[1],b[0],b[1]].join(","), bboxSR:4326, imageSR:4326, size:nx+","+ny, format:"tiff", pixelType:"F32", noData:-9999,
    interpolation:"RSP_BilinearInterpolation", compression:"None", f:"image"});
  let buf; const hit = await cacheGet(url); if(hit) buf = await hit.arrayBuffer();
  // the USGS service drops a request now and then (it answers without CORS headers), so try three times
  for(let k=0; !buf && k<3; k++){ const ctl = new AbortController(); const t = setTimeout(()=>ctl.abort(), k ? 30000 : 20000);
    try { const r = await fetch(url, {signal:ctl.signal}); if(!r.ok) throw new Error("HTTP "+r.status); buf = await r.arrayBuffer(); cachePut(url, buf.slice(0), "image/tiff"); }
    catch(e){ if(k === 2) throw new Error("The USGS elevation service didn't answer. Try again in a minute."); await sleep(1200*(k+1)); } finally { clearTimeout(t); } }
  const t = parseTiff(buf), z = new Float32Array(t.W*t.H); let valid = 0;
  for(let i=0;i<z.length;i++){ const v = t.data[i]; z[i] = (v < -1000 || v > 9000 || v === 0) ? NaN : v*FT; if(!isNaN(z[i])) valid++; }
  if(valid < z.length*0.5) throw new Error("No public elevation coverage here.");
  return {W:t.W, H:t.H, z, a, b};
}
// Aerial export in Web Mercator. Mercator keeps local shapes, so the image lines up with outlines drawn in ground feet;
// a lat-long (4326) export at a fixed pixel size gets its extent widened by the server and drifts off the parcel lines.
const merc = ([lng, lat]) => [R*lng*Math.PI/180, R*Math.log(Math.tan(Math.PI/4 + lat*Math.PI/360))];
const imageryUrl = (a, b, w, h) => { const A = merc(a), B = merc(b);
  return CONFIG.imagery + "?" + qs({bbox:[A[0],A[1],B[0],B[1]].map(v=>v.toFixed(2)).join(","), bboxSR:3857, imageSR:3857, size:w+","+h, format:"jpg", f:"image"}); };

/* ---------- a small site map: aerial, the tract and any extra lines or points ---------- */
// layers: [{lines:[[ [lng,lat],... ]], color, dash, width} | {points:[[lng,lat]], color, r}]
function siteMap(node, center, rings, layers=[], legend=[]){
  const P = proj(center); let box;
  if(rings && rings.length){ const b = bbox(rings.map(r=>r.map(P.f))); const pad = Math.max(b[2]-b[0], b[3]-b[1])*0.45 + 150; box = [b[0]-pad, b[1]-pad, b[2]+pad, b[3]+pad]; }
  else box = [-900,-600,900,600];
  // fit 16:10
  let [x0,y0,x1,y1] = box, w = x1-x0, h = y1-y0; if(w/h < 1.6){ const nw = h*1.6; x0 -= (nw-w)/2; x1 = x0+nw; w = nw; } else { const nh = w/1.6; y0 -= (nh-h)/2; y1 = y0+nh; h = nh; }
  const a = P.i([x0,y0]), b = P.i([x1,y1]), W = 1280, H = 800;
  const X = ll => ((P.f(ll)[0]-x0)/w*W).toFixed(1), Y = ll => ((y1-P.f(ll)[1])/h*H).toFixed(1);
  const path = r => r.map((ll,i)=>(i?"L":"M")+X(ll)+","+Y(ll)).join("");
  let svg = `<svg class="ov" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">`;
  for(const L of layers){
    if(L.lines) svg += `<path d="${L.lines.map(path).join("")}" fill="none" stroke="${L.color}" stroke-width="${L.width||3}" ${L.dash?`stroke-dasharray="${L.dash}"`:""} stroke-linecap="round" opacity=".95"/>`;
    if(L.points) svg += L.points.map(ll=>`<circle cx="${X(ll)}" cy="${Y(ll)}" r="${L.r||6}" fill="${L.color}" stroke="#fff" stroke-width="2"/>`).join("");
  }
  if(rings && rings.length) svg += `<path d="${rings.map(r=>path(r)+"Z").join("")}" fill="rgba(192,40,47,.10)" stroke="#ff5a4a" stroke-width="3"/>`;
  else svg += `<circle cx="${W/2}" cy="${H/2}" r="9" fill="#ff4a3d" stroke="#fff" stroke-width="3"/>`;
  svg += `</svg>`;
  // scale bar: a round length near a fifth of the frame width
  const target = w/5, nice = [25,50,100,200,250,500,1000,2000,2500,5000].reduce((m,v)=>Math.abs(v-target) < Math.abs(m-target) ? v : m, 100);
  const north = `<svg class="north" viewBox="0 0 34 52" aria-hidden="true"><path d="M17 3 28 34 17 27 6 34Z" fill="currentColor" fill-opacity=".9"/><path d="M17 3 17 27 6 34Z" fill="#120d09" fill-opacity=".55"/><text x="17" y="49" font-size="12" font-weight="600" text-anchor="middle" fill="currentColor" font-family="Inter,sans-serif">N</text></svg>`;
  node.classList.add("sitemap");
  node.innerHTML = `<img alt="Aerial view of the site" src="${imageryUrl(a, b, W, H)}">${svg}${north}<div class="bar" style="width:${(nice/w*100).toFixed(2)}%">${nice >= 5280 ? fmt(nice/5280,1)+" mi" : fmt(nice)+" ft"}<i></i></div>` +
    (legend.length ? `<div class="legend">${legend.map(l=>`<div><i style="background:${l.color}"></i>${l.label}</div>`).join("")}</div>` : "");
  let cap = node.nextElementSibling; if(!cap || !cap.classList.contains("mapcap")){ cap = document.createElement("div"); cap.className = "mapcap"; node.after(cap); }
  cap.innerHTML = `<span><b>Map</b>Aerial: Esri World Imagery. ${rings && rings.length ? "Outline: county appraisal parcel via TxGIO, a tax map, not surveyed lines." : "Pin: the location you entered."}</span><span>Approximate, not a survey</span>`;
}

/* ---------- distances ---------- */
function nearestToLine(center, paths){ const P = proj(center); let m = Infinity;
  for(const pa of paths){ const q = pa.map(P.f); for(let i=1;i<q.length;i++) m = Math.min(m, segDist(0,0,q[i-1],q[i])); if(q.length===1) m = Math.min(m, Math.hypot(...q[0])); }
  return m; }
const distFt = (center, ll) => Math.hypot(...proj(center).f(ll));
// a tract's "reach": the outline when we have it, else the point with a small buffer
const siteGeom = site => site.parcel && site.parcel.rings.length ? polyGeom(site.parcel.rings) : ptGeom(site);

/* ---------- wire a locator form ---------- */
function wireLocator({form, input, status, button, onSite, param="loc"}){
  async function go(raw){
    if(!raw.trim()) return;
    button.disabled = true; setStatus(status, "Finding the site…");
    try {
      const site = await locate(raw);
      try { const u = new URLSearchParams(location.search); u.set(param, raw.trim()); history.replaceState(null, "", "?" + u.toString() + location.hash); } catch(_){}
      setStatus(status, "Reading public records…");
      await onSite(site, raw.trim());
      setStatus(status, "");
    } catch(e){ console.error(e); setStatus(status, e.message || "Something went wrong. Try again in a minute.", true); }
    finally { button.disabled = false; }
  }
  form.addEventListener("submit", ev=>{ ev.preventDefault(); go(input.value); });
  const q = new URLSearchParams(location.search).get(param); if(q){ input.value = q; go(q); }
  return go;
}

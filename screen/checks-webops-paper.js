/* ASC Site Screen: site checks. The four first-look questions buyers ask (flood beyond the FEMA line,
   water/sewer/septic, who governs the land, access and tax status), the dirt answer, and a cited
   due diligence checklist built from them.
   Every line is one of two things: a public record, named with its source and date, or an estimate,
   labeled as one. Nothing here is a professional opinion: no boundary, no flood determination,
   no zoning conformance, no environmental conclusion, no utility capacity, no design.
   Loaded before screen.js; it uses screen.js helpers ($, esc, fmt, getJSON, qs, titleCase, track) at run time. */
"use strict";

const CHK = {
  waterCcn: "https://services2.arcgis.com/LYMgRMwHfrWWEg3s/arcgis/rest/services/PUCT_Water_CCN_Service_Areas/FeatureServer/0",
  sewerCcn: "https://services3.arcgis.com/65cjxRz7QPkb5HMT/arcgis/rest/services/PUC_CCN_SEWER_TSMS/FeatureServer/1",
  waterDistricts: "https://services2.arcgis.com/LYMgRMwHfrWWEg3s/arcgis/rest/services/TCEQ_Water_Districts/FeatureServer/0",
  rrc: "https://gis.rrc.texas.gov/server/rest/services/rrc_public/RRC_Public_Viewer_Srvs/MapServer",
  firmPanels: "https://hazards.fema.gov/arcgis/rest/services/public/NFHL/MapServer/3",
  lomr: "https://hazards.fema.gov/arcgis/rest/services/public/NFHL/MapServer/1",
  cities: "https://feature.geographic.texas.gov/arcgis/rest/services/City_Boundaries/Texas_City_Boundaries/MapServer/0",
  // pointers people use next; links only, nothing is read from them
  link: {
    msc: "https://msc.fema.gov/portal/search",
    fmcv: "https://msc.fema.gov/fmcv",
    estBfe: "https://webapps.usgs.gov/infrm/estBFE/",
    gcd: "https://www.twdb.texas.gov/groundwater/conservation_districts/index.asp",
    ossf: "https://www.tceq.texas.gov/permitting/ossf",
    wellReports: "https://www3.twdb.texas.gov/apps/waterdatainteractive/groundwaterdataviewer",
    rrcViewer: "https://gis.rrc.texas.gov/GISViewer/",
    etjLaw: "https://statutes.capitol.texas.gov/Docs/LG/htm/LG.42.htm",
    county232: "https://statutes.capitol.texas.gov/Docs/LG/htm/LG.232.htm",
    rollback: "https://statutes.capitol.texas.gov/Docs/TX/htm/TX.23.htm#23.55",
    puc: "https://www.puc.texas.gov/industry/water/utilities/map.aspx"
  }
};
const CHECK_VER = "2026-12-11";
const ptGeomS = s => ({geometry:s.center.lng+","+s.center.lat, geometryType:"esriGeometryPoint", inSR:4326});
const envGeomS = s => { const [x0,y0,x1,y1] = s.frame, a = s.P.i([x0,y0]), b = s.P.i([x1,y1]); return {geometry:[a[0],a[1],b[0],b[1]].join(","), geometryType:"esriGeometryEnvelope", inSR:4326}; };
const tractGeomS = s => ({geometry:JSON.stringify({rings:s.rings.map(r=>r.map(s.P.i)), spatialReference:{wkid:4326}}), geometryType:"esriGeometryPolygon", inSR:4326});
async function chkQuery(url, geom, extra={}, ms=12000){
  const j = await getJSON(url + "/query?" + qs({...geom, spatialRel:"esriSpatialRelIntersects", returnGeometry:false, outFields:"*", f:"json", ...extra}), {}, ms);
  if(j && j.error) throw new Error(j.error.message || "query failed"); return j.features || []; }
// FEMA and agency dates are UTC midnight epoch values: format in UTC or they read a day early in Texas
const dateTxt = v => { if(v == null || v === "") return null; const d = new Date(typeof v === "number" ? v : String(v)); return isNaN(d) ? String(v) : d.toLocaleDateString("en-US", {year:"numeric", month:"short", day:"numeric", timeZone:"UTC"}); };
/* Who serves water and sewer. A city serves inside its limits without a CCN polygon, and a MUD, WCID, SUD or FWSD
   on the tract is a retail utility, so neither case means "plan for a well". Drainage, navigation and groundwater
   districts don't serve. */
const SERVE_DIST = /\b(MUD|M\.U\.D|MUNICIPAL UTILITY|WCID|W\.C\.I\.D|WATER CONTROL AND IMPROVEMENT|SUD|SPECIAL UTILITY|FWSD|FRESH WATER SUPPLY|UTILITY DISTRICT|WSC|WATER SUPPLY CORP)/i;
const NOT_SERVE = /\b(DRAINAGE|DD\b|NAVIGATION|GROUNDWATER|SUBSIDENCE|LEVEE|RIVER AUTHORITY|IRRIGATION|IMPROVEMENT DISTRICT NO|WASTE DISPOSAL|AUTHORITY|PORT\b)/i;
function utilCtx(s){ const L = s.layers || {}, X = s._checks || {}, w = X.water || {};
  const city = L.juris && L.juris.status === "ok" && L.juris.name ? titleCase(L.juris.name) : null;
  const dists = (w.districts || []), serve = dists.find(d => SERVE_DIST.test(d) && !/DRAINAGE/i.test(d)) || null;
  return {city, serve, taxDist: serve || dists.find(d => !NOT_SERVE.test(d)) || null}; }
/* Texas cities with no zoning ordinance. The city's development rules and deed restrictions do that work there. */
const NO_ZONING = {HOUSTON:"Houston has no conventional citywide zoning. Verify applicable development rules and recorded restrictions with the city and title team"};
const noZoning = name => name ? NO_ZONING[String(name).toUpperCase().replace(/^CITY OF\s+/,"").trim()] || null : null;
/* cities that annex areas for limited purposes (strategic partnership agreements with MUDs) */
const LPA_CITY = /^(CITY OF\s+)?(HOUSTON|SAN ANTONIO)$/i;
const uniq = a => [...new Set(a.filter(Boolean))];
// utility and district names keep their usual capitals (MUD, WSC, SUD…)
const tcU = t => titleCase(t).replace(/\b(Mud|Wsc|Sud|Fwsd|Wcid|Mwd|Pud|Swsc|Llc|Lp|Ii|Iii|Iv)\b/g, w => w.toUpperCase());

/* ===== Sample answers (illustrative sites; no lookups) ===== */
const SAMPLE_CHECKS = {
  ind: {water:{water:["Sample Water Supply Corp"], sewer:[], districts:[]}, extraFlood:{panel:"48113C0XXXK (sample)", eff:"Illustrative", lomr:0}, wells:{n:1, pipes:1}, city:{nearest:"Sample City", mi:1.4}},
  retail: {water:{water:["City of Sample"], sewer:["City of Sample"], districts:[]}, extraFlood:{panel:"48085C0XXXL (sample)", eff:"Illustrative", lomr:1}, wells:{n:0, pipes:0}, city:null},
  dc: {water:{water:["Sample SUD"], sewer:[], districts:["Sample County MUD No. 1"]}, extraFlood:{panel:"48139C0XXXF (sample)", eff:"Illustrative", lomr:0}, wells:{n:2, pipes:2}, city:{nearest:"Sample Town", mi:3.2}}
};

/* ===== Lookups ===== */
// checks that failed, or came back with a part missing
function checksMissed(s){ const X = s._checks || {}; return ["flood2","water","septic","rrc"].filter(k => { const c = X[k]; if(!c || c.status === "wait" || c.asking) return false;
  return c.status === "fail" || (k === "flood2" ? c.lomr == null : k === "water" ? !c.water || !c.sewer || !c.districts : k === "rrc" ? c.pipes == null : false); }); }
// a second ask fills gaps; it never drops a record that was already read
function checkMerge(had, now){ const out = {...now}; if(!had) return out;
  for(const k of Object.keys(had)) if(out[k] == null && had[k] != null) out[k] = had[k];
  if(now.lomr == null && had.lomr != null) out.lomrs = had.lomrs;
  if(now.pipes == null && had.pipes != null) out.ops = had.ops;
  if(had.wells > now.wells){ out.wells = had.wells; out.orphan = had.orphan; }
  return out; }
async function runChecks(s, only){
  if(!s || (s._checks && !only)) return; const X = only ? s._checks : s._checks = {status:"wait"}; s.extra = s.extra || {};
  if(s.sample){ const d = SAMPLE_CHECKS[s.sampleId] || SAMPLE_CHECKS.ind;
    Object.assign(X, {status:"ok", water:{status:"ok", ...d.water}, septic:{status:"ok", rating:s.sampleId==="retail"?null:"Very limited", share:.7, why:"slow water movement (sample)"},
      flood2:{status:"ok", ...d.extraFlood}, rrc:{status:"ok", wells:d.wells.n, pipes:d.wells.pipes}, near:{status:"ok", ...(d.city||{nearest:null})}});
    s.extra.gov = {etj: d.city ? {status:"ok", name:d.city.nearest, mi:d.city.mi} : {status:"ok", name:null}}; renderChecks(s); return; }
  const tasks = {
    water: async()=>{ const [w, sw, d] = await Promise.all([
        chkQuery(CHK.waterCcn, ptGeomS(s), {outFields:"UTILITY,CCN_NO"}).catch(()=>null),
        chkQuery(CHK.sewerCcn, ptGeomS(s), {outFields:"UTILITY,CCN_NO"}).catch(()=>null),
        chkQuery(CHK.waterDistricts, ptGeomS(s), {outFields:"NAME,TYPE_DESCRIPTION,STATUS_DESCRIPTION"}).catch(()=>null)]);
      if(!w && !sw && !d) throw new Error("no service answered");
      const nm = f => f ? uniq(f.map(x=>tcU(x.attributes.UTILITY) + (x.attributes.CCN_NO ? ` (CCN ${x.attributes.CCN_NO})` : ""))) : null;
      return {water:nm(w), sewer:nm(sw), districts:d ? uniq(d.map(x=>{ const a = x.attributes; return tcU(a.NAME) + (a.TYPE_DESCRIPTION && !/^\s*(other|unknown|n\/?a)\s*$/i.test(a.TYPE_DESCRIPTION) ? `, ${String(a.TYPE_DESCRIPTION).toLowerCase()}` : "") + (a.STATUS_DESCRIPTION && !/active/i.test(a.STATUS_DESCRIPTION) ? ` (${String(a.STATUS_DESCRIPTION).toLowerCase()})` : ""); })) : null}; },
    septic: async()=>septicRating(s),
    flood2: async()=>{ const [pan, lo] = await Promise.all([chkQuery(CHK.firmPanels, ptGeomS(s), {outFields:"FIRM_PAN,EFF_DATE,PANEL_TYP"}), chkQuery(CHK.lomr, envGeomS(s), {outFields:"CASE_NO,EFF_DATE"}).catch(()=>null)]);
      const p = typeof pickPanel === "function" ? pickPanel(pan, s.county) : pan[0] && pan[0].attributes; return {panel:p ? p.FIRM_PAN : null, eff:p ? dateTxt(p.EFF_DATE) : null, unmapped:p && /NOT PRINTED|UNMAPPED/i.test(p.PANEL_TYP||""), lomr:lo ? lo.length : null, lomrs:(lo||[]).slice(0,3).map(x=>({c:x.attributes.CASE_NO, d:dateTxt(x.attributes.EFF_DATE)}))}; },
    rrc: async()=>{ const g = {...tractGeomS(s), distance:150, units:"esriSRUnit_Meter"};
      const [w, o, pl] = await Promise.all([chkQuery(CHK.rrc + "/1", g, {outFields:"API"}), chkQuery(CHK.rrc + "/2", g, {outFields:"*"}).catch(()=>null), chkQuery(CHK.rrc + "/13", {...tractGeomS(s), distance:100, units:"esriSRUnit_Meter"}, {outFields:"OPERATOR,COMMODITY_DESCRIPTION"}).catch(()=>null)]);
      return {wells:w.length + (o ? o.length : 0), orphan:o ? o.length : 0, pipes:pl ? uniq(pl.map(x=>x.attributes.OPERATOR)).length : null, ops:pl ? uniq(pl.map(x=>tcU(x.attributes.OPERATOR))).slice(0,3) : []}; },
    near: async()=>{ const j = s.layers.juris; if(j && j.status==="ok" && j.name) return {inside:j.name};
      const f = await chkQuery(CHK.cities, {...ptGeomS(s), distance:8047, units:"esriSRUnit_Meter"}, {outFields:"CITY_NAME", returnGeometry:true, outSR:4326, maxAllowableOffset:0.0005});
      const all = []; for(const x of f){ const d = minDistMi(s, x.geometry && x.geometry.rings || []), nm = titleCase(x.attributes.CITY_NAME || x.attributes.city_name);
        if(d == null || !nm) continue; const k = all.find(c=>c.name===nm); if(k) k.mi = Math.min(k.mi, d); else all.push({name:nm, mi:d}); }
      all.sort((a,b)=>a.mi-b.mi); const best = all[0];
      // a farther, bigger city can hold the ETJ (up to 5 mi at 100,000+ people), so every city within 5 mi is named
      return best ? {nearest:best.name, mi:best.mi, others:all.slice(1).filter(c=>c.mi <= 5).slice(0,3)} : {nearest:null}; }
  };
  const ask = keys => Promise.all(keys.map(async k=>{ const had = X[k] && X[k].status === "ok" ? X[k] : null; if(had) had.asking = true; else X[k] = {status:"wait"};
    if(only && s === current) renderChecks(s);
    try { X[k] = checkMerge(had, {status:"ok", ...(await withTimeout(tasks[k](), k === "septic" ? 45000 : 16000))}); } catch(e){ X[k] = had || {status:"fail", err:String(e.message||e)}; }
    X[k].asking = false;
    if(s === current) renderChecks(s); }));
  await ask(only || Object.keys(tasks));
  // map screens: what missed gets one more try by itself
  if(!only && s.mapSelected && s === current && checksMissed(s).length){ await sleep(2500); if(s === current) await ask(checksMissed(s)); }
  X.status = "ok";
  const nr = X.near; s.extra.gov = {etj: nr && nr.status==="ok" && !nr.inside && nr.nearest && nr.mi <= 5 ? {status:"ok", name:nr.nearest, mi:nr.mi} : {status:"ok", name:null}};
  if(s === current && s.mapSelected && window.LotMap) LotMap.updateReadiness(s);
  if(s === current){ renderChecks(s); if(!only) track("findings_view", {checks:Object.values(X).filter(v=>v&&v.status==="ok").length}); }
}
// distance in miles from the site center to the nearest point on any ring edge (not just the vertices)
function minDistMi(s, ringsLL){ let best = null; const c = s.center, kx = Math.cos(c.lat*Math.PI/180)*69.17, ky = 69.17;
  const xy = ([lng,lat]) => [(lng-c.lng)*kx, (lat-c.lat)*ky];
  for(const r of ringsLL) for(let i=0;i<r.length;i++){ const a = xy(r[i]), b = xy(r[(i+1)%r.length]), dx = b[0]-a[0], dy = b[1]-a[1], L2 = dx*dx+dy*dy;
    const t = L2 ? Math.max(0, Math.min(1, -(a[0]*dx+a[1]*dy)/L2)) : 0, d = Math.hypot(a[0]+t*dx, a[1]+t*dy); if(best == null || d < best) best = d; }
  return best; }

/* NRCS soil survey: the "ENG - Septic Tank Absorption Fields" rating of the major components on the tract */
async function septicRating(s){
  const ringsLL = s.rings.map(r=>r.map(s.P.i));
  const polys = ringsLL.map(r => { let p = r.length > 160 ? r.filter((_,i)=>i%Math.ceil(r.length/160)===0) : r.slice(); if(p[0][0]!==p[p.length-1][0]||p[0][1]!==p[p.length-1][1]) p.push(p[0]); return "((" + p.map(q=>q[0].toFixed(6)+" "+q[1].toFixed(6)).join(",") + "))"; });
  const wkt = polys.length === 1 ? "POLYGON" + polys[0] : "MULTIPOLYGON(" + polys.join(",") + ")";
  const q = `~DeclareGeometry(@aoi)~
select @aoi = geometry::STGeomFromText('${wkt}', 4326).MakeValid()
select P.mukey, sum(P.mupolygongeo.STIntersection(@aoi).STArea()) as a,
 (select top 1 ci.interphrc from component c join cointerp ci on ci.cokey=c.cokey where c.mukey=P.mukey and c.majcompflag='Yes' and ci.mrulename='ENG - Septic Tank Absorption Fields' and ci.ruledepth=0 order by c.comppct_r desc) as r,
 (select top 1 ci.interphrc from component c join cointerp ci on ci.cokey=c.cokey where c.mukey=P.mukey and c.majcompflag='Yes' and ci.mrulename='ENG - Septic Tank Absorption Fields' and ci.ruledepth=1 order by c.comppct_r desc, ci.interphr desc) as why
from mupolygon P where P.mupolygongeo.STIntersects(@aoi)=1 group by P.mukey`;
  const j = await getJSON("https://SDMDataAccess.sc.egov.usda.gov/Tabular/post.rest", {method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({format:"JSON+COLUMNNAME", query:q})}, 14000, {tries:3});
  const rows = (j.Table||[]).slice(1), tot = rows.reduce((t,r)=>t+(+r[1]||0),0) || 1, by = {};
  for(const r of rows){ const k = r[2] || "Not rated"; by[k] = by[k] || {share:0, why:[]}; by[k].share += (+r[1]||0)/tot; if(r[3]) by[k].why.push(r[3]); }
  const top = Object.entries(by).sort((a,b)=>b[1].share-a[1].share)[0];
  return top ? {rating:top[0], share:top[1].share, why:uniq(top[1].why)[0] ? uniq(top[1].why)[0].toLowerCase() : null, all:by} : {rating:null};
}

/* ===== Dirt answer: rough balanced cut and fill from public lidar, or an honest "can't size it" ===== */
function dirtAnswer(s){
  const t = s && s.layers && s.layers.terrain; if(!t || t.status !== "ok" || !t.ok) return {ok:false, why:"Public lidar for this tract hasn't loaded."};
  if(s.pin) return {ok:false, why:"There's no parcel at this pin, so there's no pad area to size."};
  const gsd = t.grid && t.grid.lidar && t.grid.lidar.gsd;
  if(!s.sample && t.grid && t.grid.lidar && t.grid.lidar.unknown) return {ok:false, retry:true, why:"The lidar catalog didn't answer this time, so we can't tell if this ground was flown with lidar. Run it again in a minute."};
  if(t.grid && t.grid.standIn) return {ok:false, why:"The finer USGS ground didn't come back this time, and the 10 m national model is too coarse to size dirt from."};
  if(!s.sample && (!gsd || gsd >= 5)) return {ok:false, why:"There's no public lidar here, only the coarse national elevation model. Public data can't size this one. A topographic survey can."};
  if(s.acres > 200) return {ok:false, why:"At " + acTxt(s.acres) + " acres the whole-tract number isn't useful. Draw the pad you have in mind instead."};
  if(t.relief > 120 || (t.p90 || 0) > 25) return {ok:false, why:"The ground is steep or broken enough that a single-plane estimate would mislead. Public data can't size this one. A survey can."};
  const cut = t.balanceCY, swell = 1.25, loadCY = 14, loads = Math.ceil(cut*swell/loadCY), perAc = cut / Math.max(s.acres, .01);
  const band = v => { const lo = v*0.6, hi = v*1.5, r = x => x >= 10000 ? Math.round(x/1000)*1000 : x >= 1000 ? Math.round(x/100)*100 : Math.round(x/10)*10; return [r(lo), r(hi)]; };
  return {ok:true, cut, fill:cut, net:0, loads, perAc, slope:t.planeSlope, fall:t.fallDir, cell:t.cellFt, band:band(cut), loadBand:band(loads)};
}

/* ===== Rendering ===== */
const CHK_SHOW = {flood:1, wet:1, access:1, dirt:1};
const CHK_CARD = (k, h, body, src, opt={}) => `<article class="chk${opt.wait?" wait":""}${opt.flag?" flag":""}" data-k="${k}"><header><h3>${h}</h3>${opt.tag?`<span class="chk-tag">${opt.tag}</span>`:""}</header>${body}${opt.wait ? "" : `<button type="button" class="chk-more" aria-expanded="false">Details</button>`}<p class="chk-src">${src}</p>${CHK_SHOW[k] && !opt.wait ? `<button type="button" class="chk-show" data-show="${k}">Show on the sheet</button>` : ""}${opt.cta||""}</article>`;
/* "Source A and source B, read Dec 30, 2026." A date is given only for a source that answered. */
function readFrom(s, list){
  if(!s.mapSelected) return `${list.map(x=>x[0]).join(", ")}, read ${today()}.`;
  const by = st => list.filter(x=>st.includes(x[1] && x[1].status || "wait")), names = l => l.map(x=>x[0]).join(", ");
  const ok = by(["ok","none"]), wait = by(["wait"]), miss = by(["fail"]), at = ok.map(x=>x[1].read_at).filter(Boolean).sort().pop();
  return [ok.length && `${names(ok)}, read ${at ? new Date(at).toLocaleDateString("en-US",{year:"numeric",month:"short",day:"numeric"}) : today()}.`, wait.length && `${names(wait)}: still reading.`, miss.length && `${names(miss)}: not read this time.`].filter(Boolean).join(" "); }
const waitBody = `<p class="chk-wait">Reading public records…</p>`;
const failBody = what => `<p class="chk-fail">The ${what} service didn't answer this time. <button type="button" class="linkbtn" data-rechk="1">Try again</button></p>`;
function checksFor(s){
  const X = s._checks || {}, L = s.layers, cards = [];
  // 1. Flood beyond the FEMA line
  { const f = L.flood, f2 = X.flood2, ok = f && f.status === "ok"; let b = "";
    if(!f || f.status === "wait") b = waitBody;
    else if(f.status === "none") b = `<p class="chk-big">No FEMA flood map here</p><ul class="chk-list"><li>Unstudied, not cleared. FEMA may hold a paper map: <a href="${CHK.link.msc}" target="_blank" rel="noopener">FEMA Map Service Center</a>.</li>`
        + (f2 && f2.status === "ok" && f2.panel ? `<li>FIRM panel ${esc(f2.panel)}${f2.eff ? `, effective ${esc(f2.eff)}` : ""}</li>` : "")
        + `<li>The city or county may have its own drainage study.</li></ul>`
        + `<p class="chk-next">Look further: <a href="${CHK.link.estBfe}" target="_blank" rel="noopener">estimated flood heights where FEMA has none</a>, <a href="${CHK.link.fmcv}" target="_blank" rel="noopener">pending FEMA map changes</a>.</p>`;
    else if(!ok) b = failBody("FEMA flood map");
    else { const share = f.shareSFHA || 0, zones = (f.zonesOnTract||[]).join(", ");
      b = `<p class="chk-big">${esc(floodFinding(f))}${f.shareFloodway > .005 ? `, ${fmt(f.shareFloodway*100,0)}% floodway` : ""}</p><ul class="chk-list">`
        + (zones ? `<li>Zones: ${esc(zones)}</li>` : "")
        + (f.bfe && !s.sample ? `<li><b>Base flood elevation ${fmt(f.bfe.ft, f.bfe.ft % 1 ? 1 : 0)} ft${f.bfe.datum ? ` (${esc(f.bfe.datum.replace(/NAVD\s*88/i,"NAVD 88"))})` : ""}</b> at the tract center</li>` : "")
        + (f2 && f2.status === "ok" ? `<li>${f2.panel ? `FIRM panel ${esc(f2.panel)}${f2.eff ? `, effective ${esc(f2.eff)}` : ""}` : "No FIRM panel found at the center point"}</li><li>${f2.lomr == null ? "Map revisions (LOMR) not read this time" : f2.lomr ? `${f2.lomr} map revision${f2.lomr>1?"s":""} (LOMR) inside this frame${f2.lomrs && f2.lomrs[0] && f2.lomrs[0].c ? `: case ${esc(f2.lomrs[0].c)}` : ""}` : "No map revisions (LOMR) inside this frame"}</li>` : f2 && f2.status === "wait" ? `<li class="muted">Reading the FIRM panel and map revisions…</li>` : "")
        + (!s.sample && f.cover != null && f.cover < .995 ? `<li>${fmt((1-f.cover)*100,0)}% of the screened area had no returned FEMA zone coverage. Not cleared.</li>` : "")
        + `<li>Many Texas cities and counties regulate to newer rainfall (Atlas 14) than the FEMA panel.</li></ul>`
        + `<p class="chk-next"><a href="${CHK.link.msc}" target="_blank" rel="noopener">Official panel</a> · <a href="${CHK.link.fmcv}" target="_blank" rel="noopener">Pending map changes</a> · <a href="${CHK.link.estBfe}" target="_blank" rel="noopener">Estimated flood heights</a></p>`; }
    cards.push(CHK_CARD("flood", "Flood", b, readFrom(s, [["FEMA National Flood Hazard Layer", s.sample ? {status:"ok"} : f]]).replace(/\.$/, f2 && f2.eff ? `; panel effective ${esc(f2.eff)}.` : "."),
      {flag: ok && f.shareSFHA > 0, tag:"Public record", cta:`<a class="chk-cta" href="#quote" data-from="flood" data-need="elevation">Elevation certificate quote</a>`})); }
  // 2. Water, sewer and septic
  { const w = X.water, sp = X.septic; let b = "";
    if(!w || w.status === "wait") b = waitBody;
    else if(w.status === "fail") b = failBody("utility service-area");
    else { const u = utilCtx(s), inCity = u.city, sd = u.serve;
      if(s.mapSelected){
        const show=(name,v)=>v==null?`<li><b>${name}:</b> not read this time.</li>`:v.length?`<li><b>${name}:</b> ${esc(v.join("; "))} (mapped service territory).</li>`:`<li><b>${name}:</b> no certificated service territory returned at the reference point. Ask the local utility.</li>`;
        const who=(name,v)=>v==null?`${name} not read this time`:v.length?`${name}: ${String(v[0]).replace(/\s*\((?:CCN|cert\.?)[^)]*\)/ig,"").replace(/\bCity Of\b/g,"City of").replace(/\bTown Of\b/g,"Town of").trim()}`:`${name}: none mapped`;
        // nothing mapped is the normal answer inside a city, so say who to ask instead
        const bare=w.water&&w.sewer&&!w.water.length&&!w.sewer.length;
        b=bare?`<p class="chk-big">${inCity?`Ask the City of ${esc(inCity)}`:sd?`Ask ${esc(sd)}`:"No mapped provider"}</p><p>${inCity||sd?"":"Ask the nearest city or water supplier who serves this land. "}No water or sewer service territory is mapped at this point.</p>`:`<p class="chk-big">${esc(who("Water",w.water))}<br>${esc(who("Sewer",w.sewer))}</p><p>Mapped service territories. Reference-point lookup only. A service territory is not a connection or a capacity commitment.</p>`;if(!bare||w.districts?.length)b+=`<ul class="chk-list">${bare?"":show("Water",w.water)+show("Sewer",w.sewer)}${w.districts?.length?`<li><b>Districts at reference point:</b> ${esc(w.districts.join("; "))}. Verify the district's service and tax status.</li>`:""}</ul>`;
      }else{
      // the headline names the provider only; CCN numbers stay in the details below
      const short = n => String(n).replace(/\s*\((?:CCN|cert\.?)[^)]*\)/ig,"").replace(/\bCity Of\b/g,"City of").replace(/\bTown Of\b/g,"Town of").trim();
      const wN = w.water && w.water.length ? short(w.water[0]) : w.water ? (inCity ? `City of ${inCity}` : sd || "") : null,
            sN = w.sewer && w.sewer.length ? short(w.sewer[0]) : w.sewer ? (inCity ? `City of ${inCity}` : sd || "") : null;
      // null = that service wasn't read (not the same as nothing mapped); "" = read, nothing mapped
      const part = (lab, n) => n == null ? `${lab} not read this time` : n ? `${lab}: ${n}` : `${lab}: none mapped`;
      const head = wN == null && sN == null ? "Water and sewer providers not read this time"
        : wN && sN && wN.toUpperCase() === sN.toUpperCase() ? `Water and sewer: ${wN}`
        : wN === "" && sN === "" ? "No water or sewer provider mapped"
        : `${part("Water", wN)} · ${part("Sewer", sN)}`;
      b = `<p class="chk-big">${esc(head)}</p><ul class="chk-list"><li><b>Water:</b> ${w.water && w.water.length ? esc(w.water.join("; ")) : w.water ? (inCity ? `City of ${esc(inCity)} (inside city limits).` : sd ? `${esc(sd)}, mapped on the tract.` : "none mapped. Expect a well.") : "not read this time"}</li>`
        + `<li><b>Sewer:</b> ${w.sewer && w.sewer.length ? esc(w.sewer.join("; ")) : w.sewer ? (inCity ? `City of ${esc(inCity)} (inside city limits).` : sd ? `${esc(sd)}, mapped on the tract.` : "none mapped. Expect septic.") : "not read this time"}</li>`
        + (w.districts && w.districts.length ? `<li><b>Special districts:</b> ${esc(w.districts.join("; "))}. A MUD, WCID or FWSD can levy its own tax.</li>` : "")
        + `</ul>`; }}
    const onSewer = !!(w && w.status === "ok" && ((w.sewer && w.sewer.length) || utilCtx(s).city || utilCtx(s).serve));
    if(s.mapSelected && sp && sp.status === "ok" && sp.rating) b += `<p class="chk-sub"><b>Public soil rating:</b> ${esc(sp.rating)}. Relevant only if disposal needs evaluation; not a suitability finding.</p>`;
    else if(sp && sp.status === "ok" && sp.rating && onSewer) b += `<p class="chk-sub muted"><b>Septic soils:</b> ${esc(sp.rating)} (only matters off sewer).</p>`;
    else if(sp && sp.status === "ok" && sp.rating) b += `<p class="chk-sub"><b>Septic soils:</b> ${esc(sp.rating)} on ${fmt(sp.share*100,0)}% of the tract${sp.why ? ` (${esc(sp.why)})` : ""}.</p>`;
    else if(sp && sp.status === "wait") b += `<p class="chk-sub muted">Reading the soil survey's septic rating…</p>`;
    else if(sp && sp.status === "fail") b += `<p class="chk-sub muted">The soil survey's septic rating wasn't read this time. <button type="button" class="linkbtn" data-rechk="1">Try again</button></p>`;
    else if(sp && sp.status === "ok" && !sp.rating && !s.sample) b += `<p class="chk-sub muted">The soil survey has no septic rating for this ground.</p>`;
    b += `<p class="chk-next">${s.mapSelected?"Confirm actual water and sewer availability, line location and capacity with the provider. Ask for a will-serve letter.":"A service area is the right to serve, not a line at the tract. Ask for a will-serve letter."}${onSewer || s.mapSelected ? "" : ` Wells answer to the <a href="${CHK.link.gcd}" target="_blank" rel="noopener">groundwater district</a>.`}</p>`;
    cards.push(CHK_CARD("water", "Water and sewer", b, readFrom(s, [["PUC service areas (CCN)", w && w.status === "ok" && !w.water && !w.sewer ? {status:"fail"} : w], ["TCEQ water districts", w && w.status === "ok" && !w.districts ? {status:"fail"} : w], ["NRCS soil survey", sp]]), {tag:"Public record", cta:`<a class="chk-cta" href="#quote" data-from="water" data-need="boundary">Survey for a utility easement or plat</a>`})); }
  // Wetlands and streams (map screens): both layers were read and drawn but had no answer card
  if(s.mapSelected){ const w = L.wet, h = L.water, names = h && h.status === "ok" ? [...new Set(h.names||[])].filter(Boolean) : []; let b;
    if(!w || w.status === "wait") b = waitBody;
    else if(w.status !== "ok") b = failBody("wetlands inventory");
    else b = `<div><p class="chk-big">${wetPositive(w) ? `About ${wetPercent(w)} mapped wetland or water` : "No mapped wetlands"}</p><p>${wetPositive(w) ? esc(w.typesOnTract.join(", ")) : w.nearby ? "None on the selected lots. Some mapped nearby." : "None on or next to the selected lots."}</p></div>`;
    b += !h || h.status === "wait" ? `<p>Streams: reading…</p>` : h.status !== "ok" ? `<p>Streams weren't read this time.</p>` : `<p>${h.crossing ? `Mapped stream or water body on the lots${names.length ? `: ${esc(names.join(", "))}` : ""}.` : "No mapped stream crosses the lots."}</p>`;
    b += `<p class="chk-next">The inventory is drawn from aerials. A wetland consultant confirms what is on the ground.</p>`;
    cards.push(CHK_CARD("wet", "Wetlands and streams", b, readFrom(s, [[typeof wetSource === "function" ? wetSource(w) : "USFWS National Wetlands Inventory", w], ["USGS hydrography", h]]), {tag:"Public record", wait:!w || w.status === "wait"})); }
  // 3. Who governs this land
  { const j = L.juris, nr = X.near, r = s.refs || {}; let b = "";
    if(!j || j.status === "wait") b = waitBody;
    else { const inside = j.status==="ok" && (j.name || (s.sample && j.text && !/outside/i.test(j.text)));
      const cityName = j.name ? titleCase(j.name) : null;
      if(j.status !== "ok") b = failBody("city limits");
      else if(s.mapSelected) b = `<p class="chk-big">${cityName ? "City of "+esc(cityName) : "Outside mapped city limits"}</p><p>At the reference point only. Confirm jurisdiction, city limits, zoning (if applicable), ETJ and platting rules across the entire selection.${noZoning(cityName)?" "+esc(noZoning(cityName)):""}</p>`;
      else if(inside) b = `<p class="chk-big">${cityName ? `City of ${esc(cityName)}` : esc(j.text)}</p><p>${noZoning(cityName) ? `Inside city limits. ${esc(noZoning(cityName))}.` : "Inside city limits: city zoning, platting and permits."}</p>`;
      else { const etj = nr && nr.status === "ok" && nr.nearest && nr.mi != null;
        b = `<p class="chk-big">${etj && nr.mi <= 5 ? `Unincorporated, ${fmt(nr.mi,1)} mi from ${esc(nr.nearest)}` : "Unincorporated county land"}</p>`
          + `<ul class="chk-list"><li>No zoning. The county handles platting, floodplain and septic.</li>`
          + (etj && nr.mi <= 5 ? `<li>May be in the ${esc(nr.nearest)} ETJ (city platting rules). Check the city's ETJ map.</li>`
            + (nr.others && nr.others.length ? `<li>Also within 5 miles: ${esc(nr.others.map(c=>`${c.name} (${fmt(c.mi,1)} mi)`).join(", "))}. A bigger city's ETJ reaches farther (½ mile under 5,000 people, up to 5 miles at 100,000).</li>` : "")
            + (LPA_CITY.test(nr.nearest||"") ? `<li>${esc(nr.nearest)} also has limited-purpose annexation areas. Ask the city.</li>` : "")
            + `<li>Leaving an ETJ takes a petition with a metes and bounds description.</li>` : nr && nr.status === "wait" ? `<li class="muted">Looking for the nearest city…</li>` : nr && nr.status === "ok" ? `<li>No city within 5 miles, so no ETJ likely.</li>` : `<li>The nearest-city lookup didn't answer, so an ETJ isn't ruled out. Ask the county.</li>`)
          + `</ul>`; }
      const platted = readsPlatted(s);
      b += `<p class="chk-sub"><b>Plat:</b> ${s.legal ? (platted ? `Reads as platted ("${esc(String(s.legal).slice(0,60))}").` : `Reads as acreage with no plat named ("${esc(String(s.legal).slice(0,60))}"). Dividing it usually needs a plat.`) : "No legal description on the roll."}</p>`
        + `<p class="chk-next">Deed restrictions aren't mapped. A title commitment lists them.</p>`; }
    cards.push(CHK_CARD("governs", "Who governs it", b, `${s.mapSelected ? readFrom(s, [["Appraisal legal description", {status:"ok"}], ["TxGIO city boundaries", j]]) : `TxGIO city boundaries and the appraisal legal description, read ${today()}.`} <a href="${CHK.link.etjLaw}" target="_blank" rel="noopener">ETJ rules</a>, <a href="${CHK.link.county232}" target="_blank" rel="noopener">county platting rules</a>.`,
      {tag:"Public record", cta:`<a class="chk-cta" href="#quote" data-from="governs" data-need="plat">Platting or ETJ release survey quote</a>`})); }
  // 4. Access, owner and tax status
  { const rd = L.road, p0 = s.parcels && s.parcels.length === 1 ? s.parcels[0] : null, rc = X.rrc; let b = "";
    if(!rd || rd.status === "wait") b = waitBody;
    else { b = `<p class="chk-big">${rd.status === "ok" ? esc(roadText(rd,true)) : "Road map not read this time"}</p><ul class="chk-list"><li>Road centerline proximity only. Legal access not checked.</li>`
        + (p0 && p0.owner ? `<li><b>Name on appraisal roll:</b> ${typeof ownerHTML === "function" ? ownerHTML(p0.owner) : esc(p0.owner)}${s.taxYear ? `, ${esc(s.taxYear)} appraisal roll` : ""}</li>` : "")
        + `<li><b>Ag valuation:</b> on the appraisal district record. A change of use can trigger <a href="${CHK.link.rollback}" target="_blank" rel="noopener">rollback tax</a>. Ask the appraisal district about this property.</li>`
        + (rc && rc.status === "ok" ? `<li><b>Oil and gas:</b> ${rc.wells ? `${rc.wells} Railroad Commission well location${rc.wells>1?"s":""} on or within about 500 ft of the tract${rc.orphan ? `, ${rc.orphan} listed as orphaned` : ""}.` : "No Railroad Commission well locations on or within about 500 ft."} ${rc.pipes == null ? "Pipeline routes not read this time." : rc.pipes ? `${rc.pipes} pipeline operator${rc.pipes>1?"s":""} within about 300 ft${rc.ops && rc.ops.length ? ` (${esc(rc.ops.join(", "))})` : ""}.` : "No pipeline routes mapped within about 300 ft."}</li>` : rc && rc.status === "wait" ? `<li class="muted">Reading Railroad Commission wells and pipelines…</li>` : "")
        + `</ul>`; }
    cards.push(CHK_CARD("access", "Nearby roads and appraisal record", b, readFrom(s, [[rd && rd.src === "OpenStreetMap" ? "OpenStreetMap roads" : "TxDOT roads", rd], ["county appraisal roll (TxGIO)", {status:"ok"}], ["Railroad Commission GIS", rc]]),
      {tag:"Public record", cta:`<a class="chk-cta" href="#quote" data-from="access" data-need="boundary">Boundary survey quote</a>`})); }
  // 5. Dirt
  cards.push(dirtCard(s));
  return cards.join("");
}
function roadWords(rd){ try { return roadText(rd, false); } catch(_){ return "Road map not read this time. Legal access not checked."; } }
function dirtCard(s){
  const t = s.layers.terrain; if(!t || t.status === "wait" || t.grid?.lidar?.checking) return CHK_CARD("dirt", "Dirt", waitBody, "USGS 3D Elevation Program lidar.", {tag:"Estimate"});
  const d = dirtAnswer(s);
  // elevation read, lidar catalog silent: give the relief and slope that did come back, and say what is missing
  if(!d.ok && s.mapSelected && t.status === "ok" && t.ok && t.grid && t.grid.lidar && t.grid.lidar.unknown)
    return CHK_CARD("dirt", "Dirt", `<div><p class="chk-big">About ${fmt(t.relief,0)} ft of relief</p><p>Average slope about ${fmt(t.meanSlope,1)}%${t.fallDir ? `, falling ${esc(t.fallDir)}` : ""}.</p></div><p>Cut and fill aren't sized. The lidar catalog didn't answer, so we can't tell if this ground was flown with lidar. <button type="button" class="linkbtn" data-retry="terrain">Try again</button></p>`,
      `USGS 3D Elevation Program at about ${fmt(t.cellFt,0)} ft, read ${today()}.`, {tag:"Estimate", cta:`<a class="chk-cta" href="#quote" data-from="dirt" data-need="topo">Topographic survey quote</a>`});
  if(!d.ok) return CHK_CARD("dirt", "Dirt", `<p class="chk-big">Not sized</p><p>${esc(d.why)}</p>`, readFrom(s, [["USGS 3D Elevation Program", t]]), {tag:"Estimate", cta:`<a class="chk-cta" href="#quote" data-from="dirt" data-need="topo">Topographic survey quote</a>`});
  const small = d.cut < 100, cy = small ? "Under 100" : `${fmt(d.band[0])}–${fmt(d.band[1])}`, ld = small ? "A few" : `${fmt(d.loadBand[0])}–${fmt(d.loadBand[1])}`;
  const b = `<div class="dirt-nums"><div><b>${cy}</b><span>CY cut</span></div><div><b>${cy}</b><span>CY fill</span></div><div><b>about 0</b><span>net, balanced on site</span></div><div><b>${ld}</b><span>truck loads if hauled</span></div></div>`
    + `<canvas class="dirt-pic" width="560" height="200" aria-label="Where the ground sits above and below a best-fit plane, estimate"></canvas>`
    + `<p>Dirt moved to level the tract to one plane${d.fall ? ` (falling ${fmt(d.slope,1)}% to the ${esc(d.fall)})` : ""}. 14 CY trucks, 25% swell.</p>`;
  const gu = gradeLink(s);
  return CHK_CARD("dirt", "Dirt", b, `Estimate from USGS 3DEP lidar at about ${fmt(d.cell,0)} ft, read ${today()}.`,
    {tag:"Estimate", cta:`${gu ? `<a class="chk-cta" href="${esc(gu)}" target="_blank" rel="noopener" data-grade="1">Draw your pad on this parcel</a>` : ""}<a class="chk-cta" href="#quote" data-from="dirt" data-need="topo">Topographic survey quote</a>`});
}
function gradeLink(s){
  const base = (document.querySelector("[data-grade-url]") || {}).dataset ? (document.querySelector("[data-grade-url]")||{dataset:{}}).dataset.gradeUrl : null;
  const url = base || (ON_SITE ? null : (BASE || "./") + "../grade/"); if(!url || s.sample || s.pin || (s.mapSelected && s.unionOutline && (s.unionOutline.length!==1 || s.unionOutline[0].length!==1))) return url && s.sample ? url : null;
  const r = s.rings[0].map(s.P.i), step = Math.ceil(r.length/40);
  return url + "?outline=" + r.filter((_,i)=>i%step===0).map(([lng,lat])=>lat.toFixed(6)+","+lng.toFixed(6)).join(";");
}
function drawDirtPic(s){
  const cv = document.querySelector("#checks .dirt-pic"), t = s.layers.terrain; if(!cv || !t || !t.grid) return;
  const g = t.grid, ctx = cv.getContext("2d"), W = cv.width, H = cv.height; ctx.clearRect(0,0,W,H);
  // residuals against the best-fit plane, inside the tract
  const pts = []; for(let j=0;j<g.ny;j++) for(let i=0;i<g.nx;i++){ const x = g.x0+(i+.5)*g.dx, y = g.ytop-(j+.5)*g.dy; if(!inTract(s,x,y)) continue; const z = g.z[j*g.nx+i]; if(!isNaN(z)) pts.push([x,y,z,i,j]); }
  if(pts.length < 6) return;
  let n=pts.length,sx=0,sy=0,sz=0,sxx=0,syy=0,sxy=0,sxz=0,syz=0; for(const [x,y,z] of pts){ sx+=x; sy+=y; sz+=z; sxx+=x*x; syy+=y*y; sxy+=x*y; sxz+=x*z; syz+=y*z; }
  const mx=sx/n,my=sy/n,mz=sz/n,Cxx=sxx/n-mx*mx,Cyy=syy/n-my*my,Cxy=sxy/n-mx*my,Cxz=sxz/n-mx*mz,Cyz=syz/n-my*mz,D=Cxx*Cyy-Cxy*Cxy;
  const a = D?(Cxz*Cyy-Cyz*Cxy)/D:0, b = D?(Cyz*Cxx-Cxz*Cxy)/D:0, c = mz-a*mx-b*my;
  let i0=1e9,i1=-1e9,j0=1e9,j1=-1e9,amax=0; const res = pts.map(([x,y,z,i,j])=>{ const r = z-(a*x+b*y+c); i0=Math.min(i0,i); i1=Math.max(i1,i); j0=Math.min(j0,j); j1=Math.max(j1,j); amax=Math.max(amax,Math.abs(r)); return [i,j,r]; });
  const cw = Math.min((W-150)/(i1-i0+1), (H-20)/(j1-j0+1)), ox = 10, oy = (H-(j1-j0+1)*cw)/2;
  for(const [i,j,r] of res){ const k = Math.min(1, Math.abs(r)/(amax||1)); ctx.fillStyle = r > 0 ? `rgba(201,154,75,${.15+.85*k})` : `rgba(110,160,200,${.15+.85*k})`; ctx.fillRect(ox+(i-i0)*cw, oy+(j-j0)*cw, Math.ceil(cw), Math.ceil(cw)); }
  ctx.font = "12px Inter, system-ui, sans-serif"; ctx.fillStyle = "#c99a4b"; ctx.fillRect(W-130, 40, 12, 12); ctx.fillStyle = "#efe4cf"; ctx.fillText("Cut (high spots)", W-112, 51);
  ctx.fillStyle = "rgb(110,160,200)"; ctx.fillRect(W-130, 66, 12, 12); ctx.fillStyle = "#efe4cf"; ctx.fillText("Fill (low spots)", W-112, 77);
  ctx.fillStyle = "#b3a28a"; ctx.fillText(`Up to about ${fmt(amax,1)} ft`, W-130, 104); ctx.fillText("Estimate", W-130, 122);
}

/* ===== Cited due diligence checklist: rules, not an AI opinion ===== */
/* one plat read for the check, the checklist and the card, so "SUNSET SUBDIVISION" never reads platted in one and acreage in another */
function readsPlatted(s){ const r = s.refs || {}; return !!(r.platted || r.lot || r.block || r.plat || /\b(LOT|BLK|BLOCK|ADDN|ADDITION|SUBD\w*|ESTATES|PHASE|PLAT)\b/i.test(s.legal||"")); }
function ddItems(s){
  const X = s._checks || {}, L = s.layers, out = [], add = (t, v, src) => out.push({t, v, src});
  const f = L.flood; if(f && f.status === "none") add("FEMA has no flood study for this tract. Ask the city or county what flood rules apply before you set a pad or floor.", "The local floodplain administrator", "FEMA NFHL panel coverage");
  if(f && f.status === "ok"){ if(f.shareSFHA > 0) add("Set floor and pad heights against the base flood elevation.", "Elevation certificate or topo survey; floodplain administrator", "FEMA NFHL");
    if(!s.sample && f.cover != null && f.cover < .995) add("Part of the tract has no FEMA flood study. Ask the city or county drainage office what they regulate to.", "The local floodplain administrator", "FEMA NFHL panel coverage"); }
  const w = L.wet; if(w && w.status === "ok" && w.share > 0) add("Mapped wetlands on the tract: get a delineation.", "An environmental consultant", "USFWS National Wetlands Inventory");
  const wa = L.water; if(wa && wa.status === "ok" && wa.crossing) add("A stream crosses the tract. Crossings or fill may need a Corps permit.", "An environmental consultant; the Corps district", "USGS National Hydrography Dataset");
  const ww = X.water, u = utilCtx(s); if(ww && ww.status === "ok"){
    if(ww.water && ww.water.length) add(`Ask ${ww.water[0].replace(/ \(CCN.*$/,"")} for a will-serve letter and where the nearest line is.`, "The water provider", "PUC water CCN map");
    else if(ww.water && u.city) add(`Ask the City of ${u.city} where the nearest water and sewer lines are and what it takes to connect.`, "The city utilities or public works department", "TxGIO city boundaries; PUC CCN map");
    else if(ww.water && u.serve) add(`Ask ${u.serve} for a will-serve letter and where the nearest water and sewer lines are.`, "The district's operator or engineer", "TCEQ water districts");
    else if(ww.water) add("No water provider appears in the data checked. Verify options with the local utility or district.", "The groundwater conservation district", "PUC water CCN map");
    if(ww.sewer && !ww.sewer.length && !u.city && !u.serve) add("No sewer provider appears in the data checked. Confirm service or disposal options before lot layout.", "A licensed site evaluator; county septic office", "PUC sewer CCN map; NRCS soil survey");
    if(u.taxDist) add(s.mapSelected?`The reference point falls in mapped ${u.taxDist}. Verify service area, tax rate and bond status for each parcel.`:`The tract sits in ${u.taxDist}. Ask for its tax rate and bond status.`, "The district or the county tax office", "TCEQ water districts"); }
  const j = L.juris, nr = X.near; if(j && j.status === "ok"){ if(s.mapSelected) add("Verify city limits, ETJ, platting and any zoning or other development rules for every selected parcel.", "City planning department and county development office", "TxGIO city boundaries (reference point only)"); else if(j.name && noZoning(titleCase(j.name))) add(`${titleCase(j.name)} has no zoning. Check applicable development rules and recorded restrictions with city planning and title.`, "A title commitment (deed restrictions); the city planning department", "TxGIO city boundaries");
    else if(j.name || (s.sample && j.text && !/outside/i.test(j.text))) add(`Confirm the zoning district and allowed uses with the ${j.name ? "City of " + titleCase(j.name) : "city"}.`, "City planning department (zoning verification letter)", "TxGIO city boundaries");
    else if(nr && nr.status === "ok" && nr.nearest && nr.mi <= 5) add(nr.others && nr.others.length ? `Ask ${[nr.nearest, ...nr.others.map(c=>c.name)].join(" and ")} whether the tract is in either city's ETJ and which platting rules apply.` : `Ask ${nr.nearest} whether the tract is in its ETJ and which platting rules apply.`, "City planning department; county engineer", "TxGIO city boundaries; Local Government Code ch. 42");
    else if(nr && nr.status !== "ok") add("Ask the county and the nearest city whether the tract is in a city ETJ before dividing the land.", "County engineer; city planning department", "TxGIO city boundaries; Local Government Code ch. 42 and 232");
    else add("Ask the county which subdivision and development rules apply before dividing the land.", "County engineer or development office", "Local Government Code ch. 232"); }
  const legal = s.legal || ""; if(legal && !readsPlatted(s)) add("The legal description reads as acreage. Dividing or building may need a plat.", "A surveyor (plat) and the city or county", "County appraisal legal description");
  const rd = L.road; if(rd && rd.status === "ok" && !rd.touches) add("No mapped road centerline within about 100 ft. Verify legal access separately.", "A title company; a boundary survey shows easements of record", "TxDOT roadway inventory");
  const rc = X.rrc; if(rc && rc.status === "ok"){ if(rc.wells) add("Railroad Commission well locations are on or near the tract. Check plugging records and setbacks.", "Railroad Commission records; an environmental consultant", "RRC public GIS"); if(rc.pipes > 0) add("Pipelines are mapped nearby. Locate them and their easements before design.", "811 before digging; the operator; a survey of easements of record", "RRC pipeline map"); }
  const pw = L.power; if(pw && pw.status === "ok" && pw.nearest && pw.nearest.d <= 60) add(`${lineDistText(pw.nearest.d)}. Check the location and any easement of record.`, "The utility; a survey of easements of record", "HIFLD transmission lines");
  const sp = X.septic; if(sp && sp.status === "ok" && /very limited/i.test(sp.rating||"") && !u.city && !u.serve && !(ww && ww.sewer && ww.sewer.length)) add("Soils rate very limited for septic absorption fields. A conventional field may not fit; ask early.", "A licensed site evaluator", "NRCS soil survey");
  add("Order a title commitment to see recorded easements, restrictions and liens.", "A title company", "County clerk real property records");
  return out;
}
function renderDD(s){
  const box = document.getElementById("ddList"); if(!box) return; const items = ddItems(s);
  // a re-render (a layer arriving, owner names opening) keeps the boxes the visitor already ticked
  const ticked = new Set([...box.querySelectorAll("input:checked")].map(i => i.closest("label").textContent.trim()));
  // the first five show; the rest open with one tap (a re-render keeps it open)
  const wrap = box.closest(".dd-wrap"), all = wrap && wrap.dataset.all === "1", FOLD = 5;
  if(wrap) wrap.classList.toggle("folded", !all && items.length > FOLD + 1);
  box.innerHTML = `<ol class="dd">${items.map((x,i)=>`<li${i >= FOLD ? ' class="dd-x"' : ""}><label><input type="checkbox"${ticked.has(String(x.t).trim()) ? " checked" : ""}> <span>${esc(x.t)}</span></label><p><b>Who:</b> ${esc(x.v)}. <b>Source:</b> ${esc(x.src)}.</p></li>`).join("")}</ol>`
    + (!all && items.length > FOLD + 1 ? `<button type="button" class="dd-all" data-ddall>Show all ${items.length} questions</button>` : "")
    + `<p class="dd-foot">Built ${today()} from the records above (rules v${CHECK_VER}).</p>`;
}

function renderChecks(s){
  const box = document.getElementById("checkGrid"); if(!box || !s) return;
  if(!s._checks) runChecks(s);
  const open = new Set([...box.querySelectorAll(".chk.open")].map(c => c.dataset.k));
  box.innerHTML = checksFor(s); open.forEach(k => { const c = box.querySelector(`.chk[data-k="${k}"]`); if(c){ c.classList.add("open"); const b = c.querySelector(".chk-more"); if(b){ b.setAttribute("aria-expanded","true"); b.textContent = "Fewer details"; } } });
  drawDirtPic(s); renderDD(s); if(typeof paintPlates === "function") paintPlates();
}
document.addEventListener("click", e=>{
  const m = e.target.closest(".chk-more"); if(m){ const c = m.closest(".chk"), o = c.classList.toggle("open"); m.setAttribute("aria-expanded", String(o)); m.textContent = o ? "Less" : "Details"; if(o && typeof track === "function") track("check_open", {item:c.dataset.k}); return; }
  const da = e.target.closest("[data-ddall]"); if(da){ const w = da.closest(".dd-wrap"); if(w){ w.dataset.all = "1"; w.classList.remove("folded"); } da.remove(); return; }
  const r = e.target.closest("[data-rechk]"); if(r && typeof current !== "undefined" && current){ if(current.mapSelected && typeof retryMissing === "function"){ retryMissing(); return; } current._checks = null; runChecks(current); return; }
  const g = e.target.closest("[data-grade]"); if(g) track("dirt_to_grade", {});
  const q = e.target.closest('a.chk-cta[href="#quote"]'); if(q){ e.preventDefault(); e.stopPropagation(); openQuote(q.dataset.from || "checks", q.dataset.need); }
}, true);
document.addEventListener("toggle", e=>{ if(e.target && e.target.id === "more" && e.target.open) track("more_open", {}); }, true);

/* ===== Broker card: one page, "Site screened", every line with its record ===== */
function cardLines(s){
  const X = s._checks || {}, L = s.layers, out = [], add = (k, v, src) => out.push({k, v, src});
  // a line that wasn't read stays on the card as "not read", so a missing line never passes for a clean one
  const NR = "Not read this time; check before relying on this card";
  const f = L.flood; if(f && f.status === "ok") add("Flood", floodFinding(f), "FEMA NFHL" + (X.flood2 && X.flood2.eff ? `, panel effective ${X.flood2.eff}` : ""));
  else if(f && f.status === "none") add("Flood", "No FEMA flood study here (unstudied, not cleared)", "FEMA NFHL"); else if(!s.sample) add("Flood", NR, "FEMA NFHL");
  const w = X.water; if(w && w.status === "ok"){ const uc = utilCtx(s), u = v => !v ? "Not read this time" : v.length ? v.join("; ") : uc.city ? `City of ${uc.city} (inside city limits; no CCN map needed)` : uc.serve ? `${uc.serve} (mapped on the tract)` : "No certificated provider mapped"; add("Water", u(w.water), "PUC CCN map"); add("Sewer", u(w.sewer), "PUC CCN map"); }
  else if(!s.sample) add("Water and sewer", NR, "PUC CCN map");
  const j = L.juris, nr = X.near, etj = nr && nr.status === "ok" && nr.nearest && nr.mi != null && nr.mi <= 5;
  if(j && j.status === "ok") add("Jurisdiction", j.name ? `City of ${titleCase(j.name)}` : (j.text || "Outside mapped city limits") + (etj ? `; ${fmt(nr.mi,1)} mi from ${nr.nearest}, so it may be in a city ETJ` : ""), "TxGIO city boundaries");
  else if(!s.sample) add("Jurisdiction", NR, "TxGIO city boundaries");
  const r = L.road;
  if(s.sample) add("Nearby roads", "Illustrative sample; no road proximity calculated", "No source queried");
  else if(r && r.status === "ok") add("Nearby roads", roadText(r), r.src || "Road source not identified");
  else add("Nearby roads", (r && r.status === "fail" ? "Road data unavailable" : "Road data not read") + ". Legal access not checked.", "No road result");
  const t = L.terrain; if(t && t.status === "ok") add("Terrain", `About ${fmt(t.relief,0)} ft of relief, average slope about ${fmt(t.meanSlope,1)}%`, "USGS 3DEP lidar");
  const wet = L.wet; if(wet && wet.status === "ok") add("Wetlands", wet.share > 0 ? `Mapped wetlands on about ${fmt(wet.share*100,0)}% of the tract` : "None mapped on the tract", "USFWS NWI");
  return out;
}
/* when the drawn outline and the roll acreage disagree by more than 10%, the card shows both, as the screen does */
function cardAcres(s){ const a = typeof acreage === "function" ? acreage(s) : {rows:[]}, roll = a.rows && a.rows[1] && a.rows[1][1];
  const drawn = esc(acTxt(s.acres)) + " acres (appraisal mapping)";
  return roll && Math.abs(s.acres - roll) / Math.max(s.acres, roll) > 0.1 ? `${drawn}; the appraisal roll lists ${esc(acTxt(roll))} acres. A boundary survey sets it` : drawn; }
function openCard(){
  const s = current; if(!s) return; const dlg = document.getElementById("cardDlg"), box = document.getElementById("ssCard");
  const lines = cardLines(s), when = today(), reopen = typeof paperShareLink === "function" ? paperShareLink(s,"overview") : shareURL(s);
  box.innerHTML = `<p class="sscard-k">Site screened · ${esc(when)}</p><h2>${esc(s.sample ? s.title + " (sample)" : headTitle(s))}</h2>`
    + `<p class="sscard-sub">${s.pin ? "" : cardAcres(s)}${s.county ? ` · ${esc(titleCase(s.county))} County` : ""}</p>`
    + `<dl>${lines.map(x=>`<dt>${esc(x.k)}</dt><dd>${esc(x.v)}<small>${esc(s.sample ? "Illustrative sample" : x.src)}</small></dd>`).join("")}</dl>`
    + `<p class="sscard-foot">${s.sample ? "Illustrative example. No live records." : `Public records, read ${esc(when)}, with the free ASC Site Screen. Not a survey, a flood determination or a title report, and public records can be wrong.`} Re-run it: <a href="${esc(reopen)}">${esc(reopen)}</a></p>`;
  if(dlg.showModal) dlg.showModal(); else dlg.setAttribute("open", ""); track("card_open", {});
}
function initChecksUI(){
  const on = (id, ev, fn) => { const el = document.getElementById(id); if(el) el.addEventListener(ev, fn); };
  on("btnCard", "click", openCard);
  on("cardClose", "click", ()=>document.getElementById("cardDlg").close());
  // the card prints from its own small window, so the page's print rules (packet PDF, Webflow theme) never touch it
  on("cardPrint", "click", ()=>{ track("card_print", {}); const card = document.getElementById("ssCard"), w = window.open("", "_blank", "width=820,height=900"); if(!w){ toast("Allow pop-ups to print the card."); return; }
    const css = `body{margin:0;padding:32px;font:15px/1.5 Inter,system-ui,sans-serif;color:#1b1510;background:#fff}.sscard{max-width:700px;margin:0 auto;border-top:6px solid #a01c22;padding:28px 0 0}
      .sscard-k{font:600 11px ui-monospace,monospace;letter-spacing:.14em;text-transform:uppercase;color:#a01c22;margin:0 0 8px}h2{font:500 30px/1.15 "Source Serif 4",Georgia,serif;margin:0 0 4px}
      .sscard-sub{color:#5b4f42;margin:0 0 16px}dl{display:grid;grid-template-columns:120px 1fr;gap:10px 16px;margin:0 0 18px}dt{font:600 12px ui-monospace,monospace;letter-spacing:.06em;text-transform:uppercase;color:#7a6a58;padding-top:2px}
      dd{margin:0}dd small{display:block;font:11.5px ui-monospace,monospace;color:#8a7a65}.sscard-foot{font-size:12px;color:#5b4f42;border-top:1px solid #e2d9c9;padding-top:12px;word-break:break-all}`;
    w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Site screened</title><style>${css}</style></head><body><div class="sscard">${card.innerHTML}</div></body></html>`);
    w.document.close(); w.focus(); setTimeout(()=>{ w.print(); }, 300); });
  on("cardCopy", "click", async ()=>{ if(!current) return; const reopen = typeof paperShareLink === "function" ? paperShareLink(current,"overview") : shareURL(current); try { await navigator.clipboard.writeText(reopen); toast("Link copied."); } catch(_){ prompt("Copy this link", reopen); } });
  on("btnWatch", "click", ()=>{ const b = document.getElementById("watchBox"); b.hidden = !b.hidden; if(!b.hidden){ track("watch_open", {}); b.querySelector("input").focus(); } });
  on("watchForm", "submit", async e=>{ e.preventDefault(); const f = e.target, d = Object.fromEntries(new FormData(f).entries()), err = document.getElementById("watchErr"); err.hidden = true;
    if(!validEmail(d.email)){ err.textContent = "Please add a valid email."; err.hidden = false; return; }
    const row = buildRequest({...d, name:d.name || "Site watcher"}, "watch"); if(row.error){ err.textContent = row.error; err.hidden = false; return; }
    try { const dry = await sendRequest(row); track("watch_sent", {}); f.hidden = true; const done = document.getElementById("watchDone"); done.hidden = false; done.focus(); toast(dry ? "Test mode: nothing was sent." : "You're watching this site."); }
    catch(_){ err.textContent = "That didn't go through. Please try again."; err.hidden = false; } });
  // the sheet lives under More: open it whenever something needs it
  const more = document.getElementById("more"), openMore = () => { if(more && !more.open) more.open = true; };
  ["btnSketch","btnSavePdf"].forEach(id=>on(id, "click", openMore));
  if(/[?&]sketch=/.test(location.search)) openMore();
  addEventListener("beforeprint", openMore);
  document.addEventListener("click", e=>{ if(e.target.closest("#matchBox [data-m], .adjp")) openMore(); }, true);
}
if(typeof window !== "undefined" && window.LotOpen) LotOpen.ready(initChecksUI); else if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", initChecksUI); else initChecksUI();

/* The sheet is the star: on desktop it stays in view beside the site checks, so hovering or focusing a check lights its
   layers where you can see them. "Show on the sheet" pulses them; on phones it opens the sheet full screen with the layer lit.
   The stage goes full screen (or, where a browser has no element full screen, as an overlay), and its PDF button asks for
   name and email right there. */
(function sheetLinks(){
  const LYR = {flood:["flood"], wet:["wet","water"], access:["road","adj"], dirt:["contours"]}; // only checks whose answer is drawn on the sheet; water/septic and who-governs have no matching layer
  const $i = id => document.getElementById(id), svg = () => $i("sheet");
  const focus = k => { const el = svg(); if(!el) return; const ls = LYR[k];
    el.querySelectorAll("[data-l]").forEach(g => g.classList.toggle("hot", !!ls && ls.includes(g.dataset.l)));
    el.classList.toggle("focus", !!ls && !!el.querySelector("[data-l].hot")); };
  const clear = () => { const el = svg(); if(!el) return; el.classList.remove("focus"); el.querySelectorAll("[data-l].hot").forEach(g => g.classList.remove("hot")); };
  const lit = c => { const g = $i("checkGrid"); if(g) g.querySelectorAll(".chk.lit").forEach(x => { if(x !== c) x.classList.remove("lit"); }); if(c && LYR[c.dataset.k]) c.classList.add("lit"); };
  const stage = () => $i("sheetStage"), small = () => matchMedia("(max-width: 1100px)").matches;
  const nativeFs = st => st && (st.requestFullscreen || st.webkitRequestFullscreen);
  const isOpen = () => { const st = stage(); return !!st && (document.fullscreenElement === st || document.webkitFullscreenElement === st || st.classList.contains("is-overlay")); };
  const label = () => { const b = $i("btnStageFull"); if(b) b.textContent = isOpen() ? "Exit full screen" : "Full screen"; };
  function openStage(){ const st = stage(); if(!st || isOpen()) return Promise.resolve();
    const rp = $i("recPanel"); if(rp && !small()) rp.open = true;
    const fs = nativeFs(st); if(fs){ try { const r = fs.call(st); if(r && r.then) return r.then(label, () => overlay(true)); label(); return Promise.resolve(); } catch(_){} }
    overlay(true); return Promise.resolve(); }
  function overlay(on){ const st = stage(); if(!st) return; st.classList.toggle("is-overlay", on); document.body.classList.toggle("stage-open", on); label();
    if(on){ st.scrollTop = 0; const b = $i("btnStageFull"); if(b) b.focus({preventScroll:true}); } }
  function closeStage(){ const st = stage(); if(!st) return Promise.resolve();
    if(st.classList.contains("is-overlay")){ overlay(false); return Promise.resolve(); }
    const ex = document.exitFullscreen || document.webkitExitFullscreen; if((document.fullscreenElement || document.webkitFullscreenElement) && ex){ const r = ex.call(document); return r && r.then ? r.then(label, label) : Promise.resolve(label()); }
    return Promise.resolve(); }
  const inView = el => { const r = el.getBoundingClientRect(); return r.top >= 40 && r.bottom <= innerHeight + 40; };
  const pulse = k => setTimeout(() => { focus(k); const el = svg(); if(el){ el.classList.add("pulse"); setTimeout(() => { el.classList.remove("pulse"); clear(); }, 2600); } }, 120);
  // reading a record, then looking at the sheet: one tap goes back to the same record
  function backTo(k, name){ const bar = document.querySelector("#sheetStage .viewbar .vb-gap"); if(!bar || !name) return; let b = $i("sheetReturn");
    if(!b){ b = document.createElement("button"); b.type = "button"; b.id = "sheetReturn"; b.className = "linkbtn small"; bar.before(b);
      b.addEventListener("click", () => { const c = $i("checkGrid").querySelector(`.chk[data-k="${b.dataset.k}"]`); b.hidden = true; if(!c) return; c.scrollIntoView({behavior:matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block:"center"}); const s = c.querySelector("[data-show]"); if(s) s.focus({preventScroll:true}); }); }
    b.dataset.k = k; b.textContent = "Back to " + name; b.hidden = false; }
  const wire = () => { const g = $i("checkGrid"); if(!g || g._wired) return; g._wired = true;
    g.addEventListener("mouseover", e => { const c = e.target.closest(".chk[data-k]"); if(c){ focus(c.dataset.k); lit(c); } });
    g.addEventListener("mouseleave", () => { clear(); lit(null); });
    g.addEventListener("focusin", e => { const c = e.target.closest(".chk[data-k]"); if(c){ focus(c.dataset.k); lit(c); } });
    g.addEventListener("focusout", () => { clear(); lit(null); });
    g.addEventListener("click", e => { const b = e.target.closest("[data-show]"); if(!b) return; e.preventDefault(); const k = b.dataset.show;
      if(typeof setView === "function") setView("sheet"); const from = b.closest(".chk"), title = from.querySelector("h3");
      const wrap = $i("sheetWrap");
      if(matchMedia("(max-width: 720px)").matches) openStage().then(() => setTimeout(() => pulse(k), 250));
      else if(wrap && inView(wrap)) pulse(k);
      else { backTo(k, title ? title.textContent : ""); const t = wrap || stage(); if(t) t.scrollIntoView({behavior:"smooth", block:"center"}); setTimeout(() => pulse(k), 650); }
      if(typeof track === "function") track("sheet_show", {item:k}); }); };
  const full = () => { const b = $i("btnStageFull"), st = stage(); if(!b || !st || b._wired) return; b._wired = true;
    b.addEventListener("click", () => { if(isOpen()) closeStage(); else { openStage(); if(typeof track === "function") track("sheet_full", {}); } });
    document.addEventListener("fullscreenchange", label); document.addEventListener("webkitfullscreenchange", label);
    document.addEventListener("keydown", e => { if(e.key === "Escape" && isOpen()) closeStage(); }); };
  /* every "#packet" link goes to the packet without touching the address bar (a hash change used to re-run the site).
     The stage's own button and the head's packet button open the two-field ask in the stage instead. */
  function goPacket(){ closeStage().then(() => { const t = $i("packet"); if(!t) return; t.scrollIntoView({behavior:"smooth", block:"start"});
    const f = $i("reqForm"); if(f && !f.hidden){ const n = [...f.querySelectorAll("input[required]")].find(i => !i.value) || f.elements.name; if(n) setTimeout(() => n.focus({preventScroll:true}), 450); } }); }
  function openAsk(from){ const ask = $i("stageAsk"), done = $i("stageDone"), pdfb = $i("btnStagePdf");
    if(!ask || (done && !done.hidden)){ if(done && !done.hidden){ done.scrollIntoView({behavior:"smooth", block:"center"}); done.focus({preventScroll:true}); } else goPacket(); return; }
    const rf = $i("reqForm"); if(rf){ for(const k of ["name","email"]) if(rf.elements[k] && rf.elements[k].value && !ask.elements[k].value) ask.elements[k].value = rf.elements[k].value; }
    ask.hidden = false; if(pdfb) pdfb.setAttribute("aria-expanded","true");
    const go = !isOpen() && (from !== "stage" || !inView(ask)); if(go) ask.scrollIntoView({behavior:"smooth", block:"center"});
    const n = !ask.elements.name.value ? ask.elements.name : !ask.elements.email.value ? ask.elements.email : ask.querySelector('button[type="submit"]'); setTimeout(() => n.focus({preventScroll:true}), go ? 450 : 0);
    if(typeof track === "function") track("packet_ask_open", {from}); }
  document.addEventListener("click", e => { const a = e.target.closest('a[href="#packet"]'); if(!a || e.defaultPrevented) return; e.preventDefault();
    if(a.getAttribute("aria-disabled")==="true"){const msg=$i("lotReadiness");if(msg)msg.scrollIntoView({block:"nearest"});return;}
    const res = $i("results"), ready = typeof current !== "undefined" && current && res && !res.hidden;
    if(ready && (a.dataset.ask === "stage" || a.dataset.ask === "head")) openAsk(a.dataset.ask); else goPacket(); });
  const askWire = () => { const ask = $i("stageAsk"); if(!ask || ask._wired) return; ask._wired = true;
    ask.addEventListener("input", e => { if(e.target.getAttribute("aria-invalid") === "true") e.target.removeAttribute("aria-invalid"); });
    ask.addEventListener("submit", e => { e.preventDefault(); if(ask.dataset.pending==="1")return; const err = $i("stageAskErr"), name = ask.elements.name.value.trim(), email = ask.elements.email.value.trim();
      const okMail = typeof validEmail === "function" ? validEmail(email) : /.+@.+\..+/.test(email), N = ask.elements.name, E = ask.elements.email;
      N.setAttribute("aria-invalid", String(!name)); E.setAttribute("aria-invalid", String(!okMail));
      if(!name || !okMail){ err.textContent = !name && !okMail ? "Add your name and an email address." : !name ? "Add your name." : email ? "That email doesn't look right. Check it, like name@company.com." : "Add an email address so we can send the PDF.";
        err.hidden = false; (!name ? N : E).focus(); return; }
      err.hidden = true; const rf = $i("reqForm"); if(!rf) return; rf.elements.name.value = name; rf.elements.email.value = email;
      if(rf.elements.hp_extra) rf.elements.hp_extra.value = ask.elements.hp_extra ? ask.elements.hp_extra.value : ""; // carry the spam trap through
      ask.dataset.pending="1"; const submit=ask.querySelector("button[type=submit]");submit.disabled=true;const release=()=>{delete ask.dataset.pending;submit.disabled=false};
      window.STAGE_ASK = true; const before = $i("reqDone");
      const watch = new MutationObserver(() => { if(before && !before.hidden){ watch.disconnect(); errWatch.disconnect(); release(); window.STAGE_ASK = false; ask.hidden = true; const d = $i("stageDone"); d.hidden = false; d.focus({preventScroll:true}); const pb = $i("btnStagePdf"); if(pb){ pb.textContent = "Download the full-size sheet (PDF)"; pb.setAttribute("aria-expanded","false"); } } });
      if(before) watch.observe(before, {attributes:true, attributeFilter:["hidden"]});
      const err2 = $i("reqErr"), errWatch = new MutationObserver(() => { if(err2 && !err2.hidden){ errWatch.disconnect(); watch.disconnect(); release(); window.STAGE_ASK = false; err.innerHTML = err2.innerHTML; err.hidden = false; } });
      if(err2) errWatch.observe(err2, {attributes:true, attributeFilter:["hidden"]});
      // both observers stay until the packet form settles (done or error, however long that takes); each disconnects the other
      if(rf.requestSubmit) rf.requestSubmit(); else rf.dispatchEvent(new Event("submit", {cancelable:true, bubbles:true})); });
    // a quote link inside the stage leaves full screen (or the overlay) first, so the quote form can show
    document.addEventListener("click", e => { const a = e.target.closest('a[href="#quote"]'); if(!a || !isOpen() || !a.closest("#sheetStage")) return;
      e.preventDefault(); e.stopImmediatePropagation(); closeStage().then(() => { if(typeof openQuote === "function") openQuote(a.dataset.from || "stage"); }); }, true);
    const sv = $i("stageSave"); if(sv) sv.addEventListener("click", () => { closeStage().then(() => { const b = $i("btnSavePdf"); if(b) b.click(); }); }); };
  /* a new site starts with the stage's own ask closed and no "ready" state from the last one */
  globalThis.resetStageAsk = () => { const ask = $i("stageAsk"), d = $i("stageDone"), pb = $i("btnStagePdf"), err = $i("stageAskErr");
    if(ask){ ask.hidden = true; delete ask.dataset.pending;const submit=ask.querySelector("button[type=submit]");if(submit)submit.disabled=false;ask.querySelectorAll("[aria-invalid]").forEach(i => i.removeAttribute("aria-invalid")); } if(d) d.hidden = true; if(err) err.hidden = true; window.STAGE_ASK = false;
    if(pb){ pb.textContent = window.LotMap ? "Get the full packet (PDF)" : "Get the full-size sheet (PDF)"; pb.setAttribute("aria-expanded","false"); } };
  const go = () => { wire(); full(); askWire(); };
  if(typeof window !== "undefined" && window.LotOpen) LotOpen.ready(go); else if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", go); else go();
})();

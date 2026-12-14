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
const NO_ZONING = {HOUSTON:"Houston has no zoning. Deed restrictions (which the city can help enforce) and its development rules in Chapter 42 of the City Code set lot size, setbacks and use limits"};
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
async function runChecks(s){
  if(!s || s._checks) return; const X = s._checks = {status:"wait"}; s.extra = s.extra || {};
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
      let best = null; for(const x of f){ const d = minDistMi(s, x.geometry && x.geometry.rings || []); if(d != null && (!best || d < best.mi)) best = {nearest:titleCase(x.attributes.CITY_NAME || x.attributes.city_name), mi:d}; }
      return best || {nearest:null}; }
  };
  await Promise.all(Object.entries(tasks).map(async ([k, fn])=>{ X[k] = {status:"wait"};
    try { X[k] = {status:"ok", ...(await withTimeout(fn(), k === "septic" ? 45000 : 16000))}; } catch(e){ X[k] = {status:"fail", err:String(e.message||e)}; }
    if(s === current) renderChecks(s); }));
  X.status = "ok";
  const nr = X.near; s.extra.gov = {etj: nr && nr.status==="ok" && !nr.inside && nr.nearest && nr.mi <= 5 ? {status:"ok", name:nr.nearest, mi:nr.mi} : {status:"ok", name:null}};
  if(s === current){ renderChecks(s); track("findings_view", {checks:Object.values(X).filter(v=>v&&v.status==="ok").length}); }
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
  if(!s.sample && (!gsd || gsd >= 5)) return {ok:false, why:"There's no public lidar here, only the coarse national elevation model. Public data can't size this one. A topographic survey can."};
  if(s.acres > 200) return {ok:false, why:"At " + acTxt(s.acres) + " acres the whole-tract number isn't useful. Draw the pad you have in mind instead."};
  if(t.relief > 120 || (t.p90 || 0) > 25) return {ok:false, why:"The ground is steep or broken enough that a single-plane estimate would mislead. Public data can't size this one. A survey can."};
  const cut = t.balanceCY, swell = 1.25, loadCY = 14, loads = Math.ceil(cut*swell/loadCY), perAc = cut / Math.max(s.acres, .01);
  const band = v => { const lo = v*0.6, hi = v*1.5, r = x => x >= 10000 ? Math.round(x/1000)*1000 : x >= 1000 ? Math.round(x/100)*100 : Math.round(x/10)*10; return [r(lo), r(hi)]; };
  return {ok:true, cut, fill:cut, net:0, loads, perAc, slope:t.planeSlope, fall:t.fallDir, cell:t.cellFt, band:band(cut), loadBand:band(loads)};
}

/* ===== Rendering ===== */
const CHK_SHOW = {flood:1, access:1, dirt:1};
const CHK_CARD = (k, h, body, src, opt={}) => `<article class="chk${opt.wait?" wait":""}${opt.flag?" flag":""}" data-k="${k}"><header><h3>${h}</h3>${opt.tag?`<span class="chk-tag">${opt.tag}</span>`:""}</header>${body}${opt.wait ? "" : `<button type="button" class="chk-more" aria-expanded="false">Details and sources</button>`}<p class="chk-src">${src}</p>${CHK_SHOW[k] && !opt.wait ? `<button type="button" class="chk-show" data-show="${k}">Show on the sheet</button>` : ""}${opt.cta||""}</article>`;
const waitBody = `<p class="chk-wait">Reading public records…</p>`;
const failBody = what => `<p class="chk-fail">The ${what} service didn't answer this time. <button type="button" class="linkbtn" data-rechk="1">Try again</button></p>`;
function checksFor(s){
  const X = s._checks || {}, L = s.layers, cards = [];
  // 1. Flood beyond the FEMA line
  { const f = L.flood, f2 = X.flood2, ok = f && f.status === "ok"; let b = "";
    if(!f || f.status === "wait") b = waitBody;
    else if(f.status === "none") b = `<p class="chk-big">No digital FEMA flood data here</p><ul class="chk-list"><li>FEMA's national flood layer answered and has no digital study for this spot. Unmapped is not the same as outside the floodplain. FEMA may still hold a paper or preliminary map: check <a href="${CHK.link.msc}" target="_blank" rel="noopener">the official map at FEMA's Map Service Center</a>.</li>`
        + (f2 && f2.status === "ok" && f2.panel ? `<li>FIRM panel ${esc(f2.panel)}${f2.eff ? `, effective ${esc(f2.eff)}` : ""}</li>` : "")
        + `<li>The city or county floodplain administrator may hold its own drainage study for this area.</li></ul>`
        + `<p class="chk-next">Look further: <a href="${CHK.link.estBfe}" target="_blank" rel="noopener">estimated flood heights where FEMA has none</a>, <a href="${CHK.link.fmcv}" target="_blank" rel="noopener">pending FEMA map changes</a>.</p>`;
    else if(!ok) b = failBody("FEMA flood map");
    else { const share = f.shareSFHA || 0, zones = (f.zonesOnTract||[]).join(", ");
      b = `<p class="chk-big">${share ? "About " + fmt(share*100,0) + "% in the mapped 1% floodplain" : "No mapped 1% floodplain on the tract"}</p><ul class="chk-list">`
        + (zones ? `<li>FEMA zones on the tract: ${esc(zones)}</li>` : "")
        + (f.bfe && !s.sample ? `<li><b>FEMA lists a base flood elevation of ${fmt(f.bfe.ft, f.bfe.ft % 1 ? 1 : 0)} ft${f.bfe.datum ? ` (${esc(f.bfe.datum.replace(/NAVD\s*88/i,"NAVD 88"))})` : ""}</b> at the center of the tract.</li>` : "")
        + (f2 && f2.status === "ok" ? `<li>${f2.panel ? `FIRM panel ${esc(f2.panel)}${f2.eff ? `, effective ${esc(f2.eff)}` : ""}` : "No FIRM panel found at the center point"}</li><li>${f2.lomr == null ? "Map revisions (LOMR) not read this time" : f2.lomr ? `${f2.lomr} map revision${f2.lomr>1?"s":""} (LOMR) inside this frame${f2.lomrs && f2.lomrs[0] && f2.lomrs[0].c ? `: case ${esc(f2.lomrs[0].c)}` : ""}` : "No map revisions (LOMR) inside this frame"}</li>` : f2 && f2.status === "wait" ? `<li class="muted">Reading the FIRM panel and map revisions…</li>` : "")
        + (!s.sample && f.cover != null && f.cover >= 0.02 && f.cover < 0.95 ? `<li>FEMA has no flood study for about ${fmt((1-f.cover)*100,0)}% of the tract. That part is unstudied, not cleared.</li>` : "")
        + `<li>The FEMA line is the 1% event as of the panel date. Many Texas cities and counties regulate to newer rainfall (NOAA Atlas 14) and their own drainage studies.</li></ul>`
        + `<p class="chk-next">Look further: <a href="${CHK.link.estBfe}" target="_blank" rel="noopener">estimated flood heights where FEMA has none</a>, <a href="${CHK.link.fmcv}" target="_blank" rel="noopener">pending FEMA map changes</a>, <a href="${CHK.link.msc}" target="_blank" rel="noopener">the official panel</a>.</p>`; }
    cards.push(CHK_CARD("flood", "Flood: the FEMA record", b, `FEMA National Flood Hazard Layer, read ${today()}${f2 && f2.eff ? `; panel effective ${esc(f2.eff)}` : ""}. An elevation certificate sets ground and floor elevations.`,
      {flag: ok && f.shareSFHA > 0, tag:"Public record", cta:`<a class="chk-cta" href="#quote" data-from="flood" data-need="elevation">Elevation certificate quote</a>`})); }
  // 2. Water, sewer and septic
  { const w = X.water, sp = X.septic; let b = "";
    if(!w || w.status === "wait") b = waitBody;
    else if(w.status === "fail") b = failBody("utility service-area");
    else { const u = utilCtx(s), inCity = u.city, sd = u.serve;
      // the headline names the provider only; CCN numbers stay in the details below
      const short = n => String(n).replace(/\s*\((?:CCN|cert\.?)[^)]*\)/ig,"").replace(/\bCity Of\b/g,"City of").replace(/\bTown Of\b/g,"Town of").trim();
      const wN = w.water && w.water.length ? short(w.water[0]) : w.water ? (inCity ? `City of ${inCity}` : sd || "") : null,
            sN = w.sewer && w.sewer.length ? short(w.sewer[0]) : w.sewer ? (inCity ? `City of ${inCity}` : sd || "") : null;
      // null = that service wasn't read (not the same as nothing mapped); "" = read, nothing mapped
      const part = (lab, n) => n == null ? `${lab} not read this time` : n ? `${lab}: ${n}` : `No ${lab.toLowerCase()} provider mapped`;
      const head = wN == null && sN == null ? "Water and sewer providers not read this time"
        : wN && sN && wN.toUpperCase() === sN.toUpperCase() ? `Water and sewer: ${wN}`
        : wN === "" && sN === "" ? "No water or sewer provider mapped"
        : `${part("Water", wN)} · ${part("Sewer", sN)}`;
      b = `<p class="chk-big">${esc(head)}</p><ul class="chk-list"><li><b>Water:</b> ${w.water && w.water.length ? esc(w.water.join("; ")) : w.water ? (inCity ? `the City of ${esc(inCity)} serves inside its limits and needs no state service-area map. Ask the city where the nearest line is.` : sd ? `${esc(sd)} is mapped on the tract and is likely the provider. Ask the district.` : "no certificated water area mapped here. Expect a private well unless a provider extends service.") : "not read this time"}</li>`
        + `<li><b>Sewer:</b> ${w.sewer && w.sewer.length ? esc(w.sewer.join("; ")) : w.sewer ? (inCity ? `the City of ${esc(inCity)} serves inside its limits. Ask the city about sewer to this tract.` : sd ? `${esc(sd)} likely provides sewer too. Ask the district.` : "no certificated sewer area mapped here. Expect an on-site septic system (OSSF) unless a provider extends.") : "not read this time"}</li>`
        + (w.districts && w.districts.length ? `<li><b>Special districts:</b> ${esc(w.districts.join("; "))}. Utility districts (MUD, WCID, FWSD) can levy their own tax; navigation, drainage and waste-disposal authorities mapped here don't serve the tract.</li>` : "")
        + `</ul>`; }
    const onSewer = !!(w && w.status === "ok" && ((w.sewer && w.sewer.length) || utilCtx(s).city || utilCtx(s).serve));
    if(sp && sp.status === "ok" && sp.rating && onSewer) b += `<p class="chk-sub muted"><b>Septic soils:</b> ${esc(sp.rating)} for absorption fields. That only matters if the tract can't connect to sewer.</p>`;
    else if(sp && sp.status === "ok" && sp.rating) b += `<p class="chk-sub"><b>Septic soils:</b> ${esc(sp.rating)} for absorption fields over about ${fmt(sp.share*100,0)}% of the tract${sp.why ? ` (${esc(sp.why)})` : ""}. The county or its authorized agent permits septic systems; a site evaluation sets the design.</p>`;
    else if(sp && sp.status === "wait") b += `<p class="chk-sub muted">Reading the soil survey's septic rating…</p>`;
    else if(sp && sp.status === "fail") b += `<p class="chk-sub muted">The soil survey's septic rating wasn't read this time. <button type="button" class="linkbtn" data-rechk="1">Try again</button></p>`;
    else if(sp && sp.status === "ok" && !sp.rating && !s.sample) b += `<p class="chk-sub muted">The soil survey has no septic rating for this ground.</p>`;
    b += `<p class="chk-next">${onSewer ? "" : `A private well under the exempt size still answers to the local <a href="${CHK.link.gcd}" target="_blank" rel="noopener">groundwater conservation district</a>. `}A certificated area means a provider holds the right to serve, not that a line or capacity is there: ask the provider for a will-serve letter.</p>`;
    cards.push(CHK_CARD("water", "Water, sewer and septic", b, `PUC water and sewer service areas (CCN), TCEQ water districts and the NRCS soil survey septic rating, read ${today()}.`, {tag:"Public record", cta:`<a class="chk-cta" href="#quote" data-from="water" data-need="boundary">Survey for a utility easement or plat</a>`})); }
  // 3. Who governs this land
  { const j = L.juris, nr = X.near, r = s.refs || {}; let b = "";
    if(!j || j.status === "wait") b = waitBody;
    else { const inside = j.status==="ok" && (j.name || (s.sample && j.text && !/outside/i.test(j.text)));
      const cityName = j.name ? titleCase(j.name) : null;
      if(j.status !== "ok") b = failBody("city limits");
      else if(inside) b = `<p class="chk-big">${cityName ? `City of ${esc(cityName)}` : esc(j.text)}</p><p>${noZoning(cityName) ? `Inside mapped city limits. ${esc(noZoning(cityName))}. The city's subdivision rules and permits apply.` : "Inside mapped city limits. The city's zoning map, subdivision rules and permits apply. The city confirms the zoning district."}</p>`;
      else { const etj = nr && nr.status === "ok" && nr.nearest && nr.mi != null;
        b = `<p class="chk-big">${etj && nr.mi <= 5 ? `Unincorporated, ${fmt(nr.mi,1)} mi from ${esc(nr.nearest)}` : "Unincorporated county land"}</p>`
          + `<ul class="chk-list"><li>Outside mapped city limits. Texas counties have no general zoning; the county regulates subdivision (platting), floodplain and septic.</li>`
          + (etj && nr.mi <= 5 ? `<li>Texas cities hold an extraterritorial jurisdiction (ETJ) of ½ mile to 5 miles past their limits, by population. At ${fmt(nr.mi,1)} mi, this tract may be in the ${esc(nr.nearest)} ETJ, where city platting rules can apply. The city's ETJ map confirms it.</li>`
            + (LPA_CITY.test(nr.nearest||"") ? `<li>${esc(nr.nearest)} also holds limited-purpose annexation areas under strategic partnership agreements with utility districts. A tract near it may be in one; ask the city.</li>` : "")
            + `<li>Owners can petition to leave an ETJ. The petition needs a metes and bounds description of the land, which is survey work. A 2025 change in state law narrowed release for smaller tracts; the city confirms eligibility.</li>` : nr && nr.status === "wait" ? `<li class="muted">Looking for the nearest city…</li>` : `<li>No city limits within about 5 miles, so no city ETJ is likely.</li>`)
          + `</ul>`; }
      const platted = r.lot || r.block || /\b(LOT|BLK|BLOCK|ADDN|ADDITION|SUBD|PHASE)\b/i.test(s.legal||"");
      b += `<p class="chk-sub"><b>Plat:</b> ${s.legal ? (platted ? `The appraisal description ("${esc(String(s.legal).slice(0,60))}") names a lot or block, which usually means a recorded plat.` : `The appraisal description ("${esc(String(s.legal).slice(0,60))}") reads as abstract acreage, which usually means no recorded plat. Dividing it for sale or building often needs one.`) : "No legal description in the appraisal record."}</p>`
        + `<p class="chk-next">Deed restrictions and HOA covenants live in the county clerk's real property records, not on any map. A title commitment lists the ones that bind the tract.</p>`; }
    cards.push(CHK_CARD("governs", "Who governs this land", b, `TxGIO / Comptroller city boundaries and the county appraisal legal description, read ${today()}. <a href="${CHK.link.etjLaw}" target="_blank" rel="noopener">ETJ rules</a>, <a href="${CHK.link.county232}" target="_blank" rel="noopener">county platting rules</a>.`,
      {tag:"Public record", cta:`<a class="chk-cta" href="#quote" data-from="governs" data-need="plat">Platting or ETJ release survey quote</a>`})); }
  // 4. Access, owner and tax status
  { const rd = L.road, p0 = s.parcels && s.parcels.length === 1 ? s.parcels[0] : null, rc = X.rrc; let b = "";
    if(!rd || rd.status === "wait") b = waitBody;
    else { b = `<p class="chk-big">${rd.status === "ok" ? (rd.touches ? "A mapped public road touches the tract" : "No mapped public road touches the tract") : "Road access not read this time"}</p><ul class="chk-list"><li><b>Road:</b> ${rd.status === "ok" ? (rd.touches ? `A mapped public road touches the tract${rd.names && rd.names.length ? ` (${esc(rd.names.slice(0,2).join(", "))})` : ""}. Frontage on a map isn't legal access by itself; the deed and plat show it.` : esc(roadWords(rd))) : "not read this time"}</li>`
        + (p0 && p0.owner ? `<li><b>Owner of record:</b> ${typeof ownerHTML === "function" ? ownerHTML(p0.owner) : esc(p0.owner)}${s.taxYear ? `, ${esc(s.taxYear)} appraisal roll` : ""}</li>` : "")
        + `<li><b>Ag valuation:</b> not in the statewide parcel feed. The county appraisal district's record shows it. If ag-valued land changes use, a rollback tax for the prior three years plus interest comes due; <a href="${CHK.link.rollback}" target="_blank" rel="noopener">Tax Code 23.55</a>.</li>`
        + (rc && rc.status === "ok" ? `<li><b>Oil and gas:</b> ${rc.wells ? `${rc.wells} Railroad Commission well location${rc.wells>1?"s":""} on or within about 500 ft of the tract${rc.orphan ? `, ${rc.orphan} listed as orphaned` : ""}.` : "No Railroad Commission well locations on or within about 500 ft."} ${rc.pipes == null ? "Pipeline routes not read this time." : rc.pipes ? `${rc.pipes} pipeline operator${rc.pipes>1?"s":""} mapped within about 300 ft${rc.ops && rc.ops.length ? ` (${esc(rc.ops.join(", "))})` : ""}. Pipeline routes on this map are approximate.` : "No pipeline routes mapped within about 300 ft."}</li>` : rc && rc.status === "wait" ? `<li class="muted">Reading Railroad Commission wells and pipelines…</li>` : "")
        + `</ul>`; }
    cards.push(CHK_CARD("access", "Access, owner and tax status", b, `TxDOT roadway inventory, county appraisal roll via TxGIO StratMap, Railroad Commission of Texas public GIS, read ${today()}.`,
      {tag:"Public record", cta:`<a class="chk-cta" href="#quote" data-from="access" data-need="boundary">Boundary survey quote</a>`})); }
  // 5. Dirt
  cards.push(dirtCard(s));
  return cards.join("");
}
function roadWords(rd){ try { return roadText(rd, false); } catch(_){ return rd.touches ? "A mapped public road touches the tract." : "No mapped public road touches the tract."; } }
function dirtCard(s){
  const t = s.layers.terrain; if(!t || t.status === "wait") return CHK_CARD("dirt", "Dirt: rough cut and fill", waitBody, "USGS 3D Elevation Program lidar.", {tag:"Estimate"});
  const d = dirtAnswer(s);
  if(!d.ok) return CHK_CARD("dirt", "Dirt: rough cut and fill", `<p class="chk-big">Not sized</p><p>${esc(d.why)}</p>`, `USGS 3D Elevation Program, read ${today()}.`, {tag:"Estimate", cta:`<a class="chk-cta" href="#quote" data-from="dirt" data-need="topo">Topographic survey quote</a>`});
  const small = d.cut < 100, cy = small ? "Under 100" : `${fmt(d.band[0])}–${fmt(d.band[1])}`, ld = small ? "A few" : `${fmt(d.loadBand[0])}–${fmt(d.loadBand[1])}`;
  const b = `<div class="dirt-nums"><div><b>${cy}</b><span>CY cut</span></div><div><b>${cy}</b><span>CY fill</span></div><div><b>about 0</b><span>net, balanced on site</span></div><div><b>${ld}</b><span>truck loads if hauled</span></div></div>`
    + `<canvas class="dirt-pic" width="560" height="200" aria-label="Where the ground sits above and below a best-fit plane, estimate"></canvas>`
    + `<p>To bring the whole tract to one smooth best-fit plane${d.fall ? ` (falling about ${fmt(d.slope,1)}% to the ${esc(d.fall)})` : ""}, about this much dirt moves from the high spots to the low spots. Loads assume 14 CY trucks and 25% swell.</p>`
    + `<p class="chk-sub">An estimate from public lidar, for sizing a conversation. A pad, drainage and a real grading plan change it; a topographic survey sets the ground it starts from.</p>`;
  const gu = gradeLink(s);
  return CHK_CARD("dirt", "Dirt: rough cut and fill", b, `USGS 3D Elevation Program lidar, sampled about every ${fmt(d.cell,0)} ft, read ${today()}. Estimate.`,
    {tag:"Estimate", cta:`${gu ? `<a class="chk-cta" href="${esc(gu)}" target="_blank" rel="noopener" data-grade="1">Draw your pad on this parcel</a>` : ""}<a class="chk-cta" href="#quote" data-from="dirt" data-need="topo">Topographic survey quote</a>`});
}
function gradeLink(s){
  const base = (document.querySelector("[data-grade-url]") || {}).dataset ? (document.querySelector("[data-grade-url]")||{dataset:{}}).dataset.gradeUrl : null;
  const url = base || (ON_SITE ? null : (BASE || "./") + "../grade/"); if(!url || s.sample || s.pin) return url && s.sample ? url : null;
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
function ddItems(s){
  const X = s._checks || {}, L = s.layers, out = [], add = (t, v, src) => out.push({t, v, src});
  const f = L.flood; if(f && f.status === "ok"){ if(f.shareSFHA > 0) add("Floodplain on the tract: set finished floor and pad elevations against the base flood elevation.", "Elevation certificate or topographic survey; the floodplain administrator", "FEMA NFHL");
    if(!s.sample && f.cover != null && f.cover >= 0.02 && f.cover < 0.95) add("Part of the tract has no FEMA flood study. Ask the city or county drainage office what they regulate to.", "The local floodplain administrator", "FEMA NFHL panel coverage"); }
  const w = L.wet; if(w && w.status === "ok" && w.share > 0) add("Mapped wetlands touch the tract. Map lines are not a delineation.", "A wetland delineation by an environmental consultant", "USFWS National Wetlands Inventory");
  const wa = L.water; if(wa && wa.status === "ok" && wa.crossing) add("A mapped stream crosses the tract. Crossings and fill near it may need a federal permit.", "An environmental consultant; the US Army Corps of Engineers district", "USGS National Hydrography Dataset");
  const ww = X.water, u = utilCtx(s); if(ww && ww.status === "ok"){
    if(ww.water && ww.water.length) add(`Ask ${ww.water[0].replace(/ \(CCN.*$/,"")} for a will-serve letter and where the nearest line is.`, "The water provider", "PUC water CCN map");
    else if(ww.water && u.city) add(`Ask the City of ${u.city} where the nearest water and sewer lines are and what it takes to connect.`, "The city utilities or public works department", "TxGIO city boundaries; PUC CCN map");
    else if(ww.water && u.serve) add(`Ask ${u.serve} for a will-serve letter and where the nearest water and sewer lines are.`, "The district's operator or engineer", "TCEQ water districts");
    else if(ww.water) add("No water provider mapped. Plan for a well, and check spacing and permits.", "The groundwater conservation district", "PUC water CCN map");
    if(ww.sewer && !ww.sewer.length && !u.city && !u.serve) add("No sewer provider mapped. Get a septic site evaluation before you set a lot layout.", "A licensed site evaluator; the county OSSF office", "PUC sewer CCN map; NRCS soil survey");
    if(u.taxDist) add(`The tract sits in ${u.taxDist}. Ask for its tax rate and bond status.`, "The district or the county tax office", "TCEQ water districts"); }
  const j = L.juris, nr = X.near; if(j && j.status === "ok"){ if(j.name && noZoning(titleCase(j.name))) add(`${titleCase(j.name)} has no zoning. Check the deed restrictions and the city's development rules (Chapter 42) for lot size, setbacks and use.`, "A title commitment (deed restrictions); the city planning department", "TxGIO city boundaries");
    else if(j.name || (s.sample && j.text && !/outside/i.test(j.text))) add(`Confirm the zoning district and allowed uses with the ${j.name ? "City of " + titleCase(j.name) : "city"}.`, "City planning department (zoning verification letter)", "TxGIO city boundaries");
    else if(nr && nr.status === "ok" && nr.nearest && nr.mi <= 5) add(`Ask ${nr.nearest} whether the tract is in its ETJ and which platting rules apply.`, "City planning department; county engineer", "TxGIO city boundaries; Local Government Code ch. 42");
    else add("Ask the county which subdivision and development rules apply before dividing the land.", "County engineer or development office", "Local Government Code ch. 232"); }
  const legal = s.legal || ""; if(legal && !/\b(LOT|BLK|BLOCK|ADDN|ADDITION|SUBD)\b/i.test(legal)) add("The legal description reads as acreage. Dividing or building may need a plat.", "A surveyor (plat) and the city or county", "County appraisal legal description");
  const rd = L.road; if(rd && rd.status === "ok" && !rd.touches) add("No mapped public road touches the tract. Confirm legal access in the deed chain.", "A title company; a boundary survey shows easements of record", "TxDOT roadway inventory");
  const rc = X.rrc; if(rc && rc.status === "ok"){ if(rc.wells) add("Railroad Commission well locations are on or near the tract. Check plugging records and setbacks.", "Railroad Commission records; an environmental consultant", "RRC public GIS"); if(rc.pipes > 0) add("Pipelines are mapped nearby. Locate them and their easements before design.", "811 before digging; the operator; a survey of easements of record", "RRC pipeline map"); }
  const pw = L.power; if(pw && pw.status === "ok" && pw.nearest && pw.nearest.d <= 60) add("A mapped transmission line crosses the tract. Its easement limits what goes under it.", "The utility; a survey of easements of record", "HIFLD transmission lines");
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
  box.innerHTML = `<ol class="dd">${items.map((x,i)=>`<li${i >= FOLD ? ' class="dd-x"' : ""}><label><input type="checkbox"${ticked.has(String(x.t).trim()) ? " checked" : ""}> <span>${esc(x.t)}</span></label><p><b>Verify with:</b> ${esc(x.v)}. <b>From:</b> ${esc(x.src)}.</p></li>`).join("")}</ol>`
    + (!all && items.length > FOLD + 1 ? `<button type="button" class="dd-all" data-ddall>Show all ${items.length} questions</button>` : "")
    + `<p class="dd-foot">Built ${today()} by fixed Site Screen rules from the public records above (rules v${CHECK_VER}). It's a list of questions to ask, not answers to them.</p>`;
}

function renderChecks(s){
  const box = document.getElementById("checkGrid"); if(!box || !s) return;
  if(!s._checks) runChecks(s);
  const open = new Set([...box.querySelectorAll(".chk.open")].map(c => c.dataset.k));
  box.innerHTML = checksFor(s); open.forEach(k => { const c = box.querySelector(`.chk[data-k="${k}"]`); if(c){ c.classList.add("open"); const b = c.querySelector(".chk-more"); if(b){ b.setAttribute("aria-expanded","true"); b.textContent = "Fewer details"; } } });
  drawDirtPic(s); renderDD(s); if(typeof paintPlates === "function") paintPlates();
}
document.addEventListener("click", e=>{
  const m = e.target.closest(".chk-more"); if(m){ const c = m.closest(".chk"), o = c.classList.toggle("open"); m.setAttribute("aria-expanded", String(o)); m.textContent = o ? "Fewer details" : "Details and sources"; if(o && typeof track === "function") track("check_open", {item:c.dataset.k}); return; }
  const da = e.target.closest("[data-ddall]"); if(da){ const w = da.closest(".dd-wrap"); if(w){ w.dataset.all = "1"; w.classList.remove("folded"); } da.remove(); return; }
  const r = e.target.closest("[data-rechk]"); if(r && typeof current !== "undefined" && current){ current._checks = null; runChecks(current); return; }
  const g = e.target.closest("[data-grade]"); if(g) track("dirt_to_grade", {});
  const q = e.target.closest('a.chk-cta[href="#quote"]'); if(q){ e.preventDefault(); e.stopPropagation(); openQuote(q.dataset.from || "checks", q.dataset.need); }
}, true);
document.addEventListener("toggle", e=>{ if(e.target && e.target.id === "more" && e.target.open) track("more_open", {}); }, true);

/* ===== Broker card: one page, "Site screened", every line with its record ===== */
function cardLines(s){
  const X = s._checks || {}, L = s.layers, out = [], add = (k, v, src) => out.push({k, v, src});
  const f = L.flood; if(f && f.status === "ok") add("Flood", f.shareSFHA ? `About ${fmt(f.shareSFHA*100,0)}% in the mapped 1% floodplain` : "No mapped 1% floodplain on the tract", "FEMA NFHL" + (X.flood2 && X.flood2.eff ? `, panel effective ${X.flood2.eff}` : ""));
  const w = X.water; if(w && w.status === "ok"){ const uc = utilCtx(s), u = v => !v ? "Not read this time" : v.length ? v.join("; ") : uc.city ? `City of ${uc.city} (inside city limits; no CCN map needed)` : uc.serve ? `${uc.serve} (mapped on the tract)` : "No certificated provider mapped"; add("Water", u(w.water), "PUC CCN map"); add("Sewer", u(w.sewer), "PUC CCN map"); }
  const j = L.juris; if(j && j.status === "ok") add("Jurisdiction", j.name ? `City of ${titleCase(j.name)}` : j.text || "Outside mapped city limits", "TxGIO city boundaries");
  const r = L.road; if(r && r.status === "ok") add("Road", r.touches ? "A mapped public road touches the tract" : "No mapped public road touches the tract", "TxDOT roadway inventory");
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
  const lines = cardLines(s), when = today();
  box.innerHTML = `<p class="sscard-k">Site screened · ${esc(when)}</p><h2>${esc(s.sample ? s.title + " (sample)" : headTitle(s))}</h2>`
    + `<p class="sscard-sub">${s.pin ? "" : cardAcres(s)}${s.county ? ` · ${esc(titleCase(s.county))} County` : ""}</p>`
    + `<dl>${lines.map(x=>`<dt>${esc(x.k)}</dt><dd>${esc(x.v)}<small>${esc(x.src)}</small></dd>`).join("")}</dl>`
    + `<p class="sscard-foot">Public records, read ${esc(when)}, with the free ASC Site Screen. Tract lines are from appraisal mapping; a boundary survey sets them. Re-run it: ${esc(shareURL(s))}</p>`;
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
  on("cardCopy", "click", async ()=>{ if(!current) return; try { await navigator.clipboard.writeText(shareURL(current)); toast("Link copied."); } catch(_){ prompt("Copy this link", shareURL(current)); } });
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
if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", initChecksUI); else initChecksUI();

/* The sheet is the star: on desktop it stays in view beside the site checks, so hovering or focusing a check lights its
   layers where you can see them. "Show on the sheet" pulses them; on phones it opens the sheet full screen with the layer lit.
   The stage goes full screen (or, where a browser has no element full screen, as an overlay), and its PDF button asks for
   name and email right there. */
(function sheetLinks(){
  const LYR = {flood:["flood"], access:["road","adj"], dirt:["contours"]}; // only checks whose answer is drawn on the sheet; water/septic and who-governs have no matching layer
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
  const wire = () => { const g = $i("checkGrid"); if(!g || g._wired) return; g._wired = true;
    g.addEventListener("mouseover", e => { const c = e.target.closest(".chk[data-k]"); if(c){ focus(c.dataset.k); lit(c); } });
    g.addEventListener("mouseleave", () => { clear(); lit(null); });
    g.addEventListener("focusin", e => { const c = e.target.closest(".chk[data-k]"); if(c){ focus(c.dataset.k); lit(c); } });
    g.addEventListener("focusout", () => { clear(); lit(null); });
    g.addEventListener("click", e => { const b = e.target.closest("[data-show]"); if(!b) return; e.preventDefault(); const k = b.dataset.show;
      if(typeof setView === "function") setView("sheet");
      const wrap = $i("sheetWrap");
      if(matchMedia("(max-width: 720px)").matches) openStage().then(() => setTimeout(() => pulse(k), 250));
      else if(wrap && inView(wrap)) pulse(k);
      else { const st = stage(); if(st) st.scrollIntoView({behavior:"smooth", block:"start"}); setTimeout(() => pulse(k), 650); }
      if(typeof track === "function") track("sheet_show", {item:k}); }); };
  const full = () => { const b = $i("btnStageFull"), st = stage(); if(!b || !st || b._wired) return; b._wired = true;
    b.addEventListener("click", () => { if(isOpen()) closeStage(); else { openStage(); if(typeof track === "function") track("sheet_full", {}); } });
    document.addEventListener("fullscreenchange", label); document.addEventListener("webkitfullscreenchange", label);
    document.addEventListener("keydown", e => { if(e.key === "Escape" && st.classList.contains("is-overlay")) overlay(false); }); };
  /* every "#packet" link goes to the packet without touching the address bar (a hash change used to re-run the site).
     The stage's own button and the head's packet button open the two-field ask in the stage instead. */
  function goPacket(){ closeStage().then(() => { const t = $i("packet"); if(!t) return; t.scrollIntoView({behavior:"smooth", block:"start"});
    const f = $i("reqForm"); if(f && !f.hidden){ const n = [...f.querySelectorAll("input[required]")].find(i => !i.value) || f.elements.name; if(n) setTimeout(() => n.focus({preventScroll:true}), 450); } }); }
  function openAsk(from){ const ask = $i("stageAsk"), done = $i("stageDone"), pdfb = $i("btnStagePdf");
    if(!ask || (done && !done.hidden)){ if(done && !done.hidden){ done.scrollIntoView({behavior:"smooth", block:"center"}); done.focus({preventScroll:true}); } else goPacket(); return; }
    const rf = $i("reqForm"); if(rf){ for(const k of ["name","email"]) if(rf.elements[k] && rf.elements[k].value && !ask.elements[k].value) ask.elements[k].value = rf.elements[k].value; }
    ask.hidden = false; if(pdfb) pdfb.setAttribute("aria-expanded","true");
    if(from !== "stage" && !isOpen()) ask.scrollIntoView({behavior:"smooth", block:"center"});
    const n = !ask.elements.name.value ? ask.elements.name : !ask.elements.email.value ? ask.elements.email : ask.querySelector('button[type="submit"]'); setTimeout(() => n.focus({preventScroll:true}), from === "stage" ? 0 : 450);
    if(typeof track === "function") track("packet_ask_open", {from}); }
  document.addEventListener("click", e => { const a = e.target.closest('a[href="#packet"]'); if(!a || e.defaultPrevented) return; e.preventDefault();
    const res = $i("results"), ready = typeof current !== "undefined" && current && res && !res.hidden;
    if(ready && (a.dataset.ask === "stage" || a.dataset.ask === "head")) openAsk(a.dataset.ask); else goPacket(); });
  const askWire = () => { const ask = $i("stageAsk"); if(!ask || ask._wired) return; ask._wired = true;
    ask.addEventListener("input", e => { if(e.target.getAttribute("aria-invalid") === "true") e.target.removeAttribute("aria-invalid"); });
    ask.addEventListener("submit", e => { e.preventDefault(); const err = $i("stageAskErr"), name = ask.elements.name.value.trim(), email = ask.elements.email.value.trim();
      const okMail = typeof validEmail === "function" ? validEmail(email) : /.+@.+\..+/.test(email), N = ask.elements.name, E = ask.elements.email;
      N.setAttribute("aria-invalid", String(!name)); E.setAttribute("aria-invalid", String(!okMail));
      if(!name || !okMail){ err.textContent = !name && !okMail ? "Add your name and an email address." : !name ? "Add your name." : email ? "That email doesn't look right. Check it, like name@company.com." : "Add an email address so we can send the PDF.";
        err.hidden = false; (!name ? N : E).focus(); return; }
      err.hidden = true; const rf = $i("reqForm"); if(!rf) return; rf.elements.name.value = name; rf.elements.email.value = email;
      window.STAGE_ASK = true; const before = $i("reqDone");
      const watch = new MutationObserver(() => { if(before && !before.hidden){ watch.disconnect(); errWatch.disconnect(); window.STAGE_ASK = false; ask.hidden = true; const d = $i("stageDone"); d.hidden = false; d.focus({preventScroll:true}); const pb = $i("btnStagePdf"); if(pb){ pb.textContent = "Download the full-size sheet (PDF)"; pb.setAttribute("aria-expanded","false"); } } });
      if(before) watch.observe(before, {attributes:true, attributeFilter:["hidden"]});
      const err2 = $i("reqErr"), errWatch = new MutationObserver(() => { if(err2 && !err2.hidden){ errWatch.disconnect(); watch.disconnect(); window.STAGE_ASK = false; err.innerHTML = err2.innerHTML; err.hidden = false; } });
      if(err2) errWatch.observe(err2, {attributes:true, attributeFilter:["hidden"]});
      // both observers stay until the packet form settles (done or error, however long that takes); each disconnects the other
      if(rf.requestSubmit) rf.requestSubmit(); else rf.dispatchEvent(new Event("submit", {cancelable:true, bubbles:true})); });
    // a quote link inside the stage leaves full screen (or the overlay) first, so the quote form can show
    document.addEventListener("click", e => { const a = e.target.closest('a[href="#quote"]'); if(!a || !isOpen() || !a.closest("#sheetStage")) return;
      e.preventDefault(); e.stopImmediatePropagation(); closeStage().then(() => { if(typeof openQuote === "function") openQuote(a.dataset.from || "stage"); }); }, true);
    const sv = $i("stageSave"); if(sv) sv.addEventListener("click", () => { closeStage().then(() => { const b = $i("btnSavePdf"); if(b) b.click(); }); }); };
  /* a new site starts with the stage's own ask closed and no "ready" state from the last one */
  globalThis.resetStageAsk = () => { const ask = $i("stageAsk"), d = $i("stageDone"), pb = $i("btnStagePdf"), err = $i("stageAskErr");
    if(ask){ ask.hidden = true; ask.querySelectorAll("[aria-invalid]").forEach(i => i.removeAttribute("aria-invalid")); } if(d) d.hidden = true; if(err) err.hidden = true; window.STAGE_ASK = false;
    if(pb){ pb.textContent = "Get the full-size sheet (PDF)"; pb.setAttribute("aria-expanded","false"); } };
  const go = () => { wire(); full(); askWire(); };
  if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", go); else go();
})();

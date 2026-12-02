/* Site Screen presets: one check per public-record question. Each check fails closed on its own:
   a slow or missing service shows "not available right now" on its card and the rest carry on. */
const OUT4326 = {returnGeometry:true, outSR:4326, geometryPrecision:6};
const COL = {power:"#ffd24a", pipe:"#ff8a3d", project:"#5ed1ff", well:"#111"};

const CHECKS = {
  record: {title:"Owner and legal description", run: async s => {
    const p = s.parcel; if(!p) return {flag:"look", html:`<p>No parcel was found at this point in the statewide parcel map.</p>`, src:"TxGIO statewide parcels"};
    return {flag:"ok", html:`<div class="big">${p.mapAcres ? "About " + acTxt(p.mapAcres) + " acres" : p.legalAcres ? acTxt(p.legalAcres) + " acres" : "Parcel found"}</div>
      <ul class="list">${p.owner ? `<li>Owner of record: <b>${esc(titleCase(p.owner))}</b></li>` : ""}${p.legal ? `<li>Legal: ${esc(p.legal)}</li>` : ""}${p.legalAcres ? `<li>Acres on the roll: ${acTxt(p.legalAcres)}</li>` : ""}${p.situs ? `<li>Situs: ${esc(p.situs)}</li>` : ""}</ul>`,
      src:`${esc(p.county || "")} County appraisal roll${p.taxYear ? " (" + p.taxYear + ")" : ""}, via TxGIO statewide parcels. Acreage measured from the mapped outline.`}; }},

  city: {title:"City limits and zoning", run: async s => {
    if(s.city === undefined) throw new Error("city boundaries unavailable");
    const z = `https://www.google.com/search?q=${encodeURIComponent((s.city || s.county + " County") + " Texas zoning map")}`;
    return {html: s.city ? `<div class="big">City of ${esc(s.city)}</div><p>Zoning is set by the city. <a href="${z}" target="_blank" rel="noopener">Find the ${esc(s.city)} zoning map</a>.</p>`
      : `<div class="big">Outside city limits</div><p>Texas counties don't zone land, so most rural sites have no zoning. A nearby city may still review plats in its extraterritorial jurisdiction.</p>`,
      src:"TxGIO Texas city boundaries"}; }},

  flood: {title:"Flood zone", run: async s => {
    const [f, pan] = await Promise.all([arcQuery(CONFIG.fema, siteGeom(s), {outFields:"FLD_ZONE,ZONE_SUBTY,SFHA_TF,STATIC_BFE"}),
      arcQuery(CONFIG.fema.replace(/\/\d+$/, "/3"), ptGeom(s), {outFields:"FIRM_PAN,EFF_DATE,PANEL_TYP"}).catch(()=>[])]);
    const p0 = pan[0] && pan[0].attributes, panel = p0 && p0.FIRM_PAN ? `<p class="small muted" style="margin:6px 0 0">FIRM panel <b class="num">${esc(p0.FIRM_PAN)}</b>${p0.EFF_DATE ? `, effective ${new Date(p0.EFF_DATE).toLocaleDateString("en-US",{month:"short",day:"numeric",year:"numeric",timeZone:"UTC"})}` : ""}</p>` : "";
    const zones = [...new Set(f.map(x=>x.attributes.FLD_ZONE + (/0\.2/.test(x.attributes.ZONE_SUBTY||"") ? " (0.2%)" : "")))];
    const sfha = f.some(x=>x.attributes.SFHA_TF === "T"), bfe = f.map(x=>x.attributes.STATIC_BFE).filter(v=>v > 0 && v < 9000);
    if(!f.length) return {html:`<div class="big">No FEMA map here</div><p>FEMA hasn't published a digital flood map for this spot.</p>`, src:"FEMA National Flood Hazard Layer"};
    return {flag: sfha ? "look" : "ok", html:`<div class="big">${sfha ? "Mapped floodplain touches the site" : "Outside the mapped floodplain"}</div>
      <p>Zones: <b>${zones.map(esc).join(", ")}</b>${bfe.length ? `. Published base flood elevation ${fmt(Math.min(...bfe),1)}${bfe.length > 1 && Math.max(...bfe) !== Math.min(...bfe) ? "–" + fmt(Math.max(...bfe),1) : ""} ft.` : "."}</p>
      ${sfha ? `<span class="tag warn">Worth a closer look</span>` : `<span class="tag ok">Zone X or similar</span>`}${panel}`,
      src:"FEMA National Flood Hazard Layer, read today. An aligned map overlay, not an on-the-ground elevation survey."}; }},

  wetlands: {title:"Mapped wetlands", run: async s => {
    const f = await arcQuery(CONFIG.nwi, siteGeom(s), {outFields:"WETLAND_TYPE,ATTRIBUTE"});
    const types = [...new Set(f.map(x=>x.attributes.WETLAND_TYPE).filter(Boolean))];
    return {flag: f.length ? "look" : "ok", html: f.length ? `<div class="big">${f.length} mapped ${f.length === 1 ? "feature" : "features"}</div><p>${types.map(esc).join(", ")}</p>`
      : `<div class="big">None mapped</div><p>The national wetlands map shows nothing on the site.</p>`, src:"U.S. Fish and Wildlife Service National Wetlands Inventory (a map, not a delineation)"}; }},

  relief: {title:"Ground relief and public lidar", run: async s => {
    const L = await lidarAt(s).catch(()=>[]), P = proj(s);
    const rings = s.parcel && s.parcel.rings.length ? s.parcel.rings : null;
    const b = rings ? bbox(rings.map(r=>r.map(P.f))) : [-300,-300,300,300], pad = 60;
    const a = P.i([b[0]-pad, b[1]-pad]), c = P.i([b[2]+pad, b[3]+pad]), g = await demGrid(a, c, 140);
    let lo = Infinity, hi = -Infinity;
    for(let j=0;j<g.H;j++) for(let i=0;i<g.W;i++){ const v = g.z[j*g.W+i]; if(isNaN(v)) continue;
      const ll = [a[0] + (i+.5)/g.W*(c[0]-a[0]), c[1] - (j+.5)/g.H*(c[1]-a[1])];
      if(rings && !rings.some(r=>inRings(ll[0], ll[1], [r]))) continue; lo = Math.min(lo, v); hi = Math.max(hi, v); }
    const top = L[0], age = top && top.year ? new Date().getFullYear() - top.year : null;
    return {html:`<div class="big">About ${fmt(Math.max(0, hi-lo), 0)} ft of fall</div>
      <p>Ground runs from about ${fmt(lo,0)} to ${fmt(hi,0)} ft across the ${rings ? "tract" : "area"}.</p>
      ${top ? `<p class="small">Public lidar flown <b>${top.year || "–"}</b>${top.ql ? `, quality level ${esc(top.ql)}` : ""}${top.gsd ? `, ${fmt(top.gsd*FT,1)} ft ground model` : ""}.${age >= 5 ? ` Anything graded or built after ${top.year} isn't in it.` : ""}</p>` : ""}
      <p class="small" style="margin:0"><a href="../lidar-check/?loc=${encodeURIComponent(s.raw)}">See it in 3D</a></p>`,
      src:"USGS 3DEP elevation and lidar index. Approximate, not a topographic survey."}; }},

  soils: {title:"Soils", run: async s => {
    // same Soil Data Access query as Site Screen: map units under the tract (or a small square at the point)
    const d = 0.0002, rings = s.parcel && s.parcel.rings.length ? s.parcel.rings : [[[s.lng-d,s.lat-d],[s.lng+d,s.lat-d],[s.lng+d,s.lat+d],[s.lng-d,s.lat+d],[s.lng-d,s.lat-d]]];
    const polys = rings.map(r => { const t = r.length > 160 ? r.filter((_,i)=>i%Math.ceil(r.length/160)===0) : r.slice(); if(t[0][0]!==t[t.length-1][0]||t[0][1]!==t[t.length-1][1]) t.push(t[0]); return "((" + t.map(p=>p[0].toFixed(6)+" "+p[1].toFixed(6)).join(",") + "))"; });
    const wkt = polys.length === 1 ? "POLYGON" + polys[0] : "MULTIPOLYGON(" + polys.join(",") + ")";
    const q = `~DeclareGeometry(@aoi)~
select @aoi = geometry::STGeomFromText('${wkt}', 4326).MakeValid()
select P.mukey, mu.muname, sum(P.mupolygongeo.STIntersection(@aoi).STArea()) as a,
 (select top 1 hydgrp from component c where c.mukey=P.mukey and c.majcompflag='Yes' and hydgrp is not null order by comppct_r desc) as hyd,
 (select top 1 drainagecl from component c where c.mukey=P.mukey and c.majcompflag='Yes' and drainagecl is not null order by comppct_r desc) as drn
from mupolygon P join mapunit mu on mu.mukey=P.mukey where P.mupolygongeo.STIntersects(@aoi)=1 group by P.mukey, mu.muname`;
    const j = await getJSON(CONFIG.sda, {method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({format:"JSON+COLUMNNAME", query:q})}, 20000);
    const rows = (j.Table||[]).slice(1).sort((m,n)=>(+n[2]||0)-(+m[2]||0)), tot = rows.reduce((t,r)=>t+(+r[2]||0),0) || 1;
    if(!rows.length) return {html:`<p>No soil map unit found here.</p>`, src:"USDA NRCS soil survey"};
    const HG = {A:"drains fast",B:"drains moderately",C:"drains slowly",D:"drains very slowly"}, r = rows[0];
    return {flag: /^D/.test(r[3]||"") ? "look" : "ok", html:`<div class="big">${esc(r[4] || "Drainage not rated")}</div><p>${esc(r[1])}${r[3] ? `. Hydrologic group ${esc(r[3])} (${HG[String(r[3])[0]] || "rated"}).` : "."}</p>
      ${rows.length > 1 ? `<ul class="list small">${rows.slice(1,3).map(x=>`<li>${esc(x[1])}: about ${fmt((+x[2]||0)/tot*100,0)}%</li>`).join("")}</ul>` : ""}`,
      src:"USDA NRCS soil survey (SSURGO). Not a geotechnical report."}; }},

  power: {title:"Power lines", run: async s => {
    const f = await arcQuery(CONFIG.lines, {...ptGeom(s), distance:1600, units:"esriSRUnit_Meter"}, {outFields:"VOLTAGE,OWNER", ...OUT4326});
    if(!f.length) return {flag:"ok", html:`<div class="big">None within a mile</div><p>No mapped transmission lines within about a mile.</p>`, src:"HIFLD electric transmission lines"};
    const rows = f.map(x=>({v:x.attributes.VOLTAGE, o:x.attributes.OWNER, d:nearestToLine(s, x.geometry.paths), paths:x.geometry.paths})).sort((m,n)=>m.d-n.d)
      .filter((r,i,all)=>!all.slice(0,i).some(q=>q.v===r.v && q.o===r.o && Math.abs(q.d-r.d) < 60));
    return {flag: rows[0].d < 500 ? "look" : "ok", html:`<div class="big">${rows[0].v > 0 ? fmt(rows[0].v,0) + " kV" : "A line"} about ${ftTxt(rows[0].d)} away</div>
      <ul class="list">${rows.slice(0,3).map(r=>`<li>${r.v > 0 ? fmt(r.v,0) + " kV" : "Voltage not listed"}${r.o && !/NOT AVAILABLE/i.test(r.o) ? ", " + esc(titleCase(r.o)) : ""}: ${ftTxt(r.d)}</li>`).join("")}</ul>`,
      src:"HIFLD electric transmission lines", layers:[{lines:rows.flatMap(r=>r.paths), color:COL.power, width:3}], legend:[{color:COL.power, label:"Transmission line"}]}; }},

  water: {title:"Water and sewer providers", run: async s => {
    const [w, sw, d] = await Promise.all([arcQuery(CONFIG.waterCcn, ptGeom(s), {outFields:"UTILITY,CCN_NO"}).catch(()=>null),
      arcQuery(CONFIG.sewerCcn + "/1", ptGeom(s), {outFields:"UTILITY,CCN_NO"}).catch(()=>null),
      arcQuery(CONFIG.waterDistricts, ptGeom(s), {outFields:"NAME,TYPE_DESCRIPTION,STATUS_DESCRIPTION"}).catch(()=>null)]);
    const names = f => f && f.length ? [...new Set(f.map(x=>titleCase(x.attributes.UTILITY)))].join(", ") : null;
    const wn = names(w), sn = names(sw);
    const inCity = s.city ? ` Inside city limits, the City of ${esc(s.city)} usually serves.` : "";
    return {html:`<ul class="list"><li><b>Water:</b> ${wn ? esc(wn) : w ? "no certificated area mapped." + inCity : "not available right now"}</li>
      <li><b>Sewer:</b> ${sn ? esc(sn) : sw ? "no certificated area mapped." + inCity : "not available right now"}</li>
      ${d && d.length ? `<li><b>District:</b> ${d.map(x=>esc(x.attributes.NAME)).join(", ")}</li>` : ""}</ul>`,
      src:"PUC water and sewer service areas (CCN) and TCEQ water districts, as published on ArcGIS Online. Ask the provider for a will-serve letter."}; }},

  wells: {title:"Oil and gas wells", run: async s => {
    const geom = {...siteGeom(s), distance:150, units:"esriSRUnit_Meter"};
    const [f, o] = await Promise.all([arcQuery(CONFIG.rrc + "/1", geom, {outFields:"API,GIS_SYMBOL_DESCRIPTION", ...OUT4326}), arcQuery(CONFIG.rrc + "/2", geom, {outFields:"*", ...OUT4326}).catch(()=>[])]);
    const all = f.concat(o); const kinds = {}; all.forEach(x=>{ const k = x.attributes.GIS_SYMBOL_DESCRIPTION || "Orphan well"; kinds[k] = (kinds[k]||0)+1; });
    return {flag: all.length ? "look" : "ok", html: all.length ? `<div class="big">${all.length} ${all.length === 1 ? "well" : "wells"} on or near the site</div><ul class="list">${Object.entries(kinds).map(([k,n])=>`<li>${n} × ${esc(k)}</li>`).join("")}</ul>`
      : `<div class="big">None mapped</div><p>No Railroad Commission well locations on the site or within about 500 ft.</p>`,
      src:"Railroad Commission of Texas public GIS (wells and orphan wells, within about 500 ft)",
      layers:all.length ? [{points:all.filter(x=>x.geometry).map(x=>[x.geometry.x, x.geometry.y]), color:COL.well, r:7}] : [], legend:all.length ? [{color:COL.well, label:"Well"}] : []}; }},

  pipelines: {title:"Pipelines", run: async s => {
    const f = await arcQuery(CONFIG.rrc + "/13", {...siteGeom(s), distance:100, units:"esriSRUnit_Meter"}, {outFields:"OPERATOR,COMMODITY_DESCRIPTION,DIAMETER,STATUS,SYSTEM_NAME", ...OUT4326});
    const seen = new Set(), rows = f.filter(x=>{ const k = [x.attributes.OPERATOR, x.attributes.SYSTEM_NAME, x.attributes.DIAMETER].join("|"); if(seen.has(k)) return false; seen.add(k); return true; });
    return {flag: rows.length ? "look" : "ok", html: rows.length ? `<div class="big">${rows.length} ${rows.length === 1 ? "pipeline" : "pipelines"} cross or run near the site</div>
      <ul class="list">${rows.slice(0,5).map(x=>{ const a = x.attributes; return `<li>${esc(titleCase(a.OPERATOR || "Operator not listed"))}${a.COMMODITY_DESCRIPTION ? ", " + esc(a.COMMODITY_DESCRIPTION.toLowerCase()) : ""}${+a.DIAMETER ? ", " + fmt(+a.DIAMETER, 0) + " in" : ""}${a.STATUS && a.STATUS !== "In Service" ? " (" + esc(a.STATUS) + ")" : ""}</li>`; }).join("")}</ul>`
      : `<div class="big">None mapped</div><p>No Railroad Commission pipeline routes on the site or within about 300 ft.</p>`,
      src:"Railroad Commission of Texas pipeline map (approximate routes; call 811 before digging)",
      layers:rows.length ? [{lines:f.flatMap(x=>x.geometry ? x.geometry.paths : []), color:COL.pipe, width:3, dash:"10 7"}] : [], legend:rows.length ? [{color:COL.pipe, label:"Pipeline (approximate)"}] : []}; }},

  demographics: {title:"Neighborhood (Census tract)", run: async s => {
    const t = await getJSON("https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/Tracts_Blocks/MapServer/0/query?" + qs({...ptGeom(s), spatialRel:"esriSpatialRelIntersects", outFields:"GEOID", returnGeometry:false, f:"json"}));
    const id = t.features && t.features[0] && t.features[0].attributes.GEOID; if(!id) throw new Error("no tract");
    const f = await getJSON(CONFIG.acsBasics + "/query?" + qs({where:`GEOID='${id}'`, outFields:"NAME,B01001_001E,B01002_001E,B19049_001E,B25077_001E,B25003_001E,B25003_002E", returnGeometry:false, f:"json"}), {}, 15000);
    const a = f.features && f.features[0] && f.features[0].attributes; if(!a) throw new Error("no ACS");
    const own = a.B25003_001E ? a.B25003_002E / a.B25003_001E : null;
    return {html:`<ul class="list"><li>Population: <b>${fmt(a.B01001_001E)}</b></li><li>Median household income: <b>${a.B19049_001E > 0 ? "$" + fmt(a.B19049_001E) : "–"}</b></li>
      <li>Median home value: <b>${a.B25077_001E > 0 ? "$" + fmt(a.B25077_001E) : "–"}</b></li><li>Median age: <b>${fmt(a.B01002_001E,1)}</b></li>${own != null ? `<li>Homes owner-occupied: <b>${fmt(own*100,0)}%</b></li>` : ""}</ul>`,
      src:`U.S. Census Bureau American Community Survey 5-year estimates, ${esc(a.NAME || "tract " + id)}`}; }},

  schools: {title:"Nearest public schools", run: async s => {
    const f = await arcQuery(CONFIG.schools, {...ptGeom(s), distance:8000, units:"esriSRUnit_Meter"}, {outFields:"NAME,CITY,LAT,LON", resultRecordCount:60});
    const rows = f.map(x=>({n:x.attributes.NAME, d:distFt(s, [x.attributes.LON, x.attributes.LAT])})).sort((m,n)=>m.d-n.d).slice(0,3);
    return {html: rows.length ? `<ul class="list">${rows.map(r=>`<li>${esc(titleCase(r.n))}: ${ftTxt(r.d)}</li>`).join("")}</ul>` : `<p>No public school within about 5 miles.</p>`,
      src:"NCES public school locations, 2023-24. Straight-line distance."}; }},

  hospitals: {title:"Nearest hospitals", run: async s => {
    const f = await arcQuery("https://services.arcgis.com/XG15cJAlne2vxtgt/arcgis/rest/services/Hospitals_hifld/FeatureServer/0", {...ptGeom(s), distance:40000, units:"esriSRUnit_Meter"},
      {outFields:"NAME,STATUS,TYPE", where:"STATUS='OPEN'", ...OUT4326, resultRecordCount:80});
    const rows = f.filter(x=>x.geometry).map(x=>({n:x.attributes.NAME, t:x.attributes.TYPE, d:distFt(s, [x.geometry.x, x.geometry.y])})).sort((m,n)=>m.d-n.d).slice(0,2);
    return {html: rows.length ? `<ul class="list">${rows.map(r=>`<li>${esc(titleCase(r.n))}: ${ftTxt(r.d)}</li>`).join("")}</ul>` : `<p>No open hospital within about 25 miles.</p>`,
      src:"HIFLD hospitals (open). Straight-line distance."}; }},

  traffic: {title:"Traffic on nearby roads", run: async s => {
    const f = await arcQuery(CONFIG.aadt, {...ptGeom(s), distance:1600, units:"esriSRUnit_Meter"}, {outFields:"ON_ROAD,AADT_RPT_QTY,AADT_RPT_YEAR,LATITUDE,LONGITUDE", resultRecordCount:60});
    const rows = f.map(x=>x.attributes).filter(a=>a.AADT_RPT_QTY > 0).map(a=>({r:a.ON_ROAD, q:a.AADT_RPT_QTY, y:a.AADT_RPT_YEAR, d:distFt(s, [a.LONGITUDE, a.LATITUDE])})).sort((m,n)=>m.d-n.d);
    const seen = new Set(), top = rows.filter(r=>{ if(seen.has(r.r)) return false; seen.add(r.r); return true; }).slice(0,3);
    return {html: top.length ? `<ul class="list">${top.map(r=>`<li><b>${fmt(r.q)}</b> vehicles a day on ${esc(roadName(r.r))} (${r.y}), ${ftTxt(r.d)} away</li>`).join("")}</ul>` : `<p>No TxDOT count station within about a mile.</p>`,
      src:"TxDOT annual average daily traffic counts"}; }},

  projects: {title:"Planned TxDOT work nearby", run: async s => {
    const f = await arcQuery(CONFIG.txdotProjects, {...ptGeom(s), distance:1600, units:"esriSRUnit_Meter"}, {outFields:"HWY_NBR,LIMITS_FROM,LIMITS_TO,PT_PHASE,PROJ_STG,ESTMTD_FISCAL_YR,PROJ_STAT,TYPE_OF_WORK", ...OUT4326, resultRecordCount:40}).catch(async e=>
      arcQuery(CONFIG.txdotProjects, {...ptGeom(s), distance:1600, units:"esriSRUnit_Meter"}, {outFields:"*", ...OUT4326, resultRecordCount:40}));
    const rows = f.filter(x=>!/complete|cancel/i.test(x.attributes.PROJ_STAT || "")), seen = new Set();
    const list = rows.filter(x=>{ const k = [x.attributes.HWY_NBR, x.attributes.LIMITS_FROM, x.attributes.LIMITS_TO].join("|"); if(seen.has(k)) return false; seen.add(k); return true; });
    return {flag: list.length ? "look" : "ok", html: list.length ? `<div class="big">${list.length} active ${list.length === 1 ? "project" : "projects"} within a mile</div><ul class="list">${list.slice(0,4).map(x=>{ const a = x.attributes;
        return `<li><b>${esc(roadName(a.HWY_NBR || ""))}</b> ${esc(lim(a.LIMITS_FROM))}${a.LIMITS_TO && !/^\s*in\s/i.test(a.LIMITS_TO) ? " to " + esc(lim(a.LIMITS_TO)) : ""}${a.TYPE_OF_WORK ? `: ${esc(String(a.TYPE_OF_WORK).toLowerCase())}` : ""}${a.PT_PHASE ? ` <span class="muted">(${esc(a.PT_PHASE)})</span>` : ""}</li>`; }).join("")}</ul>`
      : `<div class="big">None within a mile</div><p>No active TxDOT projects mapped within about a mile.</p>`,
      src:"TxDOT Project Tracker. Road work along a frontage can change access or take right-of-way.",
      layers:list.length ? [{lines:list.flatMap(x=>x.geometry ? x.geometry.paths : []), color:COL.project, width:5}] : [], legend:list.length ? [{color:COL.project, label:"TxDOT project"}] : []}; }},

  oz: {title:"Opportunity Zone", run: async s => {
    const f = await arcQuery(CONFIG.oz, ptGeom(s), {outFields:"GEOID10"});
    return {html: f.length ? `<div class="big">Yes</div><p>The site is in a federal Qualified Opportunity Zone (tract ${esc(f[0].attributes.GEOID10)}).</p>` : `<div class="big">No</div><p>The site is not in a federal Qualified Opportunity Zone.</p>`,
      src:"HUD Qualified Opportunity Zones. Ask your tax adviser what it means for you."}; }}
};
const lim = t => String(t||"").trim().replace(/\b(IH|US|SH|FM|SL|SS|SP)\s*0*(\d+)\s*([A-Z]?)\b/gi, (m)=>roadName(m)).replace(/\b([A-Z]{2,})\b/g, w=>/^(I-|US|SH|FM|RM|CR)$/.test(w) ? w : w[0] + w.slice(1).toLowerCase()).replace(/\bOf\b/g,"of");
function roadName(r){ const t = String(r||"").trim(); const m = t.match(/^(IH|US|SH|FM|RM|SL|SS|BU|BI|SP|PR|RE|CR)\s*0*(\d+)\s*([A-Z]?)$/i);
  if(!m) return titleCase(t); const pre = {IH:"I-", US:"US ", SH:"SH ", FM:"FM ", RM:"RM ", SL:"Loop ", SS:"Spur ", SP:"Spur ", BU:"Bus. ", BI:"Bus. I-", PR:"Park Rd ", RE:"Rec. Rd ", CR:"CR "}[m[1].toUpperCase()]; return pre + m[2] + (m[3]||"").toUpperCase(); }

const SHORT = {record:"Record", city:"City", flood:"Flood", wetlands:"Wetlands", relief:"Relief", soils:"Soils", power:"Power", water:"Water and sewer", wells:"Wells", pipelines:"Pipelines", demographics:"Neighborhood", schools:"Schools", hospitals:"Hospitals", traffic:"Traffic", projects:"TxDOT work", oz:"Opportunity Zone"};
const PRESETS = {
  engineer: {label:"Engineer or architect", short:"Engineer", h1:"Design base check", lede:"The public records an engineer checks first: floodplain, wetlands, ground relief and lidar date, soils, power lines, water and sewer providers, wells and pipelines.",
    checks:["flood","wetlands","relief","soils","power","water","wells","pipelines"],
    close:{h:"A topo your engineer can design on.", p:"Public data gives you the picture. A topographic survey adds current ground, curb and gutter, inverts, finished floors, located utilities and trees, tied to the coordinate system your engineer uses.", type:"topo", btn:"Request a topo quote"}},
  investor: {label:"Investor or broker", short:"Investor", h1:"Investor check", lede:"What a buyer or broker asks early: the record, city and zoning, flood zone, the neighborhood, schools and hospitals, traffic, planned road work and Opportunity Zone status.",
    checks:["record","city","flood","demographics","schools","hospitals","traffic","projects","oz"],
    close:{h:"Know exactly what you're buying.", p:"An ALTA or boundary survey shows the lines, easements, access and improvements on the ground, so you hear about any issue before closing week.", type:"alta", btn:"Request a survey quote"}},
  lender: {label:"Lender or title", short:"Lender / title", h1:"Lender and title check", lede:"The record, flood zone, wells and pipelines that cross the tract, power lines, planned TxDOT work along the frontage and mapped wetlands.",
    checks:["record","flood","pipelines","wells","power","projects","city","wetlands"],
    close:{h:"An ALTA survey your lender will accept.", p:"Send the title commitment and the lender's requirements, and we address every Schedule B item on the survey. Your quote includes the scope and a delivery date.", type:"alta", btn:"Request an ALTA quote", extra:`<a class="btn btn-line" href="../title-commitment/">Organize the title commitment</a>`}},
  contractor: {label:"Contractor or builder", short:"Contractor", h1:"Contractor check", lede:"Ground relief and lidar date, soils, flood zone, power lines and pipelines on the site, traffic on nearby roads and planned TxDOT work.",
    checks:["relief","soils","flood","power","pipelines","wells","traffic","projects"],
    close:{h:"Start with current ground.", p:"Bids and grading run on the ground as it is today. We provide topo, control, staking and volume surveys from one project contact.", type:"construction", btn:"Request a construction quote", extra:`<a class="btn btn-line" href="../cut-fill/">Estimate pad cut and fill</a>`}}
};

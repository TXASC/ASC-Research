/* Multi-site screen: a few fast public-record reads per site, three sites at a time. */
shell();
const MAX = 25, COLS = ["Site", "County", "Acres", "Owner of record", "Flood zone", "FIRM panel", "Wetlands", "Wells", "Pipelines", "Water provider", ""];
let rows = [];

const lines = () => $("#list").value.split(/\n+/).map(s=>s.trim()).filter(Boolean);
$("#list").addEventListener("input", ()=>{ const n = lines().length; $("#count").textContent = n ? `${Math.min(n, MAX)} ${n === 1 ? "site" : "sites"}${n > MAX ? ` (the first ${MAX} will run)` : ""}` : ""; });

async function screenOne(raw){
  const s = await locate(raw); s.raw = raw;
  s.parcel = await parcelAt(s).catch(()=>null);
  const g = siteGeom(s), soft = p => p.catch(()=>null);
  const [county, fl, wet, wells, pipes, water, pan] = await Promise.all([
    s.parcel && s.parcel.county ? s.parcel.county : soft(countyAt(s)),
    soft(arcQuery(CONFIG.fema, g, {outFields:"FLD_ZONE,SFHA_TF"})),
    soft(arcQuery(CONFIG.nwi, g, {outFields:"WETLAND_TYPE"})),
    soft(getJSON(CONFIG.rrc + "/1/query?" + qs({...g, spatialRel:"esriSpatialRelIntersects", distance:150, units:"esriSRUnit_Meter", returnCountOnly:true, f:"json"}), {}, 14000)),
    // geometry must be requested: the RRC service skips the spatial filter on attribute-only pipeline queries
    soft(arcQuery(CONFIG.rrc + "/13", {...g, distance:100, units:"esriSRUnit_Meter"}, {outFields:"OPERATOR,SYSTEM_NAME,DIAMETER", returnGeometry:true, outSR:4326, maxAllowableOffset:0.001})),
    soft(arcQuery(CONFIG.waterCcn, ptGeom(s), {outFields:"UTILITY"})),
    soft(arcQuery(CONFIG.fema.replace(/\/\d+$/, "/3"), ptGeom(s), {outFields:"FIRM_PAN,EFF_DATE"}))
  ]);
  const zones = fl ? [...new Set(fl.map(x=>x.attributes.FLD_ZONE).filter(Boolean))] : null, sfha = fl && fl.some(x=>x.attributes.SFHA_TF === "T");
  const pipeN = pipes ? new Set(pipes.map(x=>[x.attributes.OPERATOR, x.attributes.SYSTEM_NAME, x.attributes.DIAMETER].join("|"))).size : null;
  const p = s.parcel || {};
  return {raw, label:p.situs || s.label, county, acres:p.mapAcres || p.legalAcres || null, owner:p.owner ? titleCase(p.owner) : null,
    flood: zones == null ? null : zones.length ? zones.join(", ") : "No FEMA map", sfha,
    wet: wet == null ? null : wet.length, wells: wells && wells.count != null ? wells.count : null, pipes: pipeN,
    panel: pan && pan[0] ? pan[0].attributes.FIRM_PAN + (pan[0].attributes.EFF_DATE ? " (" + new Date(pan[0].attributes.EFF_DATE).getUTCFullYear() + ")" : "") : null,
    water: water == null ? null : water.length ? [...new Set(water.map(x=>titleCase(x.attributes.UTILITY)))].join(", ") : "None mapped"};
}

const na = v => v == null ? `<span class="wait">not available</span>` : v;
function rowHtml(r, i){
  if(r.pending) return `<tr><td>${esc(r.raw)}</td><td colspan="${COLS.length-1}" class="wait">${r.pending}</td></tr>`;
  if(r.error) return `<tr><td>${esc(r.raw)}</td><td colspan="${COLS.length-1}" class="wait">${esc(r.error)}</td></tr>`;
  const flag = r.sfha || r.wet > 0 || r.wells > 0 || r.pipes > 0;
  return `<tr class="${flag ? "flag" : ""}"><td>${esc(r.label)}</td><td class="st">${na(r.county && esc(r.county))}</td><td>${na(r.acres && acTxt(r.acres))}</td><td>${na(r.owner && esc(r.owner))}</td>
    <td>${na(r.flood && `${esc(r.flood)}${r.sfha ? ` <span class="tag warn">floodplain</span>` : ""}`)}</td><td class="st">${na(r.panel && esc(r.panel))}</td><td>${na(r.wet == null ? null : r.wet ? r.wet + " mapped" : "None")}</td>
    <td>${na(r.wells == null ? null : r.wells ? r.wells + " within 500 ft" : "None")}</td><td>${na(r.pipes == null ? null : r.pipes ? r.pipes + " within 300 ft" : "None")}</td><td>${na(r.water && esc(r.water))}</td>
    <td class="st"><a href="../site-presets/?preset=lender&loc=${encodeURIComponent(r.raw)}">Details</a></td></tr>`;
}
function render(){
  $("#tbl").innerHTML = `<tr>${COLS.map(c=>`<th>${c}</th>`).join("")}</tr>` + rows.map(rowHtml).join("");
  const done = rows.filter(r=>!r.pending), flagged = done.filter(r=>!r.error && (r.sfha || r.wet > 0 || r.wells > 0 || r.pipes > 0)).length;
  setStatus($("#status"), done.length < rows.length ? `Screened ${done.length} of ${rows.length}…` : `${rows.length} ${rows.length === 1 ? "site" : "sites"} screened. ${flagged ? flagged + " flagged for a closer look." : "Nothing flagged."}`);
  if(done.length === rows.length) $("#status").classList.add("done");
}
function tableData(){ return [COLS.slice(0,-1)].concat(rows.filter(r=>!r.pending && !r.error).map(r=>[r.label, r.county||"", r.acres ? acTxt(r.acres) : "", r.owner||"", (r.flood||"") + (r.sfha ? " (floodplain)" : ""), r.panel||"", r.wet ?? "", r.wells ?? "", r.pipes ?? "", r.water||""])); }

$("#form").addEventListener("submit", async ev=>{
  ev.preventDefault(); const list = lines().slice(0, MAX); if(!list.length) return;
  $("#go").disabled = true; $("#out").hidden = false; rows = list.map(raw=>({raw, pending:"Waiting…"})); render();
  let next = 0;
  const worker = async ()=>{ while(next < list.length){ const i = next++; rows[i] = {raw:list[i], pending:"Reading public records…"}; render();
    try { rows[i] = await screenOne(list[i]); } catch(e){ rows[i] = {raw:list[i], error:e.message || "Couldn't find this site."}; } render(); } };
  await Promise.all([worker(), worker(), worker()]);
  $("#go").disabled = false;
  const note = `Multi-site screen: ${list.length} sites`;
  $("#close").innerHTML = `<div><h2>Ready to order the surveys?</h2><p>Send the list. We'll scope each site, flag what matters for the lender and title company, and give you one schedule. Your quote includes the scope and a delivery date.</p></div>
    <a class="btn btn-red" href="${quoteHref("alta", list.slice(0,3).join(" | "), note)}">Request an ALTA quote</a>`;
});
$("#copy").addEventListener("click", ()=>{ const t = tableData().map(r=>r.join("\t")).join("\n"); navigator.clipboard && navigator.clipboard.writeText(t); $("#copy").textContent = "Copied"; setTimeout(()=>$("#copy").textContent = "Copy table for a spreadsheet", 1400); });
$("#csv").addEventListener("click", ()=>{ const t = tableData().map(r=>r.map(v=>`"${String(v).replace(/"/g,'""')}"`).join(",")).join("\n");
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([t], {type:"text/csv"})); a.download = "site-screen.csv"; a.click(); setTimeout(()=>URL.revokeObjectURL(a.href), 2000); });
const q = new URLSearchParams(location.search).get("sites"); if(q){ $("#list").value = q.split("|").join("\n"); $("#list").dispatchEvent(new Event("input")); }

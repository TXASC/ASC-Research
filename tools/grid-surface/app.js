/* Grid and surface coordinates page */
shell();
const SAF = Object.fromEntries(window.ASC_SAF.map(([c, z, zn, f]) => [c.toLowerCase(), {county:c, code:z, zone:zn, saf:f}]));
let cur = null, raw = "";
const sel = $("#county");
window.ASC_SAF.forEach(([c])=> sel.append(new Option(c, c)));
const f2 = n => fmt(n, 2), f8 = n => n.toFixed(8);

function show(countyName, pt){
  const r = SAF[String(countyName||"").toLowerCase().replace(/\s+county$/,"")];
  if(!r) throw new Error("We couldn't match that county to the TxDOT factor table.");
  cur = {...r, pt}; sel.value = r.county; $("#out").hidden = false;
  const z = SPCS.ZONES[r.code];
  $("#zone").innerHTML = `<h3>${esc(r.county)} County</h3>
    <div class="grid g3" style="margin:8px 0">
      <div><span class="small muted">State Plane zone</span><div class="big" style="font-size:20px">Texas ${esc(z[0])}</div><span class="small">NAD83, zone ${r.code}, EPSG ${z[1]} (US ft)</span></div>
      <div><span class="small muted">TxDOT surface factor</span><div class="big coord" style="font-size:20px">${r.saf.toFixed(6)}<button class="copy" data-copy="${r.saf}">Copy</button></div><span class="small">Surface = grid × ${r.saf.toFixed(6)}</span></div>
      <div><span class="small muted">Grid from surface</span><div class="big coord" style="font-size:20px">${(1/r.saf).toFixed(8)}</div><span class="small">Grid = surface × this</span></div>
    </div>
    <p class="small muted" style="margin:0">TxDOT jobs use the county factor. City and private jobs often set their own, so check the plan's control notes for the factor your project uses.</p>
    <div class="src">TxDOT county surface adjustment factors (Right of Way manual table).</div>`;
  if(pt){ $("#have").value = "ll"; labels(); $("#c1").value = pt.lat.toFixed(7); $("#c2").value = pt.lng.toFixed(7); }
  convert(); dist();
  $("#close").innerHTML = `<h3>Need control on the ground?</h3><p class="small muted">We set project control tied to the coordinates your plans use, publish the factor on the control sheet, and stake to it. Your quote includes the scope and a delivery date.</p>
    <a class="btn btn-red" href="${quoteHref("construction", raw || r.county + " County, TX", `Grid/surface: ${r.county} County, zone ${r.code}, TxDOT factor ${r.saf}`)}">Request a construction quote</a>
    <p class="small" style="margin:10px 0 0">${raw ? `<a href="../cut-fill/?loc=${encodeURIComponent(raw)}">Estimate pad cut and fill here</a>` : ""}</p>`;
}
function labels(){
  const h = $("#have").value;
  $("#l1").textContent = h === "ll" ? "Latitude" : "Northing (ft)"; $("#l2").textContent = h === "ll" ? "Longitude" : "Easting (ft)";
}
function convert(){
  if(!cur) return; const h = $("#have").value, a = parseFloat(String($("#c1").value).replace(/,/g,"")), b = parseFloat(String($("#c2").value).replace(/,/g,""));
  if(!isFinite(a) || !isFinite(b)){ $("#res").innerHTML = ""; return; }
  let ll, g;
  try {
    if(h === "ll"){ ll = {lat:a, lng:b > 0 && b < 110 ? -b : b}; g = SPCS.toGrid(cur.code, ll.lat, ll.lng); }
    else { g = h === "grid" ? {n:a, e:b} : SPCS.toGridFromSurface({n:a, e:b}, cur.saf); ll = SPCS.toLatLng(cur.code, g.e, g.n); }
  } catch(_){ $("#res").innerHTML = ""; return; }
  const s = SPCS.toSurface(g, cur.saf), far = !inTexas(ll);
  $("#res").innerHTML = `<tr><th></th><th>Northing / Latitude</th><th>Easting / Longitude</th></tr>
    <tr><td>Lat-long (NAD83)</td><td>${ll.lat.toFixed(7)}</td><td>${ll.lng.toFixed(7)}</td></tr>
    <tr><td>Grid (State Plane)</td><td>${f2(g.n)}</td><td>${f2(g.e)}</td></tr>
    <tr><td>Surface (${cur.saf.toFixed(6)})</td><td>${f2(s.n)}</td><td>${f2(s.e)}</td></tr>
    ${far ? `<tr><td colspan="3" class="muted">That point lands outside Texas. Check the zone and the order of northing and easting.</td></tr>` : ""}`;
}
function dist(){
  if(!cur) return; const d = parseFloat(String($("#dist").value).replace(/,/g,""));
  if(!isFinite(d)){ $("#dres").textContent = ""; return; }
  const k = $("#dkind").value, o = k === "grid" ? d*cur.saf : d/cur.saf;
  $("#dres").textContent = `${f2(d)} ft ${k === "grid" ? "grid" : "surface"} = ${fmt(o, 3)} ft ${k === "grid" ? "surface" : "grid"} (difference ${fmt(Math.abs(o-d), 3)} ft)`;
}
$("#have").addEventListener("change", ()=>{ labels(); $("#c1").value = $("#c2").value = ""; convert(); });
["c1","c2"].forEach(id=>$("#"+id).addEventListener("input", convert));
$("#dist").addEventListener("input", dist); $("#dkind").addEventListener("change", dist);
sel.addEventListener("change", ()=>{ if(sel.value){ raw = ""; try { history.replaceState(null, "", "?county=" + encodeURIComponent(sel.value)); } catch(_){} show(sel.value, null); } });
document.addEventListener("click", e=>{ const b = e.target.closest("[data-copy]"); if(b){ navigator.clipboard && navigator.clipboard.writeText(b.dataset.copy); b.textContent = "Copied"; setTimeout(()=>b.textContent = "Copy", 1200); } });

wireLocator({form:$("#form"), input:$("#loc"), status:$("#status"), button:$("#go"), onSite: async (s, r)=>{
  raw = r; const c = await countyAt(s); if(!c) throw new Error("We couldn't find the county for that point."); show(c, s);
}});
const qc = new URLSearchParams(location.search).get("county"); if(qc && !new URLSearchParams(location.search).get("loc")) show(qc, null);

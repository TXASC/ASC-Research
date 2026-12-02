/* Site board: look a site up once, read every public source, sort the readings for the job. */
shell("hub");
const LENSES = {
  all:      {label:"Everything", checks:["record","flood","wetlands","soils","relief","power","pipelines","wells","water","city","projects","traffic","oz"], quote:["","Request a survey quote"], cta:"We already have this site loaded. Turn it into a signed and sealed survey."},
  lender:   {label:"Lender", checks:PRESETS.lender.checks.concat(["oz"]), quote:["alta","Request an ALTA quote"], cta:"Send the title commitment, and we address every Schedule B item on the survey."},
  engineer: {label:"Engineer", checks:PRESETS.engineer.checks, quote:["topo","Request a topo quote"], cta:"We already have this site loaded. Turn it into a topo your engineer can design on."},
  builder:  {label:"Builder", checks:PRESETS.contractor.checks, quote:["construction","Request a construction quote"], cta:"Bids run on current ground. We survey it as it is today and stake it."},
  platting: {label:"Platting", checks:["record","city","flood","wetlands","water","relief","projects"], quote:["platting","Start my plat"], cta:"We pull the recorded plats and deeds and confirm the plat type with the city or county."}
};
const NAME = {record:"How it's recorded", city:"City limits", flood:"Flood zone", wetlands:"Wetlands", relief:"Ground and lidar", soils:"Soils", power:"Power lines", water:"Water and sewer",
  wells:"Oil and gas wells", pipelines:"Pipelines", demographics:"Neighborhood", schools:"Schools", hospitals:"Hospitals", traffic:"Traffic", projects:"TxDOT work", oz:"Opportunity Zone"};
const SHEETS = {
  lidar:  {title:"Public lidar in 3D", src:"../lidar-check/", label:"See it in 3D"},
  pad:    {title:"Pad cut and fill", src:"../cut-fill/", label:"Draw a pad"},
  plat:   {title:"Platted lot or acreage?", src:"../plat-check/", label:"Plat check"},
  grid:   {title:"Grid and surface", src:"../grid-surface/", label:"Grid factor"},
  title:  {title:"Title commitment", src:"../title-commitment/", label:"Title commitment", noLoc:true},
  sites:  {title:"Screen a list of sites", src:"../multi-site/", label:"Add more sites", noLoc:true}
};
const ACTS = {all:["lidar","pad","plat","sites"], lender:["title","plat","lidar","sites"], engineer:["lidar","pad","grid","plat"], builder:["pad","lidar","grid","sites"], platting:["plat","lidar","title","grid"]};

const qp = new URLSearchParams(location.search);
let lens = qp.get("lens"); try { lens = lens || localStorage.getItem("ascLens"); } catch(_){}
if(!LENSES[lens]) lens = "all";
let site = null, ready = false, results = {}, pending = {}, token = 0, open = new Set();
const $lens = $("#lens");
$lens.innerHTML = Object.entries(LENSES).map(([k,v])=>`<button type="button" role="tab" data-k="${k}">${v.label}</button>`).join("");
function paintLens(){ $lens.querySelectorAll("button").forEach(b=>b.setAttribute("aria-selected", b.dataset.k === lens)); }
paintLens();
$lens.addEventListener("click", e=>{ const b = e.target.closest("button"); if(!b || b.dataset.k === lens) return; lens = b.dataset.k; paintLens();
  try { localStorage.setItem("ascLens", lens); } catch(_){}
  const u = new URLSearchParams(location.search); u.set("lens", lens); try { history.replaceState(null, "", "?" + u); } catch(_){}
  if(site){ render(); if(ready) readAll(); } });

// what a check's card says, cut down to one line for the list
function brief(html){
  const d = document.createElement("div"); d.innerHTML = html;
  const big = d.querySelector(".big"), bigT = big ? big.textContent.trim() : "";
  let sub = ""; for(const n of d.querySelectorAll(".tag, p, li")){ const t = n.textContent.trim(); if(t && t !== bigT){ sub = t; break; } }
  return {big:bigT || sub, sub: bigT ? sub : ""};
}
function order(ids){ const rank = id => !(id in results) ? 2 : results[id].flag === "look" ? 0 : results[id].flag === "ok" ? 1 : results[id].err ? 3 : 1.5;
  return ids.map((id,i)=>[id,i]).sort((a,b)=>rank(a[0])-rank(b[0]) || a[1]-b[1]).map(x=>x[0]); }
function render(){
  const L = LENSES[lens], ids = L.checks.filter(id=>CHECKS[id]);
  const look = ids.filter(id=>results[id] && results[id].flag === "look").length, ok = ids.filter(id=>results[id] && results[id].flag === "ok").length, note = ids.filter(id=>results[id] && !results[id].err && !results[id].flag).length, wait = ids.filter(id=>!(id in results)).length;
  $("#cnt").innerHTML = `<span class="w"><b>${look}</b>to look at</span><span class="g"><b>${ok}</b>clear</span>${note ? `<span><b>${note}</b>${note === 1 ? "reading" : "readings"}</span>` : ""}${wait ? `<span><b>${wait}</b>still reading</span>` : ""}`;
  $("#rows").innerHTML = `<div class="bd-rh"><span>Status</span><span>Check</span><span>Reading</span><span></span></div>` + order(ids).map(id=>{
    const r = results[id], st = !r ? ["", "…"] : r.err ? ["", "None"] : r.flag === "look" ? ["look", "Look"] : r.flag === "ok" ? ["ok", "Clear"] : ["", "Info"];
    const b = r && !r.err ? brief(r.html) : {big: r ? "Not available right now" : "Reading…", sub: r ? "The public service didn't answer" : ""};
    return `<div class="bd-row${open.has(id) ? " open" : ""}" role="listitem" data-id="${id}"><button class="bd-r" type="button" aria-expanded="${open.has(id)}"><span class="bd-st ${st[0]}">${st[1]}</span><span class="bd-k">${NAME[id] || CHECKS[id].title}</span><span class="bd-v"><b>${esc(b.big)}</b>${b.sub ? `<small>${esc(b.sub)}</small>` : ""}</span><span class="bd-ch" aria-hidden="true">›</span></button>
      ${r && !r.err ? `<div class="bd-det">${r.html}${r.src ? `<div class="src">${r.src}</div>` : ""}</div>` : ""}</div>`; }).join("");
  $("#acts").innerHTML = ACTS[lens].map(k=>`<button type="button" data-sheet="${k}">${SHEETS[k].label}</button>`).join("");
  $("#ctaText").textContent = L.cta;
  $("#cta").textContent = L.quote[1]; $("#cta").href = quoteHref(L.quote[0], site && site.raw, `Free tools site lookup (${L.label})`);
}
$("#rows").addEventListener("click", e=>{ const b = e.target.closest(".bd-r"); if(!b) return; const row = b.parentElement, id = row.dataset.id;
  open.has(id) ? open.delete(id) : open.add(id); row.classList.toggle("open"); b.setAttribute("aria-expanded", open.has(id)); });

async function readAll(){
  const my = token, layers = [], legend = [];
  const need = LENSES[lens].checks.filter(id=>CHECKS[id] && !(id in results) && !pending[id]);
  await Promise.all(need.map(async id=>{ pending[id] = true;
    try { const r = await Promise.race([CHECKS[id].run(site), sleep(30000).then(()=>{ throw new Error("timeout"); })]);
      if(my !== token) return; results[id] = r; }
    catch(e){ if(my !== token) return; console.warn(id, e); results[id] = {err:true}; }
    finally { if(my === token){ delete pending[id]; render(); } } }));
  if(my !== token) return;
  for(const r of Object.values(results)){ if(r.layers) layers.push(...r.layers); if(r.legend) legend.push(...r.legend); }
  if(layers.length) siteMap($("#map"), site, site.parcel ? site.parcel.rings : null, layers, legend.filter((l,i,a)=>a.findIndex(x=>x.label === l.label) === i));
  setStatus($("#status"), "");
}

wireLocator({form:$("#form"), input:$("#loc"), status:$("#status"), button:$("#go"), onSite: async (s, raw)=>{
  token++; ready = false; results = {}; pending = {}; open.clear(); site = s; site.raw = raw;
  $("#out").hidden = false; $("#title").textContent = s.label || raw; $("#where").textContent = "Finding the parcel…"; render();
  siteMap($("#map"), site, null);
  const [parcel, city] = await Promise.all([parcelAt(s).catch(()=>null), cityOrUnknown(s)]);
  site.parcel = parcel; site.city = city; site.county = (parcel && parcel.county) || await countyAt(s).catch(()=>null);
  if(parcel) siteMap($("#map"), site, parcel.rings);
  $("#title").textContent = parcel && parcel.situs || s.label || raw;
  $("#where").textContent = [city ? (/^city of/i.test(city) ? city : "City of " + city) : city === undefined ? null : "Outside city limits", site.county ? site.county + " County" : null,
    parcel && (parcel.mapAcres || parcel.legalAcres) ? acTxt(parcel.mapAcres || parcel.legalAcres) + " ac" : null].filter(Boolean).join(", ");
  document.title = ($("#title").textContent || "Site") + " | Adams Surveying Company";
  try { const rec = JSON.parse(localStorage.getItem("ascRecent") || "[]").filter(x=>x.loc !== raw); rec.unshift({loc:raw, label:$("#title").textContent, where:$("#where").textContent}); localStorage.setItem("ascRecent", JSON.stringify(rec.slice(0, 6))); } catch(_){}
  setStatus($("#status"), "Reading public records…");
  ready = true; render(); await readAll();
  const sh = new URLSearchParams(location.search).get("sheet"); if(sh && SHEETS[sh]) openSheet(sh);
}});

// side panels: each tool opens over the board with the site already loaded
let lastFocus = null;
function openSheet(k){
  const S = SHEETS[k]; lastFocus = document.activeElement;
  $("#sheetTitle").textContent = S.title;
  const u = new URLSearchParams(); u.set("embed", "1"); if(site && !S.noLoc) u.set("loc", site.raw);
  $("#sheetFrame").src = S.src + "?" + u;
  $("#scrim").hidden = false; $("#sheet").classList.add("on"); $("#sheet").setAttribute("aria-hidden", "false"); $("#sheetX").focus();
}
function closeSheet(){ $("#sheet").classList.remove("on"); $("#sheet").setAttribute("aria-hidden", "true"); $("#scrim").hidden = true; if(lastFocus) lastFocus.focus(); }
$("#acts").addEventListener("click", e=>{ const b = e.target.closest("[data-sheet]"); if(b) openSheet(b.dataset.sheet); });
$("#sheetX").addEventListener("click", closeSheet); $("#scrim").addEventListener("click", closeSheet);
document.addEventListener("keydown", e=>{
  if(e.key === "Escape" && $("#sheet").classList.contains("on")) closeSheet();
  if(e.key === "/" && !/input|textarea/i.test(document.activeElement.tagName)){ e.preventDefault(); $("#loc").focus(); $("#loc").select(); }
});
if(!qp.get("loc")){ $("#loc").focus(); }

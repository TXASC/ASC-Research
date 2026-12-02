/* Platted lot check. Reports what the record shows and what it usually means. It never says a lot is a
   legal building site or that it can be split: that is the city's call. */
shell();
const PL = window.Planner;
const DALLAS_PLATS = "https://services2.arcgis.com/rwnOSbfKSwyTBcwN/ArcGIS/rest/services/Plats/FeatureServer/4";
let goal = new URLSearchParams(location.search).get("goal") || "unsure", cur = null;

$("#goal").innerHTML = `<span class="small" style="color:#9aabb9;align-self:center;margin-right:4px">I want to:</span>` +
  PL.GOALS.map(g=>`<button class="chip" type="button" data-g="${g.id}" aria-pressed="${g.id===goal}">${g.short}</button>`).join("");
$("#goal").addEventListener("click", e=>{ const b = e.target.closest("[data-g]"); if(!b) return; goal = b.dataset.g;
  $("#goal").querySelectorAll("[data-g]").forEach(x=>x.setAttribute("aria-pressed", x===b)); if(cur) render(cur); });

function parseLegal(s){
  const t = String(s||"").toUpperCase().replace(/\s+/g," ");
  const lot = (t.match(/\b(?:LOTS?|LTS?)\s+([0-9A-Z]+(?:\s*(?:-|&|AND|,)\s*[0-9A-Z]+)*)/)||[])[1];
  const block = (t.match(/\b(?:BLK|BLOCK)\s+([0-9A-Z/-]+)/)||[])[1];
  const add = (t.match(/([A-Z0-9 .'&-]{3,60}?)\s+(?:ADDN|ADDITION|SUBD|SUBDIVISION|ESTATES|ESTS|PH(?:ASE)?\s+\w+)\b/)||[])[1];
  const abs = (t.match(/\b(?:ABST|ABS|A)[\s-]*(\d{1,5})\b/)||[])[1];
  const svy = (t.match(/([A-Z .']{3,40}?)\s+(?:SURVEY|SURV|SUR|SVY)\b/)||[])[1];
  return {lot, block, add:add && add.replace(/^(LOTS?|LT|BLK|BLOCK)\s+\S+\s*/,"").trim(), abs, svy:svy && svy.trim()};
}
async function dallasPlat(site){
  const f = await arcQuery(DALLAS_PLATS, ptGeom(site), {outFields:"NAME,LOT_NO,BASEBLOCK,STATUS,DOCUMENT_NUMBER", resultRecordCount:5}, 8000);
  const rows = f.map(x=>x.attributes).filter(a=>a.NAME && ![5,6].includes(+a.STATUS)); rows.sort((m,n)=>(+n.STATUS===2)-(+m.STATUS===2)); return rows[0] || null;
}

wireLocator({form:$("#form"), input:$("#loc"), status:$("#status"), button:$("#go"), onSite: async (site, raw)=>{
  const [parcel, city] = await Promise.all([parcelAt(site).catch(()=>null), cityOrUnknown(site)]);
  const county = (parcel && parcel.county) || await countyAt(site).catch(()=>null);
  let dp = null; if(county && /dallas/i.test(county) && city === "Dallas") dp = await dallasPlat(site).catch(()=>null);
  cur = {site, raw, parcel, city, county, dp}; render(cur);
}});

function render({site, raw, parcel, city, county, dp}){
  const legal = parcel && parcel.legal, kind = PL.plattedFromLegal(legal), L = parseLegal(legal);
  siteMap($("#map"), site, parcel ? parcel.rings : null);
  const recorded = kind === "platted"
    ? `<div class="big">Platted lot</div><p>The appraisal record describes it by lot${L.block ? " and block" : ""}${L.add ? " in <b>" + esc(titleCase(L.add)) + "</b>" : ""}, which means a plat for it is already on record.</p>`
    : kind === "acreage"
    ? `<div class="big">Acreage tract</div><p>The appraisal record describes it by ${L.abs ? "abstract" : "survey"}${L.svy ? " in the <b>" + esc(titleCase(L.svy)) + " Survey</b>" : ""}${L.abs ? ", Abstract " + esc(L.abs) : ""}, not as a lot on a recorded plat.</p>`
    : `<div class="big">Not clear from the record</div><p>The legal description doesn't say lot or abstract plainly. Recorded deeds and plats settle it.</p>`;
  const cards = [];
  cards.push(card("How it's recorded", recorded + (legal ? `<div class="legal">${esc(legal)}</div>` : "") +
    (parcel ? `<p class="small muted" style="margin:0">${[parcel.owner && "Owner of record: " + esc(titleCase(parcel.owner)), parcel.legalAcres && "Legal area " + acTxt(parcel.legalAcres) + " ac", parcel.mapAcres && "Mapped about " + acTxt(parcel.mapAcres) + " ac"].filter(Boolean).join(" · ")}</p>` : ""),
    `${parcel ? esc(titleCase(parcel.county || "")) + " County appraisal roll" + (parcel.legalFrom ? " (" + parcel.legalFrom + ")" : "") + ", via TxGIO statewide parcels" : "No parcel found at this point in the statewide parcel map"}`));
  cards.push(card("Who reviews a plat here", city === undefined
    ? `<div class="big">Not checked</div><p>The city boundary map didn't answer just now. Try again in a minute, or send the request and we'll confirm who reviews the plat.</p>`
    : city
    ? `<div class="big">City of ${esc(city)}</div><p>The site is inside mapped city limits, so the city reviews and approves plats here.</p>`
    : `<div class="big">${esc(county || "The county")}${county ? " County" : ""}</div><p>The site is outside mapped city limits. The county reviews plats here, and a nearby city may also review them if the site is in its extraterritorial jurisdiction.</p>`,
    `TxGIO Texas city boundaries${county ? ` · <a href="https://www.txasc.com/platting#county-${county.toLowerCase().replace(/[^a-z]+/g,"-")}">${esc(county)} County on our platting map</a>` : ""}`));
  if(dp) cards.push(card("City of Dallas plat record", `<p>${esc(titleCase(dp.NAME))}${dp.BASEBLOCK ? ", block " + esc(dp.BASEBLOCK) : ""}${dp.LOT_NO ? ", lot " + esc(dp.LOT_NO) : ""}${dp.DOCUMENT_NUMBER ? `<br><span class="ref" style="font-family:var(--mono);font-size:13px">Doc. ${esc(dp.DOCUMENT_NUMBER)}</span>` : ""}</p>`, "City of Dallas plat parcels layer, which the city lists as reference only"));
  const pt = PL.platType(goal, kind);
  cards.push(card("What usually comes next", `<div class="big">${esc(pt.name)}</div><p>${esc(pt.why)}</p><p class="small muted" style="margin:0">The city or county decides the plat type and whether a lot can be built on. We confirm it from the recorded plats and deeds before you file.</p>`, "Texas Local Government Code chapters 212 and 232"));
  $("#cards").innerHTML = cards.join("");

  const tier = city === "Dallas" ? 1 : city || city === undefined ? 2 : 3, list = PL.paperwork(goal, kind, tier);
  const mine = list.filter(x=>x.who === "you"), ours = list.filter(x=>x.who !== "you");
  $("#gather").innerHTML = `<h3>What to gather</h3><p class="small muted">Mark what you already have. Missing owner signatures and lender sign-offs are the most common reason plats stall, so it helps to start them early.</p>
    <div class="who">From you</div><div class="gather">${mine.map(x=>`<div class="g" data-id="${x.id}"><div>${esc(x.label)}<small>${esc(x.note)}</small></div>
      <div class="seg" role="group" aria-label="${esc(x.label)}">${[["have","Have it"],["help","Need help"]].concat(x.pull?[["pull","You pull it"]]:[]).map(([v,l])=>`<button type="button" data-v="${v}" aria-pressed="false">${l}</button>`).join("")}</div></div>`).join("")}</div>
    <div class="who">From us and the city</div><ul class="list">${ours.map(x=>`<li><b>${esc(x.label)}.</b> <span class="muted">${esc(x.note)}</span></li>`).join("")}</ul>`;
  $("#gather").querySelectorAll(".seg").forEach(s=>s.addEventListener("click", e=>{ const b = e.target.closest("button"); if(!b) return;
    s.querySelectorAll("button").forEach(x=>x.setAttribute("aria-pressed", x===b && x.getAttribute("aria-pressed")!=="true")); updateQuote(); }));

  function updateQuote(){
    const marks = [...$("#gather").querySelectorAll(".g")].map(g=>{ const on = g.querySelector('[aria-pressed="true"]'); return on ? `${g.dataset.id}:${on.dataset.v}` : null; }).filter(Boolean);
    const note = [`Goal: ${(PL.GOALS.find(g=>g.id===goal)||{}).short}`, `Record: ${kind}`, city === undefined ? "City limits not checked" : city ? "City of " + city : county ? county + " County (outside city limits)" : null, marks.length ? "Have: " + marks.join(", ") : null].filter(Boolean).join("; ");
    $("#start").href = quoteHref("platting", raw, note);
  }
  $("#next").innerHTML = `<h3>Start your plat</h3><p class="small muted">Send the address and what you want to do. We pull the recorded plats and deeds, confirm the plat type with the city or county, and your quote includes the scope and a delivery date.</p>
    <a class="btn btn-red" id="start" href="#">Start my plat</a>
    <p class="small" style="margin:12px 0 0"><a href="https://www.txasc.com/platting#city-guides">How platting works in each Texas region</a></p>`;
  updateQuote();
  $("#out").hidden = false;
}

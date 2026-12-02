/* Hub: pick your work, see what the result looks like, enter the site once. */
(function(){
  const IMG = "img/previews/";
  const specTitle = big => big ? `<div class="spec">
    <div class="r"><span class="n">10(a)</span><span>Electric easement to the utility company<br><code>Vol. 4521, Pg. 233</code> <span class="mut">· shown on the survey</span></span></div>
    <div class="r"><span class="n">10(b)</span><span>15 ft utility easement per plat<br><code>Vol. 2004, Pg. 118</code> <span class="mut">· shown on the survey</span></span></div>
    <div class="r"><span class="n">10(c)</span><span>25 ft building line per plat<br><code>Vol. 2004, Pg. 118</code> <span class="mut">· shown on the survey</span></span></div>
    <div class="r"><span class="n">10(e)</span><span>Minerals reserved<br><code>Vol. 1102, Pg. 45</code> <span class="mut">· not a survey matter</span></span></div></div>`
    : `<div class="spec"><div class="r"><span class="n">10(a)</span><span>Electric easement<br><code>Vol. 4521, Pg. 233</code></span></div><div class="r"><span class="n">10(b)</span><span>Utility easement<br><code>Vol. 2004, Pg. 118</code></span></div></div>`;
  const specGrid = `<div class="spec"><div class="mut">Dallas County</div><div class="big">Texas North Central</div><div class="mut">Zone 4202 · US survey feet</div>
    <div class="r" style="margin-top:8px;grid-template-columns:1fr auto"><span>TxDOT surface factor</span><b>1.000137</b></div></div>`;
  const specList = `<div class="spec"><table><tr><th>Site</th><th>Flood</th><th>Lines</th></tr>
    <tr><td>Site 1</td><td>X</td><td>None</td></tr><tr><td>Site 2</td><td class="look">AE</td><td class="look">2</td></tr>
    <tr><td>Site 3</td><td>X</td><td>None</td></tr></table></div>`;
  const T = {
    lender:   {href:"site-presets/?preset=lender", name:"Lender and title check", img:"lender.jpg", alt:"Aerial of a downtown Dallas block with the appraisal parcel outlined in red",
               call:[["tl","look","TxDOT work along the frontage","Flagged for a closer look"]],
               get:["Owner of record and legal description","Flood zone and FIRM panel","Pipelines, wells and power lines near the tract","Planned TxDOT work along the frontage"], line:"The record, flood zone, pipelines, wells and road work your lender will ask about."},
    title:    {href:"title-commitment/", name:"Organize your title commitment", spec:specTitle, file:true,
               get:["Every Schedule B item, numbered","Its recording reference","Whether the survey shows it"], line:"Drop in the PDF. Every Schedule B item and whether the survey shows it."},
    multi:    {href:"multi-site/", name:"Screen a list of sites", spec:()=>specList, get:["Up to 25 sites at once","Flood zone, wetlands, wells, pipelines","Copy to a spreadsheet"], line:"Paste up to 25 addresses and get one table of what needs a closer look.", list:true},
    engineer: {href:"site-presets/?preset=engineer", name:"Design base check", img:"engineer.jpg", alt:"Aerial of a 23-acre tract outlined in red, with a transmission line marked nearby",
               call:[["tl","look","Soils drain very slowly","Hydrologic group D"],["br","ok","Outside the mapped floodplain","Zone X, FIRM panel listed"]],
               get:["Flood zone, wetlands and soils","Ground relief from public lidar","Power lines, wells and pipelines","Water and sewer providers"], line:"Floodplain, wetlands, soils, relief and utilities for the site."},
    lidar:    {href:"lidar-check/", name:"Is the public lidar good enough?", img:"lidar.jpg", alt:"3D view of public lidar for a tract, outlined in red",
               call:[["bl","look","Public lidar flown 2019","Older than five years"]],
               get:["The ground in 3D","When it was flown and how detailed","Side by side with today's aerial"], line:"See the public lidar in 3D and how old it is."},
    grid:     {href:"grid-surface/", name:"Texas grid to surface", spec:()=>specGrid, get:["State Plane zone for the county","TxDOT surface factor","Coordinate and distance converter"], line:"Zone, TxDOT surface factor and a converter for any county."},
    investor: {href:"site-presets/?preset=investor", name:"Investor check", img:"lender.jpg", alt:"Aerial of a downtown Dallas block with the appraisal parcel outlined in red",
               call:[["tl","look","Planned TxDOT work nearby","Shown with the project limits"]],
               get:["The record, city and flood zone","Neighborhood census figures","Traffic counts and planned road work","Opportunity Zone status"], line:"The record, neighborhood, traffic, road work and Opportunity Zone status."},
    cutfill:  {href:"cut-fill/", name:"Pad cut and fill estimate", img:"cutfill.jpg", alt:"Building pad drawn on an aerial, shaded red where it cuts and blue where it fills",
               call:[["br","ok","About 1,000 CY cut, 650 CY fill","At the balance grade, from public lidar"]],
               get:["Draw the pad on the aerial","Set a finished grade or let it balance","Rough cut and fill in cubic yards"], line:"Draw a pad and get rough cut and fill from public lidar."},
    contractor:{href:"site-presets/?preset=contractor", name:"Contractor check", img:"engineer.jpg", alt:"Aerial of a tract outlined in red", call:[],
               get:["Ground relief and soils","Lines on and near the site","Traffic and planned road work"], line:"Relief, soils, lines on the site, traffic and planned road work."},
    plat:     {href:"plat-check/", name:"Platted lot or acreage tract?", img:"engineer.jpg", alt:"Aerial of a platted tract outlined in red",
               call:[["tl","ok","Platted lot","Lot 1, Block A on the appraisal roll"],["br","ok","The city reviews plats here","Inside mapped city limits"]],
               get:["How the property is recorded today","Who reviews plats there","What to gather before you file"], line:"How it's recorded, who reviews plats there, and what comes next."}
  };
  const ROLES = [
    {k:"lend", label:"Buying or lending", main:"lender", also:["title","multi"]},
    {k:"design", label:"Designing a site", main:"engineer", also:["lidar","grid"]},
    {k:"build", label:"Building it", main:"cutfill", also:["contractor","grid"]},
    {k:"plat", label:"Platting land", main:"plat", also:["title","lidar"]},
    {k:"invest", label:"Investing", main:"investor", also:["multi","plat"]}
  ];
  const shot = (t, big) => t.img
    ? `<img src="${IMG}${t.img}" alt="${t.alt}" loading="${big ? "eager" : "lazy"}" width="640" height="400">${big ? t.call.map(([pos, cls, a, b])=>`<div class="call ${pos} ${cls}">${a}<small>${b}</small></div>`).join("") : ""}`
    : t.spec(big) + (big ? `<span class="ex">Example</span>` : "");
  const qp = new URLSearchParams(location.search);
  let cur = qp.get("role"); try { cur = cur || localStorage.getItem("ascToolRole"); } catch(_){}
  if(!ROLES.some(r=>r.k === cur)) cur = "lend";
  const roles = document.getElementById("roles"), pick = document.getElementById("pick");
  roles.innerHTML = ROLES.map(r=>`<button type="button" role="tab" id="tab-${r.k}" data-k="${r.k}" aria-controls="pick">${r.label}</button>`).join("");
  function render(k){
    cur = k; const R = ROLES.find(r=>r.k === k), t = T[R.main];
    roles.querySelectorAll("button").forEach(b=>{ const on = b.dataset.k === k; b.setAttribute("aria-selected", on); b.tabIndex = on ? 0 : -1; });
    const form = t.file
      ? `<a class="btn btn-red" href="${t.href}">Drop in your commitment</a>`
      : t.list ? `<a class="btn btn-red" href="${t.href}">Paste your list</a>`
      : `<form id="hubLoc"><input name="loc" autocomplete="off" placeholder="Address, coordinates or a map link" aria-label="Site location"><button class="btn btn-red" type="submit">Check my site</button></form>`;
    pick.innerHTML = `<div class="feature" role="tabpanel" aria-labelledby="tab-${k}">
        <figure class="shot">${shot(t, true)}</figure>
        <div><h2>${t.name}</h2><p class="muted" style="margin:0">${t.line}</p>
          <ul class="get">${t.get.map(g=>`<li>${g}</li>`).join("")}</ul>${form}
          <p class="alt">Free. Public records only. Nothing you enter is saved.</p></div></div>
      <div class="also">${R.also.map(a=>{ const x = T[a]; return `<a href="${x.href}"><div class="mini">${shot(x, false)}</div><div><h3>${x.name}</h3><p>${x.line}</p></div></a>`; }).join("")}</div>`;
    const f = document.getElementById("hubLoc");
    if(f) f.addEventListener("submit", e=>{ e.preventDefault(); const v = f.loc.value.trim(); if(!v){ f.loc.focus(); return; }
      location.href = t.href + (t.href.includes("?") ? "&" : "?") + "loc=" + encodeURIComponent(v); });
    try { localStorage.setItem("ascToolRole", k); } catch(_){}
  }
  roles.addEventListener("click", e=>{ const b = e.target.closest("button"); if(b) render(b.dataset.k); });
  roles.addEventListener("keydown", e=>{ if(!/Arrow(Left|Right)/.test(e.key)) return; const i = ROLES.findIndex(r=>r.k === cur), n = ROLES[(i + (e.key === "ArrowRight" ? 1 : ROLES.length - 1)) % ROLES.length].k; render(n); document.getElementById("tab-" + n).focus(); });
  render(cur);
})();

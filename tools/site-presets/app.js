/* Site Screen presets page */
shell();
let preset = new URLSearchParams(location.search).get("preset"); if(!PRESETS[preset]) preset = "engineer";
let current = null;
function paintChips(){
  $("#chips").innerHTML = Object.entries(PRESETS).map(([k,v])=>`<button class="chip" type="button" data-p="${k}" aria-pressed="${k===preset}">${v.short}<small>${v.label}</small></button>`).join("");
  setHero(preset === "contractor" ? HERO.crane : /lender|investor/.test(preset) ? HERO.apt : HERO.hill); const P = PRESETS[preset]; $("#h1").textContent = P.h1; $("#lede").textContent = P.lede; document.title = P.h1 + " | Adams Surveying Company";
}
paintChips();
$("#chips").addEventListener("click", e=>{ const b = e.target.closest("[data-p]"); if(!b) return; preset = b.dataset.p; paintChips();
  const u = new URLSearchParams(location.search); u.set("preset", preset); try { history.replaceState(null, "", "?" + u); } catch(_){}
  if(current) run(current); });

const go = wireLocator({form:$("#form"), input:$("#loc"), status:$("#status"), button:$("#go"), onSite: async (site, raw)=>{
  site.raw = raw;
  const [parcel, city] = await Promise.all([parcelAt(site).catch(()=>null), cityOrUnknown(site)]);
  site.parcel = parcel; site.city = city; site.county = (parcel && parcel.county) || await countyAt(site).catch(()=>null);
  current = site; run(site);
}});
// keep ?preset= when the locator rewrites the address bar
const _rs = history.replaceState.bind(history);
history.replaceState = (a, b, u) => { if(typeof u === "string" && u.startsWith("?") && !/preset=/.test(u)) u = u.replace("?", `?preset=${preset}&`); return _rs(a, b, u); };

async function run(site){
  const P = PRESETS[preset], token = {}; run.token = token;
  $("#out").hidden = false;
  $("#site").innerHTML = `<h3>${esc(site.parcel && site.parcel.situs || site.label)}</h3><p class="small muted" style="margin:0">${[site.city ? "City of " + esc(site.city) : site.city === undefined ? null : "Outside city limits", site.county && esc(site.county) + " County", site.parcel && site.parcel.mapAcres && "about " + acTxt(site.parcel.mapAcres) + " acres"].filter(Boolean).join(" · ")}</p>
    <p class="small" style="margin:10px 0 0"><a href="${screenHref(site.raw)}">Open the full Site Screen sheet</a></p>`;
  $("#close").innerHTML = `<h3>${P.close.h}</h3><p class="small muted">${P.close.p}</p><div class="grid" style="gap:8px"><a class="btn btn-red" href="${quoteHref(P.close.type, site.raw, P.h1 + " run on the free tools page")}">${P.close.btn}</a>${P.close.extra || ""}</div>`;
  $("#cards").innerHTML = P.checks.map(id=>`<div class="card loading" id="c-${id}"><h3>${CHECKS[id].title}</h3><div class="big"></div><p class="small muted">Reading…</p></div>`).join("");
  siteMap($("#map"), site, site.parcel ? site.parcel.rings : null);
  const layers = [], legend = [], flags = {};
  const glance = ()=>{ const looks = P.checks.filter(id=>flags[id] === "look").length, done = P.checks.filter(id=>id in flags).length;
    $("#glance").innerHTML = `<b>${done < P.checks.length ? "Reading" : looks ? looks + (looks === 1 ? " item" : " items") + " worth a look" : "Nothing flagged"}</b>` +
      P.checks.map(id=>`<span class="${id in flags ? flags[id] || "" : "wait"}"><i></i><a href="#c-${id}">${SHORT[id] || CHECKS[id].title}</a></span>`).join(""); };
  glance();
  await Promise.all(P.checks.map(async id=>{
    const node = $("#c-" + id);
    try {
      const r = await Promise.race([CHECKS[id].run(site), sleep(30000).then(()=>{ throw new Error("timeout"); })]);
      if(run.token !== token) return;
      node.outerHTML = card(CHECKS[id].title, r.html, r.src, r.flag ? "flag-" + r.flag : "").replace('class="card ', `id="c-${id}" class="card `);
      flags[id] = r.flag || null; glance();
      if(r.layers) layers.push(...r.layers); if(r.legend) legend.push(...r.legend);
    } catch(e){ console.warn(id, e); if(run.token !== token) return;
      flags[id] = null; glance();
      node.outerHTML = card(CHECKS[id].title, `<p class="muted">Not available right now. The public service didn't answer; try again in a minute.</p>`).replace('class="card ', `id="c-${id}" class="card `); }
  }));
  if(run.token === token && layers.length) siteMap($("#map"), site, site.parcel ? site.parcel.rings : null, layers, legend);
}

/* Title commitment organizer page. The PDF is read with pdf.js in the browser; nothing is uploaded. */
shell();
const O = window.ASCOrganizer;
if(window.pdfjsLib) pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
const drop = $("#drop"), file = $("#file"), status = $("#status");
let last = null;

async function textOf(f){
  const pdf = await pdfjsLib.getDocument({data: await f.arrayBuffer()}).promise, items = [];
  for(let i=1;i<=pdf.numPages;i++){
    const tc = await (await pdf.getPage(i)).getTextContent();
    for(const it of tc.items) items.push({str:it.str, x:it.transform[4], y:it.transform[5], page:i});
  }
  return {lines:O.linesFromItems(items), pages:pdf.numPages};
}
async function readFiles(list){
  const files = [...list].filter(f=>/pdf$/i.test(f.type) || /\.pdf$/i.test(f.name));
  if(!files.length){ setStatus(status, "Choose a PDF file.", true); return; }
  setStatus(status, `Reading ${files.length === 1 ? files[0].name : files.length + " files"}…`);
  try {
    let all = [], pages = 0;
    for(const f of files){ const t = await textOf(f); all = all.concat(t.lines); pages += t.pages; }
    if(all.join("").replace(/\s/g,"").length < pages*40){
      setStatus(status, "This PDF looks like a scanned image, so its text can't be read here. Send it with your quote request and we'll read it for you.", true);
      $("#out").hidden = true; return;
    }
    show(O.organize(all.join("\n")), files.map(f=>f.name));
  } catch(e){ console.error(e); setStatus(status, "That file couldn't be read. Try another copy, or paste the Schedule B text below.", true); }
}
drop.addEventListener("click", e=>{ if(e.target !== file) file.click(); });
drop.addEventListener("keydown", e=>{ if(e.key === "Enter" || e.key === " "){ e.preventDefault(); file.click(); } });
file.addEventListener("change", ()=>readFiles(file.files));
["dragenter","dragover"].forEach(t=>drop.addEventListener(t, e=>{ e.preventDefault(); drop.classList.add("over"); }));
["dragleave","drop"].forEach(t=>drop.addEventListener(t, e=>{ e.preventDefault(); drop.classList.remove("over"); }));
drop.addEventListener("drop", e=>readFiles(e.dataTransfer.files));
$("#pasteGo").addEventListener("click", ()=>{ const t = $("#pasted").value; if(!t.trim()) return;
  show(O.organize(/SCHEDULE\s+B/i.test(t) ? t : "SCHEDULE B\n" + t), ["pasted text"]); });

function show(r, names){
  last = r;
  if(!r.items.length){
    setStatus(status, r.foundScheduleB ? "Schedule B was found, but its items couldn't be separated. Send the file with your quote request and we'll read it." : "No Schedule B was found in this file. Is it the title commitment? You can add the commitment and the lender letter together.", true);
    $("#out").hidden = !r.tableA.length; if(!r.tableA.length) return;
  } else setStatus(status, "");
  const f = r.facts;
  $("#facts").innerHTML = [["GF number", f.gf], ["Effective date", f.effective], ["County", f.county], ["Title company", f.insurer]]
    .filter(x=>x[1]).map(([k,v])=>`<div class="card"><div class="k">${k}</div><div class="v">${esc(v)}</div></div>`).join("");
  const shown = r.groups.filter(g=>g.shown).reduce((n,g)=>n+g.items.length,0);
  $("#summary").innerHTML = `<h3>${r.items.length} Schedule B items</h3>
    <ul class="list"><li><b>${shown}</b> are the kind a survey locates and draws</li><li><b>${r.refCount}</b> recording references to pull</li>${r.tableA.length ? `<li><b>${r.tableA.length}</b> Table A items named</li>` : ""}</ul>
    <p class="small muted" style="margin:8px 0 0">Read from ${esc(names.join(", "))}. This list sorts the commitment; your title company and attorney advise on what each item means.</p>`;
  $("#groups").innerHTML = r.groups.map(g=>`<div class="card grp">
      <div class="grp-h"><h3>${g.label}</h3><span class="muted" style="font-size:14px">${g.items.length} ${g.items.length === 1 ? "item" : "items"}${g.shown ? ", shown on the survey" : ""}</span></div>
      <p class="small muted" style="margin:0 0 6px">${g.note}</p>
      ${g.items.map(i=>`<div class="item"><div class="n">${esc(i.num)}</div><div><div class="t clip">${esc(i.text)}</div>${i.text.length > 260 ? '<button class="more" type="button">Show all</button>' : ""}
        ${i.refs.length ? `<div class="refs">${i.refs.map(x=>`<span class="ref">${esc(x)}</span>`).join("")}</div>` : ""}</div></div>`).join("")}
    </div>`).join("");
  $("#groups").querySelectorAll(".more").forEach(b=>b.addEventListener("click", ()=>{ const t = b.previousElementSibling; t.classList.toggle("clip"); b.textContent = t.classList.contains("clip") ? "Show all" : "Show less"; }));
  const ta = $("#tableA"); ta.hidden = !r.tableA.length;
  ta.innerHTML = `<h3>Table A items named</h3><p class="small muted">Found in the lender's requirements. We confirm these against the 2026 ALTA/NSPS standards when we scope the survey.</p>
    <div class="ta">${r.tableA.map(x=>`<span><b>${esc(x.id)}</b>${esc(x.name)}</span>`).join("")}</div>`;
  const note = [f.gf && "GF " + f.gf, `${r.items.length} Schedule B items organized`, r.tableA.length && "Table A " + r.tableA.map(x=>x.id).join(", ")].filter(Boolean).join("; ");
  $("#quote").href = quoteHref("alta", f.county ? f.county + " County" : "", note);
  $("#out").hidden = false;
  $("#out").scrollIntoView({behavior:"smooth", block:"start"});
}
$("#copy").addEventListener("click", async ()=>{
  if(!last) return; const f = last.facts;
  const txt = [`Title commitment${f.gf ? " GF " + f.gf : ""}${f.effective ? ", effective " + f.effective : ""}`, ""]
    .concat(...last.groups.map(g=>[g.label.toUpperCase(), ...g.items.map(i=>`${i.num}. ${i.text}${i.refs.length ? "  [" + i.refs.join("; ") + "]" : ""}`), ""]))
    .concat(last.tableA.length ? ["TABLE A ITEMS NAMED", last.tableA.map(x=>x.id + " " + x.name).join("; ")] : []).join("\n");
  try { await navigator.clipboard.writeText(txt); $("#copy").textContent = "Copied"; setTimeout(()=>$("#copy").textContent = "Copy this list", 1600); } catch(_){}
});

try { const h = JSON.parse(sessionStorage.getItem("ascPdf") || "null"); if(h){ sessionStorage.removeItem("ascPdf");
  fetch(h.data).then(r=>r.blob()).then(b=>readFiles([new File([b], h.name, {type:"application/pdf"})])); } } catch(_){}

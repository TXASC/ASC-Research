/* Start screen: one search box. Enter goes to the site board; pasted lists go to the list screen; a dropped PDF goes to the title organizer. */
(function(){
  const LENS = [["all","Everything"],["lender","Lender"],["engineer","Engineer"],["builder","Builder"],["platting","Platting"]];
  let lens; try { lens = localStorage.getItem("ascLens"); } catch(_){}
  if(!LENS.some(l=>l[0] === lens)) lens = "all";
  const seg = $("#hubLens"), input = $("#hubLoc"), sug = $("#hubSug"), form = $("#hubForm");
  seg.innerHTML = LENS.map(([k,v])=>`<button type="button" role="tab" data-k="${k}" aria-selected="${k === lens}">${v}</button>`).join("");
  seg.addEventListener("click", e=>{ const b = e.target.closest("button"); if(!b) return; lens = b.dataset.k;
    seg.querySelectorAll("button").forEach(x=>x.setAttribute("aria-selected", x === b)); try { localStorage.setItem("ascLens", lens); } catch(_){} });
  const goSite = v => { location.href = "site/?loc=" + encodeURIComponent(v.trim()) + "&lens=" + lens; };
  const goList = lines => { location.href = "multi-site/?sites=" + lines.slice(0, 25).map(encodeURIComponent).join("|"); };
  form.addEventListener("submit", e=>{ e.preventDefault(); const v = input.value.trim(); if(!v){ input.focus(); return; } goSite(v); });
  input.addEventListener("paste", e=>{ const t = (e.clipboardData || window.clipboardData).getData("text"); const lines = t.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
    if(lines.length > 1){ e.preventDefault(); goList(lines); } });
  // recent sites on this computer, and one worked example
  let recent = []; try { recent = JSON.parse(localStorage.getItem("ascRecent") || "[]"); } catch(_){}
  const items = recent.slice(0, 4).map(r=>({v:r.loc, t:r.label || r.loc, s:r.where || ""})).concat([{v:"32.9481, -96.9541", t:"Try an example: a 23-acre tract in Irving", s:"Platted lot"}]);
  let act = -1;
  function showSug(){ if(input.value.trim()){ sug.hidden = true; return; }
    sug.innerHTML = (recent.length ? `<div class="h">Recent on this computer</div>` : "") + items.map((x,i)=>`<button type="button" role="option" data-i="${i}" class="${i === act ? "act" : ""}">${esc(x.t)}<span>${esc(x.s)}</span></button>`).join("");
    sug.hidden = false; }
  input.addEventListener("focus", showSug); input.addEventListener("input", ()=>{ act = -1; showSug(); });
  input.addEventListener("keydown", e=>{ if(sug.hidden) return;
    if(e.key === "ArrowDown" || e.key === "ArrowUp"){ e.preventDefault(); act = (act + (e.key === "ArrowDown" ? 1 : items.length - 1) + 1) % (items.length + 1) - 1; if(act < -1) act = items.length - 1; showSug(); }
    else if(e.key === "Enter" && act >= 0){ e.preventDefault(); goSite(items[act].v); }
    else if(e.key === "Escape") sug.hidden = true; });
  sug.addEventListener("mousedown", e=>{ const b = e.target.closest("button"); if(b){ e.preventDefault(); goSite(items[+b.dataset.i].v); } });
  input.addEventListener("blur", ()=>setTimeout(()=>sug.hidden = true, 120));
  document.addEventListener("keydown", e=>{ if(e.key === "/" && !/input|textarea/i.test(document.activeElement.tagName)){ e.preventDefault(); input.focus(); } });
  // the search box shows the kinds of input it takes, typed out once each, until someone starts using it
  (function(){ if(matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const base = input.placeholder, ex = ["515 Cowboys Pkwy, Irving, TX", "32.9481, -96.9541", "A Google Maps link"]; let n = 0, stop = false, t;
    const quit = ()=>{ stop = true; clearTimeout(t); input.placeholder = base; };
    input.addEventListener("focus", quit); input.addEventListener("input", quit);
    function type(s, i){ if(stop) return; input.placeholder = s.slice(0, i) || " "; if(i < s.length) t = setTimeout(()=>type(s, i+1), 42 + Math.random()*40);
      else t = setTimeout(()=>erase(s, s.length), 1700); }
    function erase(s, i){ if(stop) return; input.placeholder = s.slice(0, i) || " "; if(i > 0) t = setTimeout(()=>erase(s, i-1), 18);
      else if(++n < ex.length) t = setTimeout(()=>type(ex[n], 1), 260); else { input.placeholder = base; } }
    t = setTimeout(()=>type(ex[0], 1), 1600); })();
  // a title commitment PDF dropped anywhere, or chosen, goes to the organizer
  function takePdf(f){ if(!f || !(/pdf$/i.test(f.type) || /\.pdf$/i.test(f.name))) return;
    const r = new FileReader(); r.onload = ()=>{ try { sessionStorage.setItem("ascPdf", JSON.stringify({name:f.name, data:r.result})); location.href = "title-commitment/?from=start"; }
      catch(_){ location.href = "title-commitment/"; } }; r.readAsDataURL(f); }
  let depth = 0;
  document.addEventListener("dragenter", e=>{ if([...(e.dataTransfer.types||[])].includes("Files")){ depth++; document.body.classList.add("dragging"); } });
  document.addEventListener("dragleave", ()=>{ if(--depth <= 0){ depth = 0; document.body.classList.remove("dragging"); } });
  document.addEventListener("dragover", e=>e.preventDefault());
  document.addEventListener("drop", e=>{ e.preventDefault(); depth = 0; document.body.classList.remove("dragging"); takePdf(e.dataTransfer.files[0]); });
  $("#hubPdf").addEventListener("change", e=>takePdf(e.target.files[0]));
})();

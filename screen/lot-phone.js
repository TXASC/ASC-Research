/* Phone behavior for the lot map: the draggable lot sheet, the menu, and the report's app bar and tabs.
   Every control here drives a button the desktop page already has. */
"use strict";
window.LotPhone=(()=>{
  const el=id=>document.getElementById(id),mq=matchMedia("(max-width:760px),(max-width:1000px) and (max-height:520px)"),still=()=>matchMedia("(prefers-reduced-motion: reduce)").matches,
    root=document.documentElement,sheet=el("lotSelection"),grip=el("lotGrip"),details=el("lotDetails"),lists=el("lotLists"),extras=el("lotExtras"),scrim=el("lotScrim"),ask=el("stageAsk"),input=el("loc");
  const on=()=>mq.matches;

  /* ---- what floats over the map, in pixels from its edges ---- */
  function covered(box){if(!on()||!document.body.classList.contains("lot-browse"))return null;const m=box.getBoundingClientRect(),s=sheet.getBoundingClientRect(),cap=(v,most)=>Math.max(0,Math.min(most,v));
    const c={top:cap(document.querySelector(".lot-search").getBoundingClientRect().bottom-m.top,m.height*.35),bottom:cap(m.bottom-s.top,m.height*.68),right:0};
    if(s.left>m.left+m.width*.3){c.bottom=20;c.right=cap(m.right-s.left,m.width*.6)}   // phone on its side: the lots sit at the right
    return c}

  /* ---- lot sheet: drag it, tap the handle, or use the list row ---- */
  const isUp=()=>details.open&&details.dataset.up==="true";
  function label(){const up=isUp();grip.setAttribute("aria-expanded",String(up));grip.setAttribute("aria-label",up?"Hide the lot list":"Show the lot list")}
  function settle(up){details.dataset.up=String(up);label();
    const done=()=>{lists.style.height="";if(!up)details.open=false};
    if(still()){done();return}
    const from=lists.getBoundingClientRect().height;lists.style.height="";const full=lists.getBoundingClientRect().height,to=up?full:0;
    if(Math.abs(from-to)<2){done();return}
    lists.style.height=from+"px";void lists.offsetHeight;lists.style.height=to+"px";
    const token=settle.token={};setTimeout(()=>{if(settle.token===token)done()},300)}
  function setUp(up){settle.token=null;if(up&&!details.open){details.dataset.up="true";details.open=true;lists.style.height="0px"}settle(up)}
  details.addEventListener("toggle",()=>{if(details.open&&details.dataset.up===undefined)details.dataset.up="true";if(!details.open)details.dataset.up="false";else if(!drag&&!lists.style.height)details.dataset.up="true";label()});
  details.querySelector("summary").addEventListener("click",e=>{if(!on())return;e.preventDefault();setUp(!isUp())});
  let drag=null,swallow=false;
  function down(e){if(!on()||e.button||e.target.closest(".lot-edit"))return;swallow=false;drag={id:e.pointerId,y:e.clientY,last:e.clientY,t:e.timeStamp,v:0,h:null};e.currentTarget.setPointerCapture?.(e.pointerId)}
  function move(e){if(!drag||e.pointerId!==drag.id)return;const dy=e.clientY-drag.y;
    if(drag.h===null){if(Math.abs(dy)<6)return;settle.token=null;drag.h=details.open?lists.getBoundingClientRect().height:0;if(!details.open){lists.style.height="0px";details.open=true}
      const now=lists.style.height;lists.style.height="";drag.max=lists.getBoundingClientRect().height;lists.style.height=now||drag.h+"px";document.body.classList.add("ph-drag");swallow=true}
    const dt=e.timeStamp-drag.t;if(dt>0)drag.v=(e.clientY-drag.last)/dt;drag.last=e.clientY;drag.t=e.timeStamp;
    lists.style.height=Math.max(0,Math.min(drag.max,drag.h-dy))+"px"}
  function up(e){if(!drag||e.pointerId!==drag.id)return;const d=drag;drag=null;if(d.h===null)return;document.body.classList.remove("ph-drag");
    const h=lists.getBoundingClientRect().height;settle(Math.abs(d.v)>.35?d.v<0:h>d.max/2)}
  const head=sheet.querySelector(".lot-selection-head"),line=el("lotAddress"),edit=sheet.querySelector(".lot-edit");
  for(const n of [grip,head,line]){n.addEventListener("pointerdown",down);n.addEventListener("pointermove",move);n.addEventListener("pointerup",up);n.addEventListener("pointercancel",up);
    n.addEventListener("click",()=>{if(!on())return;if(swallow){swallow=false;return}setUp(!isUp())})}
  // on a phone Undo and Clear wait in the pulled-up part, so the resting sheet is one row
  const place=()=>{if(on())lists.prepend(edit);else head.append(edit)};place();mq.addEventListener("change",place);
  // moving the map puts the list away
  window.LotOpen?.map.on("dragstart",()=>{if(on()&&isUp())setUp(false)});
  const measure=()=>root.style.setProperty("--sheet-h",Math.round(sheet.getBoundingClientRect().height)+"px");
  if(typeof ResizeObserver!=="undefined")new ResizeObserver(measure).observe(sheet);
  measure();label();

  /* ---- search box ---- */
  const clear=el("locClear"),sync=()=>{clear.hidden=!input.value};
  input.addEventListener("input",sync);input.addEventListener("focus",sync);input.addEventListener("blur",()=>setTimeout(sync,150));
  clear.addEventListener("click",()=>{input.value="";sync();input.focus()});
  el("console").addEventListener("submit",()=>{if(on())input.blur()},true);

  /* ---- menu ---- */
  let menuOpen=false;
  function menu(v){v=!!v&&on();if(v===menuOpen)return;menuOpen=v;scrim.hidden=!v;document.querySelector(".lot-hero").inert=v;
    if(v){extras.setAttribute("role","dialog");extras.setAttribute("aria-modal","true");extras.setAttribute("aria-label","Menu");el("lotMenuClose").focus({preventScroll:true})}
    else{for(const a of ["role","aria-modal","aria-label"])extras.removeAttribute(a);if(document.body.classList.contains("lot-browse"))el("lotMore").focus({preventScroll:true})}}
  el("lotMenuClose").addEventListener("click",()=>window.LotMap.toggleExtras(false));

  /* ---- report ---- */
  const bar=el("lotAppBar"),tabs=el("lotTabBar"),pdf=el("btnStagePdf"),title=el("appTitle"),go=n=>tabs.querySelector('[data-go="'+n+'"]');
  const visible=n=>n&&!n.hidden&&n.getClientRects().length>0;
  function report(){const phone=on()&&!document.body.classList.contains("lot-browse"),has=phone&&!el("results").hidden;bar.hidden=!phone;tabs.hidden=!has;el("appShare").hidden=!has;
    const text=n=>(n?.textContent||"").trim();title.firstElementChild.textContent=has?text(el("resTitle")).replace(/,\s[^,]*,?\sTX\b.*?(?= and \d|$)/,""):visible(el("quote"))?"Survey quote":"Site Screen";title.lastElementChild.textContent=has?text(el("lotAcres")):"";
    el("appPdf").setAttribute("aria-disabled",pdf.getAttribute("aria-disabled")||"false");el("appShare").disabled=el("btnShare").disabled;mark();sheetForm()}
  function mark(){if(tabs.hidden)return;const line=innerHeight*.45,past=n=>visible(n)&&n.getBoundingClientRect().top<line,now=past(el("quote"))?"quote":past(el("breakdown"))?"records":"sheet";
    for(const b of tabs.querySelectorAll("[data-go]"))b.setAttribute("aria-current",String(b.dataset.go===now))}
  const glide=n=>n.scrollIntoView({behavior:still()?"auto":"smooth",block:"start"});
  go("sheet").addEventListener("click",()=>scrollTo({top:0,behavior:still()?"auto":"smooth"}));
  go("records").addEventListener("click",()=>glide(el("breakdown")));
  go("quote").addEventListener("click",()=>el("qBar").querySelector("a").click());
  el("appBack").addEventListener("click",()=>window.LotMap.showMap());
  el("appPdf").addEventListener("click",()=>(el("stageDone").hidden?pdf:el("stageSave")).click());
  el("appFull").addEventListener("click",()=>el("btnStageFull").click());
  // every layer switch in one panel under the sheet's tools
  el("appLayers").addEventListener("click",e=>{const b=e.currentTarget,v=b.getAttribute("aria-expanded")!=="true";b.setAttribute("aria-expanded",String(v));el("sheetStage").classList.toggle("ph-layers",v);if(v&&VIEW!=="sheet")setView("sheet")});
  el("appShare").addEventListener("click",async()=>{const b=el("appShare");if(b.disabled)return;if(navigator.share&&typeof current!=="undefined"&&current){try{await navigator.share({title:"Site Screen: "+title.firstElementChild.textContent,url:paperShareLink(current,paperKey)});return}catch(e){if(e.name==="AbortError")return}}
    if(typeof current==="undefined"||!current)return;await paperCopy(current);if(!el("paperCopyFallback").hidden)return;b.setAttribute("aria-label","Link copied");const old=title.lastElementChild.textContent;title.lastElementChild.textContent="Link copied";setTimeout(()=>{title.lastElementChild.textContent=old;b.setAttribute("aria-label","Share this site")},1800)});
  // once the PDF is ready, show the line that says so and offers the next step
  new MutationObserver(()=>{if(on()&&!el("stageDone").hidden)el("stageDone").scrollIntoView({block:"center"})}).observe(el("stageDone"),{attributes:true,attributeFilter:["hidden"]});
  // the PDF form slides up over the report and stays above the keyboard
  function sheetForm(){const open=on()&&!ask.hidden&&!document.body.classList.contains("stage-open")&&!document.body.classList.contains("lot-browse");if(!menuOpen)scrim.hidden=!open}
  function closeAsk(){ask.hidden=true;pdf.setAttribute("aria-expanded","false");sheetForm();el("appPdf").focus({preventScroll:true})}
  el("askClose").addEventListener("click",closeAsk);
  scrim.addEventListener("click",()=>menuOpen?window.LotMap.toggleExtras(false):closeAsk());
  document.addEventListener("keydown",e=>{if(e.key!=="Escape"||scrim.hidden)return;e.stopPropagation();menuOpen?window.LotMap.toggleExtras(false):closeAsk()},true);
  window.visualViewport?.addEventListener("resize",()=>root.style.setProperty("--ph-kb",Math.max(0,Math.round(innerHeight-visualViewport.height-visualViewport.offsetTop))+"px"));

  let due=0;const soon=()=>{due||(due=requestAnimationFrame(()=>{due=0;report()}))};   // many changes in one frame are read once
  const watch=new MutationObserver(soon);watch.observe(document.body,{attributes:true,attributeFilter:["class"]});
  for(const n of [el("results"),el("quote"),ask])watch.observe(n,{attributes:true,attributeFilter:["hidden"]});
  watch.observe(pdf,{attributes:true,attributeFilter:["aria-disabled"]});watch.observe(el("btnShare"),{attributes:true,attributeFilter:["disabled"]});watch.observe(el("resTitle"),{childList:true,characterData:true,subtree:true});
  let marking=0;addEventListener("scroll",()=>{marking||(marking=requestAnimationFrame(()=>{marking=0;mark()}))},{passive:true});mq.addEventListener("change",()=>{if(!on())menu(false);report()});report();
  return {covered,menu};
})();

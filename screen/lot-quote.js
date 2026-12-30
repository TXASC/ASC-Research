/* The quote and packet forms on the lot map, one short part at a time. The engine still owns the answers, the checks and
   the sending; this file only decides what is on screen. */
"use strict";
window.LotQuote=(()=>{
  const el=id=>document.getElementById(id),form=el("qForm"),need=el("qNeed"),title=el("qNeedH"),next=el("qNext"),other=el("qOther"),sofar=el("qSoFar");
  const still=()=>matchMedia("(prefers-reduced-motion: reduce)").matches;
  const PRIOR={yes:"Earlier survey in hand",seller:"Seller may have a survey",no:"No earlier survey known"},TRACT={whole:"whole parcel",more:"more than this parcel",part:"part of the parcel",unsure:"tract not sure yet"};
  let lead=false,opening=false,timer=0;

  /* what is already answered, in one line each, with a way back */
  function answers(){const d=qData(),out=[];
    if(QSTEP>1)out.push([1,NEED_NAME[d.need]]);
    if(QSTEP>2&&d.need==="alta"){const n=d.table_a.length;out.push([2,[PRIOR[d.prior]||"Earlier survey not answered",n?n+" Table A item"+(n===1?"":"s"):""].filter(Boolean).join(", ")])}
    if(QSTEP>3)out.push([3,[STAGES.find(x=>x[0]===STAGE)?.[1],TRACT[d.tract],d.records?"deed and plat research":""].filter(Boolean).join(", ")]);
    return out}
  function paint(){
    clearTimeout(timer);const one=QSTEP===1&&lead;
    form.classList.toggle("q-lead",one);title.textContent=one?"Is this the survey you need?":"What do you need?";
    next.textContent=one?"Yes, this one":"Next";other.hidden=!one;
    const rows=answers();sofar.hidden=!rows.length;
    sofar.replaceChildren(...rows.map(([n,text])=>{const li=document.createElement("li"),s=document.createElement("span"),b=document.createElement("button");s.textContent=text;b.type="button";b.className="linkbtn";b.textContent="Change";b.setAttribute("aria-label","Change: "+text);b.addEventListener("click",()=>{lead=false;qGo(n)});li.append(s,b);return li}));
    const steps=[...form.querySelectorAll(".q-step")].filter(x=>!x.dataset.only||x.dataset.only===qData().need),at=steps.findIndex(x=>+x.dataset.step===QSTEP);
    el("qLine").style.width=100*(at+1)/steps.length+"%";
    if(QSTEP===4){const f=form.elements;if(f.company.value||f.note.value||!current)el("qExtra").open=true}
    if(!opening)land(form.querySelector(".q-step:not([hidden]) legend"),QSTEP>1?form:el("quote"))}
  // keyboard and screen-reader users follow the question; the page moves only when the part does not fit where it is
  function land(node,box){node.focus({preventScroll:true});const r=box.getBoundingClientRect();if(r.top<0||r.bottom>innerHeight-80)box.scrollIntoView({behavior:still()?"auto":"smooth",block:"start"})}
  function open(asked){
    opening=true;lead=!asked&&qData().need!=="unsure";
    for(const d of form.querySelectorAll("details"))d.open=false;
    if(asked)qGo(qTurn(1,1));else paint();   // "Topographic survey quote" already answered the first question
    opening=false;setTimeout(()=>form.querySelector(".q-step:not([hidden]) legend")?.focus({preventScroll:true}),450)}
  other.addEventListener("click",()=>{lead=false;paint()});
  // a tap on a survey is the answer; arrow keys only move the choice
  need.addEventListener("click",e=>{if(!e.detail||!e.target.closest(".q-opt"))return;clearTimeout(timer);timer=setTimeout(()=>{if(QSTEP===1)next.click()},180)});

  /* packet: the taps first, then who it is for */
  const about=el("pfAbout"),who=el("pfWho"),req=el("reqForm");
  function part(two,move){about.hidden=two;who.hidden=!two;if(two&&(req.elements.company.value||req.elements.role.value))el("pfExtra").open=true;if(move)land(two?el("pfWhoH"):el("pfNext"),req.closest(".packet-form"))}
  el("pfNext").addEventListener("click",()=>part(true,true));
  el("pfBack").addEventListener("click",()=>part(false,true));
  el("again").addEventListener("click",()=>part(false));
  // an error from the sheet's own name and email box belongs beside the same fields here
  new MutationObserver(()=>{if(!el("reqErr").hidden&&who.hidden)part(true)}).observe(el("reqErr"),{attributes:true,attributeFilter:["hidden"]});
  return{open,paint};
})();

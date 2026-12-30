// Web Ops round 2 on the lot map: wetlands with a second source, honest read dates, retries that reach half-read records, print rules.
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm"),path=require("node:path");
const read=f=>fs.readFileSync(path.join(__dirname,"..","screen",f),"utf8"),E=read("screen-webops-dec17.js"),C=read("checks-webops-paper.js");
const cut=(s,a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i);assert.ok(i>=0&&j>i,a);return s.slice(i,j)};
function wetlands(answer){const asked=[];const scope={window:{LotMap:{}},CONFIG:{nwi:"FWS",nwiCopy:"COPY"},qs:()=>"",sleep:ms=>new Promise(r=>setTimeout(r,ms/40)),setTimeout,Promise,Error,
  getJSON:async u=>{const k=u.split("/")[0];asked.push(k);return answer(k)}};
 return {asked,run:vm.runInNewContext(cut(E,"async function fetchWetlands(","const wetSource")+"\nfetchWetlands",scope)}}
const one={features:[{attributes:{ATTRIBUTE:"R4SBC",WETLAND_TYPE:"Riverine"},geometry:{rings:[]}}]};
test("wetlands: the Wildlife Service answers and the copy is never asked",async()=>{const t=wetlands(async()=>one),w=await t.run([0,0,1,1]);assert.equal(w.length,1);assert.ok(!w.copy);await new Promise(r=>setTimeout(r,60));assert.deepEqual(t.asked,["FWS"])});
test("wetlands: the copy answers when the Wildlife Service fails or hangs, and says so",async()=>{
 for(const bad of [async()=>{throw Error("x")},()=>new Promise(()=>{})]){const t=wetlands(k=>k==="FWS"?bad():Promise.resolve(one)),w=await t.run([0,0,1,1]);assert.equal(w.copy,true)}});
test("wetlands: two failures, or a cut-off answer, are a failure and never a clear result",async()=>{
 await assert.rejects(wetlands(async()=>{throw Error("x")}).run([0,0,1,1]),/did not answer/);
 await assert.rejects(wetlands(async()=>({features:[],exceededTransferLimit:true})).run([0,0,1,1]))});
test("a read date is given only for a source that answered",()=>{const f=vm.runInNewContext(cut(C,"function readFrom(","const waitBody")+"\nreadFrom",{today:()=>"Dec 30, 2026",Date});
 const s={mapSelected:true};assert.equal(f(s,[["A",{status:"ok"}],["B",{status:"fail"}],["C",{status:"wait"}]]),"A, read Dec 30, 2026. C: still reading. B: not read this time.");
 assert.equal(f({},[["A",{status:"fail"}]]),"A, read Dec 30, 2026.")});
test("half-read site checks count as missing",()=>{const f=vm.runInNewContext(cut(C,"function checksMissed(","// a second ask")+"\nchecksMissed",{});
 assert.equal(f({_checks:{flood2:{status:"ok",lomr:null},water:{status:"ok",water:[],sewer:null,districts:[]},septic:{status:"fail"},rrc:{status:"ok",pipes:0}}}).join(),"flood2,water,septic");
 assert.equal(f({_checks:{flood2:{status:"wait"}}}).join(),"")});
test("a retry never drops a record already read",()=>{const f=vm.runInNewContext(cut(C,"function checkMerge(","async function runChecks(")+"\ncheckMerge",{});
 const w=f({status:"ok",water:["DWU"],sewer:null,districts:[]},{status:"ok",water:null,sewer:["TRA"],districts:null});assert.equal(w.water[0],"DWU");assert.equal(w.sewer[0],"TRA");assert.equal(w.districts.length,0);
 const r=f({wells:3,orphan:1,pipes:2,ops:["A"]},{wells:2,orphan:0,pipes:null,ops:[]});assert.equal(r.wells,3);assert.equal(r.ops[0],"A")});
test("one transmission sentence",()=>{for(const s of [E,C])assert.doesNotMatch(s,/A mapped transmission line crosses|A transmission line is mapped close/)});
test("print: no mid-word breaks, shadows or forced page after the register",()=>{const p=read("lot-print.css");assert.match(p,/box-shadow:none/);assert.match(p,/white-space:nowrap/);assert.match(p,/#lotPrint:not\(\[hidden\]\)[^}]*break-after:auto/);assert.match(read("lot-map.html"),/lot-print\.css\?v=\d+" media="print"/)});
test("free print: only for a loaded map sheet while the packet is locked",()=>{const M=read("lot-map.js"),on={},cls=new Set();let disabled=false;const scope={current:{mapSelected:true},VIEW:"sheet",setView(){},track(){},print(){},addEventListener:(k,f)=>on[k]=f,el:()=>({disabled}),document:{body:{classList:{contains:c=>cls.has(c),add:c=>cls.add(c),remove:c=>cls.delete(c)}}}};
 vm.runInNewContext(cut(M,"const packetOpen=","  // the button prints"),scope);
 on.beforeprint();assert.ok(!cls.has("free-sheet"));cls.add("lot-report");disabled=true;on.beforeprint();assert.ok(!cls.has("free-sheet"));disabled=false;on.beforeprint();assert.ok(cls.has("free-sheet"));on.afterprint();assert.ok(!cls.has("free-sheet"));cls.add("unlocked");on.beforeprint();assert.ok(!cls.has("free-sheet"))});
test("only a packet print freezes the ground",()=>{const cls=new Set(),current={};let go;const document={body:{classList:{contains:c=>cls.has(c)}}};
 vm.runInNewContext(read("lot-ground.js"),{document,current,window:{addEventListener:(k,f)=>{if(k==="beforeprint")go=f}}});
 go();assert.ok(!current._pdfAsked);cls.add("unlocked").add("free-sheet");go();assert.ok(!current._pdfAsked);cls.delete("free-sheet");go();assert.equal(current._pdfAsked,true)});

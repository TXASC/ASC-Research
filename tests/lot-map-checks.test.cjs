// Site checks (screen/checks.js): the dirt answer's limits, the live lookups with mocked agency answers,
// the due diligence rules, and the public copy rules on everything the checks print.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");
const SRC = fs.readFileSync(path.join(__dirname, "..", "screen", "checks-webops-paper.js"), "utf8");

function load(answers = {}){
  const ctx = { console, Math, String, Number, Object, Array, Set, Map, Promise, JSON, Date, isNaN, isFinite, setTimeout, clearTimeout,
    document: { readyState: "complete", addEventListener(){}, getElementById(){ return null; }, querySelector(){ return null; } },
    addEventListener(){}, location: { search: "" }, ON_SITE: false, BASE: "",
    wetPositive: w => w && (w.exact ? w.share>0 : w.share>0.002), wetPercent: w => `${(w.share*100).toFixed(1)}%`,
    esc: s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])),
    qs: o => Object.entries(o).map(([k,v]) => k + "=" + encodeURIComponent(v)).join("&"),
    fmt: (n, d=0) => n == null || !isFinite(n) ? "–" : Number(n).toLocaleString("en-US", {maximumFractionDigits:d, minimumFractionDigits:d}),
    titleCase: t => String(t||"").toLowerCase().replace(/\b\w/g, c => c.toUpperCase()),
    acTxt: a => String(a), today: () => "Dec 11, 2026", track(){}, withTimeout: p => p, inTract: () => true,
    floodFinding: f=>f.shareSFHA>0?"Mapped floodplain present":"No mapped intersection in data returned", roadText: r => r.touches ? "A mapped public road runs along the tract" : "No mapped public road touches the tract",
    getJSON: async url => { for(const [k, v] of Object.entries(answers)) if(url.includes(k)) return typeof v === "function" ? v(url) : v; throw new Error("no answer for " + url); } };
  vm.createContext(ctx); vm.runInContext(SRC + "\nthis.__ = {dirtAnswer, runChecks, ddItems, checksFor, cardLines};", ctx);
  ctx.current = null; return ctx;
}
const P = { i: ([x, y]) => [-96.8 + x/300000, 32.6 + y/364000] };
function site(o = {}){
  return { center:{lat:32.6, lng:-96.8}, P, rings:[[[-500,-500],[500,-500],[500,500],[-500,500]]], frame:[-1000,-1000,1000,1000], acres:22.9, legal:"ABST 12 TR 3 ACS 22.9",
    parcels:[{owner:"SAMPLE OWNER LLC"}], layers:{
      terrain:{status:"ok", ok:true, relief:9, p90:4, planeSlope:0.8, fallDir:"west", balanceCY:4200, cellFt:20, meanSlope:1.1, grid:{lidar:{gsd:1}}},
      flood:{status:"ok", shareSFHA:0.12, cover:1, zonesOnTract:["AE","X"]}, juris:{status:"ok", name:null}, road:{status:"ok", touches:false, names:[]},
      wet:{status:"ok", share:0}, water:{status:"ok", crossing:false}, power:{status:"ok", nearest:{d:4000}} }, ...o };
}


test("map-selected city and district records remain reference-point context, not hookup confirmation",()=>{
 const F=load().__; const s=site({mapSelected:true,_checks:{water:{status:"ok",water:[],sewer:[],districts:["Dallas County MUD 1"]},septic:{status:"ok",rating:"Very limited",share:.8}}});
 s.layers.juris={status:"ok",name:"Dallas"};
 const html=F.checksFor(s), dd=JSON.stringify(F.ddItems(s));
 assert.match(html,/Ask the City of Dallas/);assert.match(html,/No water or sewer service territory is mapped/);assert.match(html,/Dallas County MUD 1/);assert.match(html,/Confirm actual water and sewer availability/);
 const served=F.checksFor(site({mapSelected:true,_checks:{water:{status:"ok",water:["AQUA TEXAS"],sewer:[],districts:[]}}}));assert.match(served,/Mapped service territories/);assert.match(served,/not a connection or a capacity commitment/);
 assert.doesNotMatch(html,/Expect a well|Expect septic|Water and sewer: City of Dallas/);assert.match(dd,/every selected parcel/);assert.doesNotMatch(dd,/The tract sits in/);
});
test("failed utility and unmapped FEMA are not clearance",()=>{
 const F=load().__; const s=site({mapSelected:true,_checks:{water:{status:"ok",water:null,sewer:[],districts:[]}}});
 s.layers.flood={status:"none"};
 const html=F.checksFor(s);assert.match(html,/not read this time/);assert.match(html,/Unstudied, not cleared/);assert.doesNotMatch(html,/Expect a well|Expect septic/);
});
test("BFE is context at center, not a tract-wide design height",()=>{
 const F=load().__;const s=site({mapSelected:true});s.layers.flood.bfe={ft:11,datum:"NAVD88"};
 assert.match(F.checksFor(s),/Base flood elevation 11 ft \(NAVD 88\)<\/b> at the tract center/);
});
test("wetlands and streams get their own card on map screens only",()=>{
 const F=load().__, s=site({mapSelected:true});s.layers.wet={status:"ok",share:.031,exact:true,typesOnTract:["Riverine"]};s.layers.water={status:"ok",crossing:true,names:["Trinity River"]};
 const html=F.checksFor(s);assert.match(html,/Wetlands and streams/);assert.match(html,/About 3\.1% mapped wetland or water/);assert.match(html,/Trinity River/);
 s.layers.wet={status:"fail"};assert.match(F.checksFor(s),/wetlands inventory service didn't answer/);assert.doesNotMatch(F.checksFor(site()),/Wetlands and streams/);
});
test("relief still shows when only the lidar catalog is silent",()=>{
 const F=load().__, s=site({mapSelected:true});s.layers.terrain.grid={lidar:{unknown:true}};const html=F.checksFor(s);
 assert.match(html,/About 9 ft of relief/);assert.match(html,/Cut and fill aren't sized/);assert.doesNotMatch(html,/Not sized/);
});

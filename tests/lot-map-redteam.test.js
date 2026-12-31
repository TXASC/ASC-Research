// The lot map's copy of the site checks (screen/checks-webops-paper.js), which is what goes on txasc.com: the red-team fixes hold there too.
// (was: Site checks (screen/checks.js)): the dirt answer's limits, the live lookups with mocked agency answers,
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
    esc: s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])),
    qs: o => Object.entries(o).map(([k,v]) => k + "=" + encodeURIComponent(v)).join("&"),
    fmt: (n, d=0) => n == null || !isFinite(n) ? "–" : Number(n).toLocaleString("en-US", {maximumFractionDigits:d, minimumFractionDigits:d}),
    titleCase: t => String(t||"").toLowerCase().replace(/\b\w/g, c => c.toUpperCase()),
    acTxt: a => String(a), today: () => "Dec 11, 2026", track(){}, withTimeout: p => p, inTract: () => true,
    floodFinding: f => f.shareSFHA ? "In the mapped floodplain" : "Outside the mapped floodplain", roadText: r => r.touches ? "A mapped public road runs along the tract" : "No mapped public road touches the tract",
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

test("no FEMA study still makes a checklist item and a card line", async () => {
  const ctx = load({}); const s = site(); s.layers.flood = {status:"none", cover:0}; ctx.current = s; await ctx.__.runChecks(s);
  const html = ctx.__.checksFor(s), dd = ctx.__.ddItems(s).map(x => x.t).join(" | "), card = JSON.stringify(ctx.__.cardLines(s));
  assert.doesNotMatch(html, /FEMA flood map service didn't answer/);
  assert.match(dd, /FEMA has no flood study/);
  assert.match(card, /"Flood","v":"No FEMA flood study here/);
});
test("the broker card keeps lines it couldn't read and carries the not-a-survey line", async () => {
  const ctx = load({}); const s = site(); s.layers.flood = {status:"fail"}; s.layers.road = {status:"fail"}; ctx.current = s; await ctx.__.runChecks(s);
  const card = JSON.stringify(ctx.__.cardLines(s));
  assert.match(card, /"Flood","v":"Not read this time/); assert.match(card, /"Nearby roads","v":"Road data unavailable/);
  assert.match(card, /"Water and sewer","v":"Not read this time/);
  assert.match(SRC, /Not a survey, a flood determination or a title report/);
});
test("ETJ: every city within 5 miles is named, and the card says the tract may be in one", async () => {
  const ring = (lat) => [[[-96.8, lat], [-96.79, lat], [-96.79, lat + 0.05]]];
  const ctx = load({ "City_Boundaries": {features:[
    {attributes:{CITY_NAME:"SMALLTOWN"}, geometry:{rings:ring(32.6 + 1/69.17)}},
    {attributes:{CITY_NAME:"BIG CITY"}, geometry:{rings:ring(32.6 - 4/69.17 - 0.05)}}]} });
  const s = site(); ctx.current = s; await ctx.__.runChecks(s);
  assert.equal(s._checks.near.nearest, "Smalltown"); assert.equal(s._checks.near.others[0].name, "Big City");
  const html = ctx.__.checksFor(s), dd = ctx.__.ddItems(s).map(x => x.t).join(" | "), card = JSON.stringify(ctx.__.cardLines(s));
  assert.match(html, /Also within 5 miles: Big City/);
  assert.match(dd, /Ask Smalltown and Big City whether/);
  assert.match(card, /from Smalltown, so it may be in a city ETJ/);
});
test("a failed nearest-city lookup doesn't read as 'no ETJ'", async () => {
  const ctx = load({}); const s = site(); ctx.current = s; await ctx.__.runChecks(s);
  assert.equal(s._checks.near.status, "fail");
  const html = ctx.__.checksFor(s), dd = ctx.__.ddItems(s).map(x => x.t).join(" | ");
  assert.doesNotMatch(html, /no ETJ likely/); assert.match(html, /isn't ruled out/);
  assert.match(dd, /whether the tract is in a city ETJ/);
});
test("plat read: the check and the checklist agree on a SUBDIVISION legal", () => {
  const F = load().__; const s = site({legal:"SUNSET SUBDIVISION BLOCK A"}); s.legal = "SUNSET SUBDIVISION"; s._checks = {};
  const html = F.checksFor(s), dd = F.ddItems(s).map(x => x.t).join(" | ");
  assert.match(html, /Reads as platted/); assert.doesNotMatch(dd, /reads as acreage/);
  s.legal = "ABST 12 TR 3 ACS 22.9"; assert.match(F.ddItems(s).map(x => x.t).join(" | "), /reads as acreage/);
});

// Site checks (screen/checks.js): the dirt answer's limits, the live lookups with mocked agency answers,
// the due diligence rules, and the public copy rules on everything the checks print.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");
const SRC = fs.readFileSync(path.join(__dirname, "..", "screen", "checks.js"), "utf8");

function load(answers = {}){
  const ctx = { console, Math, String, Number, Object, Array, Set, Map, Promise, JSON, Date, isNaN, isFinite, setTimeout, clearTimeout,
    document: { readyState: "complete", addEventListener(){}, getElementById(){ return null; }, querySelector(){ return null; } },
    addEventListener(){}, location: { search: "" }, ON_SITE: false, BASE: "",
    esc: s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])),
    qs: o => Object.entries(o).map(([k,v]) => k + "=" + encodeURIComponent(v)).join("&"),
    fmt: (n, d=0) => n == null || !isFinite(n) ? "–" : Number(n).toLocaleString("en-US", {maximumFractionDigits:d, minimumFractionDigits:d}),
    titleCase: t => String(t||"").toLowerCase().replace(/\b\w/g, c => c.toUpperCase()),
    acTxt: a => String(a), today: () => "Dec 11, 2026", track(){}, withTimeout: p => p, inTract: () => true,
    roadText: r => r.touches ? "A mapped public road runs along the tract" : "No mapped public road touches the tract",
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

test("dirt: sized from lidar, as a range, balanced on site", () => {
  const F = load().__; const d = F.dirtAnswer(site());
  assert.equal(d.ok, true); assert.equal(d.net, 0); assert.ok(d.band[0] < 4200 && d.band[1] > 4200); assert.equal(d.loads, Math.ceil(4200*1.25/14));
});
test("dirt: declines where public data can't size it", () => {
  const F = load().__;
  assert.equal(F.dirtAnswer(site({layers:{...site().layers, terrain:{...site().layers.terrain, grid:{lidar:{gsd:10}}}}})).ok, false, "10 m national model only");
  assert.equal(F.dirtAnswer(site({acres:640})).ok, false, "very large tract");
  assert.equal(F.dirtAnswer(site({layers:{...site().layers, terrain:{...site().layers.terrain, relief:300}}})).ok, false, "steep, broken ground");
  assert.equal(F.dirtAnswer(site({pin:true})).ok, false, "no parcel at a pin");
});
test("live checks: providers, districts, wells and the nearest city from mocked agency answers", async () => {
  const ctx = load({
    "PUCT_Water_CCN": {features:[{attributes:{UTILITY:"NORTH SAMPLE WSC", CCN_NO:"10001"}}]},
    "PUC_CCN_SEWER": {features:[]},
    "TCEQ_Water_Districts": {features:[{attributes:{NAME:"SAMPLE COUNTY MUD 4", TYPE_DESCRIPTION:"Municipal Utility District", STATUS_DESCRIPTION:"Active"}}]},
    "SDMDataAccess": {Table:[["mukey","a","r","why"],["1","0.7","Very limited","Slow water movement"],["2","0.3","Somewhat limited",null]]},
    "NFHL/MapServer/3": {features:[{attributes:{FIRM_PAN:"48113C0465K", EFF_DATE:Date.UTC(2014,6,7), PANEL_TYP:"Printed"}}]},
    "NFHL/MapServer/1": {features:[]},
    "MapServer/1/query": {features:[{attributes:{API:"1"}}]}, "MapServer/2/query": {features:[]}, "MapServer/13/query": {features:[{attributes:{OPERATOR:"SAMPLE PIPELINE CO"}}]},
    "City_Boundaries": {features:[{attributes:{CITY_NAME:"SAMPLEVILLE"}, geometry:{rings:[[[-96.8, 32.6 + 3/69.17], [-96.79, 32.6 + 3/69.17], [-96.79, 32.7]]]}}]}
  });
  const s = site(); ctx.current = s; await ctx.__.runChecks(s);
  const X = s._checks;
  assert.deepEqual([...X.water.water], ["North Sample WSC (CCN 10001)"]); assert.deepEqual([...X.water.sewer], []);
  assert.match(X.water.districts[0], /Sample County MUD 4/);
  assert.equal(X.septic.rating, "Very limited");
  assert.equal(X.flood2.panel, "48113C0465K");
  assert.equal(X.rrc.wells, 1); assert.equal(X.rrc.pipes, 1);
  assert.equal(X.near.nearest, "Sampleville"); assert.ok(Math.abs(X.near.mi - 3) < 0.05);
  assert.equal(s.extra.gov.etj.name, "Sampleville");
  const dd = ctx.__.ddItems(s).map(x => x.t).join(" | ");
  assert.match(dd, /will-serve letter/); assert.doesNotMatch(dd, /septic site evaluation/); // a MUD is mapped: it serves sewer, so no septic advice assert.match(dd, /Sampleville whether the tract is in its ETJ/);
  assert.match(dd, /legal access/); assert.match(dd, /plugging records/); assert.match(dd, /title commitment/);
});
test("a service that doesn't answer says so and nothing is assumed", async () => {
  const ctx = load({}); const s = site(); ctx.current = s; await ctx.__.runChecks(s);
  assert.equal(s._checks.water.status, "fail"); assert.equal(s.extra.gov.etj.name, null);
  assert.match(ctx.__.checksFor(s), /didn't answer this time/);
});
test("public copy rules hold on every check, card line and checklist item", async () => {
  const ctx = load({ "PUCT_Water_CCN": {features:[]}, "PUC_CCN_SEWER": {features:[]}, "TCEQ_Water_Districts": {features:[]} });
  const s = site(); ctx.current = s; await ctx.__.runChecks(s);
  const text = ctx.__.checksFor(s) + JSON.stringify(ctx.__.ddItems(s)) + JSON.stringify(ctx.__.cardLines(s)) + SRC.replace(/\/\*[\s\S]*?\*\//g, "");
  for(const w of [/buildable/i, /\bcertif(y|ied)\b/i, /\bcompliant\b/i, /\$\s?\d/, /\bbusiness days?\b/i])
    assert.doesNotMatch(text.replace(/no flood determination|Nothing here is a professional opinion/gi, ""), w);
  assert.doesNotMatch(ctx.__.checksFor(s), /determination/i);
});

test("outages never read as findings: failed CCN, pipeline and LOMR lookups stay 'not read'", async () => {
  const ctx = load({ "PUCT_Water_CCN": {features:[{attributes:{UTILITY:"SAMPLE WSC"}}]}, "NFHL/MapServer/3": {features:[]}, "Srvs/MapServer/1/query": {features:[]} });
  const s = site(); ctx.current = s; await ctx.__.runChecks(s);
  assert.equal(s._checks.water.sewer, null); assert.equal(s._checks.rrc.pipes, null); assert.equal(s._checks.flood2.lomr, null);
  const dd = ctx.__.ddItems(s).map(x => x.t).join(" | "), html = ctx.__.checksFor(s), card = JSON.stringify(ctx.__.cardLines(s));
  assert.doesNotMatch(dd, /No sewer provider mapped|Pipelines are mapped/);
  assert.match(html, /Pipeline routes not read this time/); assert.match(html, /Map revisions \(LOMR\) not read this time/);
  assert.match(card, /"Sewer","v":"Not read this time"/);
});
test("nearest city: measured to the boundary edge, not only its corners", async () => {
  const lat0 = 32.6 + 0.1/69.17;
  const ctx = load({ "City_Boundaries": {features:[{attributes:{CITY_NAME:"LONGVILLE"}, geometry:{rings:[[[-96.95, lat0], [-96.65, lat0], [-96.65, 32.9], [-96.95, 32.9]]]}}]} });
  const s = site(); ctx.current = s; await ctx.__.runChecks(s);
  assert.ok(s._checks.near.mi < 0.2, "edge 0.1 mi away, corners about 8 mi away: got " + s._checks.near.mi);
});

// Dec 11 live audit fixes
test("no FEMA map reads as unmapped, not as an outage", () => {
  const F = load().__; const s = site({layers:{...site().layers, flood:{status:"none", polys:[]}}}); s._checks = {};
  const html = F.checksFor(s);
  assert.match(html, /No FEMA flood map here/); assert.match(html, /Map Service Center/); assert.match(html, /Unstudied, not cleared/);
  assert.doesNotMatch(html, /FEMA flood map service didn't answer/);
});
test("a listed water district is named as the likely provider, not a private well", () => {
  const F = load().__; const s = site(); s._checks = {water:{status:"ok", water:[], sewer:[], districts:["Sample MUD 4, municipal utility district"]}};
  const html = F.checksFor(s);
  assert.match(html, /Sample MUD 4, municipal utility district, mapped on the tract/); assert.doesNotMatch(html, /Expect a private well/); assert.doesNotMatch(html, /Expect an on-site septic/);
});
test("a septic rating that wasn't read says so", () => {
  const F = load().__; const s = site(); s._checks = {water:{status:"ok", water:[], sewer:[], districts:[]}, septic:{status:"fail", err:"HTTP 302"}};
  assert.match(F.checksFor(s), /septic rating wasn't read this time/);
});
test("dirt: an unanswered lidar catalog asks for a rerun instead of saying there's no lidar", () => {
  const F = load().__; const d = F.dirtAnswer(site({layers:{...site().layers, terrain:{...site().layers.terrain, grid:{lidar:{unknown:true}}}}}));
  assert.equal(d.ok, false); assert.match(d.why, /didn't answer/); assert.doesNotMatch(d.why, /no public lidar/);
});

// Dec 11 Web Ops review fixes
test("inside a city with no CCN: ask the city, no well, no septic, no septic-soil item", () => {
  const F = load().__; const s = site({layers:{...site().layers, juris:{status:"ok", name:"DALLAS"}}});
  s._checks = {water:{status:"ok", water:[], sewer:[], districts:[]}, septic:{status:"ok", rating:"Very limited", share:.8}};
  const html = F.checksFor(s), dd = F.ddItems(s).map(x => x.t).join(" | ");
  assert.match(html, /City of Dallas \(inside city limits\)/); assert.doesNotMatch(html, /private well|on-site septic/);
  assert.match(html, /only matters off sewer/);
  assert.doesNotMatch(dd, /Plan for a well|septic site evaluation|very limited for septic/); assert.match(dd, /Ask the City of Dallas where the nearest water and sewer lines are/);
});
test("a MUD on the tract is the provider and the tax question, not the drainage district", () => {
  const F = load().__; const s = site();
  s._checks = {water:{status:"ok", water:[], sewer:[], districts:["Harris County Flood Control (drainage district)", "Cinco Municipal Utility District 12"]}, septic:{status:"ok", rating:"Very limited", share:.8}};
  const dd = F.ddItems(s).map(x => x.t).join(" | ");
  assert.doesNotMatch(dd, /Plan for a well|septic/i); assert.match(dd, /Ask Cinco Municipal Utility District 12 for a will-serve letter/);
  assert.match(dd, /sits in Cinco Municipal Utility District 12\. Ask for its tax rate/);
});
test("Houston has no zoning: no zoning-district question", () => {
  const F = load().__; const s = site({layers:{...site().layers, juris:{status:"ok", name:"HOUSTON"}}}); s._checks = {};
  const html = F.checksFor(s), dd = F.ddItems(s).map(x => x.t).join(" | ");
  assert.match(html, /Houston has no zoning/); assert.doesNotMatch(html, /confirms the zoning district/);
  assert.doesNotMatch(dd, /Confirm the zoning district/); assert.match(dd, /Houston has no zoning/);
});
test("a published base flood elevation is shown on the flood card", () => {
  const F = load().__; const s = site({layers:{...site().layers, flood:{status:"ok", shareSFHA:1, cover:1, zonesOnTract:["AE"], bfe:{ft:11, datum:"NAVD88"}}}}); s._checks = {};
  assert.match(F.checksFor(s), /Base flood elevation 11 ft \(NAVD 88\)/);
});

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
  assert.match(card, /"Flood","v":"Not read this time/); assert.match(card, /"Road","v":"Not read this time/);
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

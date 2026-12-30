"use strict";
// The sheet drawing itself: it reports only what a source really said, never prints, and never touches the old page.
const {test}=require("node:test"),assert=require("node:assert"),fs=require("fs"),path=require("path"),vm=require("node:vm");
const read=f=>fs.readFileSync(path.join(__dirname,"../screen",f),"utf8"),js=read("lot-draft.js"),css=read("lot-draft.css"),engine=read("screen-webops-dec17.js");
test("every element the drawing uses is on the page",()=>{
  for(const [,id] of js.matchAll(/\bel\("([\w-]+)"\)/g))assert.match(read("lot-map.html"),new RegExp('id="'+id+'"'),id+" is missing");
});
test("the old page does not load it, and it never prints",()=>{
  assert.doesNotMatch(read("webops-dec17.html"),/lot-draft/);assert.match(css,/@media print\{\.dr,\.dr-bar\{display:none!important\}\}/);assert.match(js,/beforeprint/);
});
test("a source is only called settled when it answered, and a failure waits for its second try",()=>{
  const src=js.slice(js.indexOf("  const settled="),js.indexOf("  /* ---- what each record says"));
  const settled=vm.runInNewContext(src+";settled");
  assert.equal(settled({layers:{}},"flood"),false);assert.equal(settled({layers:{flood:{status:"wait"}}},"flood"),false);
  assert.equal(settled({layers:{flood:{status:"fail"}}},"flood"),false);assert.equal(settled({_done:true,layers:{flood:{status:"fail"}}},"flood"),true);
  assert.equal(settled({layers:{flood:{status:"none"}}},"flood"),true);
});
test("the brand styles are screen only, load before the phone rules, and stay off the old page",()=>{
  const brand=read("lot-brand.css"),page=read("lot-map.html");
  assert.match(brand.replace(/\/\*[\s\S]*?\*\//g,"").trim(),/^@media screen\{[\s\S]*\}$/);assert.doesNotMatch(read("webops-dec17.html"),/lot-brand/);
  assert.ok(page.indexOf("lot-report.css")<page.indexOf("lot-brand.css")&&page.indexOf("lot-brand.css")<page.indexOf("lot-phone.css"));
});
test("flat and hilly sites get the same small height stretch, and the label says how much",()=>{
  const {stretch,scaleNote}=vm.runInNewContext(js.slice(js.indexOf("  const STRETCH="),js.indexOf("  function surface("))+";({stretch,scaleNote})");
  assert.equal(stretch(5,700),3);assert.equal(stretch(157,5600),3);
  assert.ok(stretch(600,5600)<3);assert.equal(stretch(5000,5600),1);
  assert.equal(scaleNote(3),"HEIGHT SHOWN 3 TIMES ACTUAL");assert.equal(scaleNote(1.87),"HEIGHT SHOWN 1.9 TIMES ACTUAL");assert.equal(scaleNote(1),"HEIGHT SHOWN TRUE TO SCALE");
});
const soils=(answers)=>{const asked=[];const f=vm.runInNewContext(engine.slice(engine.indexOf("async function fetchSoils("),engine.indexOf("function terrainPhase("))+"\nfetchSoils",
  {CONFIG:{sda:"x"},JSON,Math,getJSON:async(_,o)=>{const q=JSON.parse(o.body).query;asked.push(/SDA_Get_Mupolygonkey/.test(q)?"index":"scan");const a=answers.shift();if(a instanceof Error)throw a;return a}});return {f,asked}};
const ring=[[-96.8,32.7],[-96.79,32.7],[-96.79,32.71],[-96.8,32.7]],good={Table:[["mukey"],["1","74","Trinity clay","2","D","Well drained"]]};
test("soils ask the map index first and fall back to the full scan when it fails or is empty",async()=>{
  let t=soils([good]);assert.equal((await t.f([ring],[[ring]]))[0].name,"Trinity clay");assert.deepEqual(t.asked,["index"]);
  t=soils([new Error("down"),good]);assert.equal((await t.f([ring],[[ring]])).length,1);assert.deepEqual(t.asked,["index","scan"]);
  t=soils([{},good]);await t.f([ring],[[ring]]);assert.deepEqual(t.asked,["index","scan"]);
  t=soils([good]);await t.f([ring]);assert.deepEqual(t.asked,["scan"]);
});

test("a flood shape far larger than the lots gives the same share after it is cut down", () => {
  const Geo = require("../screen/lot-geometry.js"), pc = require("../screen/vendor/polygon-clipping-0.15.7.min.js");
  const lots = Geo.union([[[[0,0],[400,0],[400,300],[0,300],[0,0]]], [[[400,0],[700,0],[700,300],[400,300],[400,0]]]]);
  const big = []; for(let i=0;i<4000;i++) big.push([350+Math.cos(i/4000*2*Math.PI)*9000, 9100+Math.sin(i/4000*2*Math.PI)*9000]); big.push(big[0]);
  const hole = [[100,150],[300,150],[300,250],[100,250],[100,150]], shape = [big, hole];
  const whole = Geo.area(pc.intersection(lots, Geo.polygon(shape)))/Geo.area(lots);
  assert.ok(whole > .3 && whole < .8);
  assert.ok(Math.abs(Geo.share(lots, [shape]) - whole) < 1e-9);
  assert.equal(Geo.share(lots, [[[[9000,9000],[9100,9000],[9100,9100],[9000,9000]]]]), 0);
});

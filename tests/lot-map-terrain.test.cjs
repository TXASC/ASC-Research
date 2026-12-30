const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm"),path=require("node:path");
const e=fs.readFileSync(path.join(__dirname,"../screen/screen-webops-dec17.js"),"utf8"),l=fs.readFileSync(path.join(__dirname,"../screen/lot-map.js"),"utf8");
const view={focus:"overview"}, scope={LAYER_ON:{contours:true},el:()=>({dataset:view}),VIEW:"sheet",fmt:n=>String(Math.round(n))};
const status=vm.runInNewContext(l.slice(l.indexOf("  function terrainStatus("),l.indexOf("  function updateReadiness("))+"\nterrainStatus",scope);
test("terrain distinguishes working, failed, drawn, dimmed, hidden and no contour crossing",()=>{
 let s={layers:{terrain:{status:"wait"}},_terrainPhase:"retrying USGS"};assert.match(status(s).title,/retrying/);
 s.layers.terrain={status:"fail"};assert.equal(status(s).retry,true);assert.equal(status(s).state,"fail");
 const g={lidar:{unknown:true}};s.layers.terrain={status:"ok",grid:g,cellFt:7};assert.equal(status(s).state,"wait");
 s._contourDraw={grid:g,iv:1,count:12};assert.equal(status(s).state,"ok");assert.match(status(s).detail,/not verified/);
 view.focus="flood";assert.equal(status(s).state,"muted");view.focus="overview";scope.LAYER_ON.contours=false;assert.equal(status(s).state,"off");
 scope.LAYER_ON.contours=true;s._contourDraw.count=0;assert.equal(status(s).state,"none");s._contourDraw.count=5;g.lidar={gsd:10};assert.match(status(s).detail,/Coarse elevation/);
});
test("contour geometry is computed once per immutable grid and frame, invalidated when either changes",()=>{
 let calls=0;const scope={frameRelief:()=>12,contourSegs:()=>{calls++;return [[0,0,1,1,1],[0,1,1,2,5]]}};
 const f=vm.runInNewContext(e.slice(e.indexOf("function sheetContourPaths("),e.indexOf("function drawSheet("))+"\nsheetContourPaths",scope);
 const s={frame:[0,0,1,1]},t={grid:{}},T={X:n=>n,Y:n=>n};const a=f(s,t,T);assert.equal(a.count,2);
 for(let i=0;i<20;i++)assert.equal(f(s,t,T),a);assert.equal(calls,1);s.frame[0]=2;assert.notEqual(f(s,t,T),a);assert.equal(calls,2);t.grid={};f(s,t,T);assert.equal(calls,3);
});
test("zero elevation is valid in a map-selected grid, missing value is not",()=>{
 const f=vm.runInNewContext(e.slice(e.indexOf("function terrainCellFeet("),e.indexOf("async function fetchTerrain(site)"))+"\nterrainCellFeet",{FT:3.28084});assert.equal(f(0,true),0);assert.ok(Number.isNaN(f(-9999,true)));assert.ok(Number.isNaN(f(NaN,true)));assert.equal(f(1,true),3.28084);
});

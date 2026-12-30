"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm"),path=require("node:path");
const read=f=>fs.readFileSync(path.join(__dirname,"../screen",f),"utf8"),engine=read("screen-webops-dec17.js"),map=read("lot-map.js"),draft=read("lot-draft.js"),html=read("lot-map.html");
const cut=(s,a,b)=>s.slice(s.indexOf(a),s.indexOf(b,s.indexOf(a)));

test("the map opens on all of Texas, before the screening engine loads",()=>{
  const order=[...html.matchAll(/<script (?:type="lot-later" )?src="([^"?]+)/g)].map(m=>m[1].split("/").pop());
  assert.deepEqual(order.slice(0,2),["leaflet.js","lot-open.js"]);
  const box=JSON.parse(/TEXAS=(\[\[.*?\]\])/.exec(read("lot-open.js"))[1]);
  assert(box[0][0]<=25.85&&box[0][1]<=-106.64&&box[1][0]>=36.5&&box[1][1]>=-93.52);
  assert(!/setView\(\[32\.7948/.test(map));
});
test("the aerial is cached tiles, not one export per move",()=>{assert(!/CONFIG\.imagery/.test(map));assert.match(read("lot-open.js"),/World_Imagery/)});
test("a click from far out zooms in instead of asking for a parcel",()=>{
  const calls=[],run=z=>vm.runInNewContext(cut(map,"function closer(","  async function exactClick")+"\ncloser({lat:32,lng:-97})",{map:{getZoom:()=>z},inTexas:()=>true,center:(p,to)=>calls.push([z,to])});
  assert.equal(run(6.1),true);assert.equal(run(10),true);assert.equal(run(14),true);assert.equal(run(16),false);assert.deepEqual(calls,[[6.1,10],[10,14],[14,17]]);
});
function store(){let now=0;const env={Date:{now:()=>now}};const H=vm.runInNewContext(cut(engine,"const HELD =","/* Public map services")+"\nHELD",env);return {H,later:ms=>{now+=ms}}}
test("answers are held in memory for half an hour, within a size limit",()=>{
  const {H,later}=store();H.put("a","x",10);assert.equal(H.get("a"),"x");later(18e5+1);assert.equal(H.get("a"),null);assert.equal(H.size,0);
  for(let i=0;i<10;i++)H.put("k"+i,i,1e7);assert(H.size<=H.most);assert.equal(H.get("k0"),null);assert.equal(H.get("k9"),9);
  H.put("huge",1,H.most);assert.equal(H.get("huge"),null);
});
test("a repeat read asks nothing; a failed read is asked again; the old page keeps its own cache",async()=>{
  const {H}=store();let asks=0,fail=true;const src=cut(engine,"async function getJSON(","function toast(");
  const env={window:{LotMap:{}},HELD:H,cacheKey:u=>u,cacheGet:async()=>null,cachePut(){},ARC_RE:/$^/,retryable:()=>false,sleep:async()=>{},JSON,Math,fetchOnce:async()=>{asks++;if(fail)throw Error("down");return {j:{n:1},txt:'{"n":1}'}}};
  const get=vm.runInNewContext(src+"\ngetJSON",env);
  await assert.rejects(get("u"));fail=false;const a=await get("u");a.n=9;const b=await get("u");assert.equal(b.n,1);assert.equal(asks,2);
  await get("u",{},1,{cache:false});assert.equal(asks,3);
  env.window.LotMap=null;await get("v");assert.equal(H.get("v"),null);
});
test("line measuring matches the geometry, gaps between runs excluded",()=>{
  const m=vm.runInNewContext(cut(draft,"function measure(","  const clipTo=")+"\nmeasure",{Math});
  const n=d=>({localName:"path",getAttribute:()=>d}),near=(p,q)=>assert(Math.hypot(p[0]-q[0],p[1]-q[1])<1e-6,p+" "+q);
  let r=m(n("M0 0L10 0L10 10"));assert.equal(r.len,20);near(r.at(15),[10,5]);near(r.at(0),[0,0]);near(r.at(20),[10,10]);
  r=m(n("M0 0L10 0L10 10L0 10Z"));assert.equal(r.len,40);near(r.at(35),[0,5]);
  r=m(n("M0 0L10 0M100 0L110 0"));assert.equal(r.len,20);near(r.at(15),[105,0]);
});
test("a cut-short or rejected answer is asked again",async()=>{
  const {H}=store();let asks=0,j={exceededTransferLimit:true};const src=cut(engine,"async function getJSON(","function toast(");
  const get=vm.runInNewContext(src+"\ngetJSON",{window:{LotMap:{}},HELD:H,cacheKey:u=>u,cachePut(){},ARC_RE:/$^/,JSON,Math,fetchOnce:async()=>{asks++;return {j,txt:JSON.stringify(j)}}});
  await get("u");await get("u");assert.equal(asks,2);
  j={features:Array(300)};await get("early");let turn=H.turn;await get("w");await get("w");assert.equal(asks,4);
  H.dropSince(turn);await get("w");assert.equal(asks,5);await get("early");assert.equal(asks,5);
  turn=H.turn;await get("early");H.dropSince(turn);await get("early");assert.equal(asks,6);
  assert.match(engine,/catch\(e\)\{ HELD\.dropSince\(turn\)/);
});

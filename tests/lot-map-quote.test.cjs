"use strict";
// The shorter quote and packet forms ask for everything the longer ones did, and the old page keeps its four steps.
const {test}=require("node:test"),assert=require("node:assert"),fs=require("fs"),path=require("path");
const read=f=>fs.readFileSync(path.join(__dirname,"../screen",f),"utf8"),html=read("lot-map.html"),old=read("webops-dec17.html"),js=read("lot-quote.js"),engine=read("screen-webops-dec17.js");
const fields=(page,id)=>[...new Set([...page.match(new RegExp('<form id="'+id+'"[\\s\\S]*?</form>'))[0].matchAll(/<(?:input|select|textarea)[^>]*\bname="(\w+)"/g)].map(m=>m[1]).filter(n=>n!=="hp_extra"))].sort();   // hp_extra is the spam trap, not an answer
test("no field was dropped from either form",()=>{
  assert.deepEqual(fields(html,"qForm"),["company","email","name","note","phone","prior","records","tract"]);   // need and ta are written by the engine
  assert.deepEqual(fields(html,"reqForm"),["company","email","name","phone","role","withList"]);
  assert.deepEqual(fields(html,"qForm"),fields(old,"qForm"));
});
test("every element the script uses is on the page",()=>{
  for(const [,id] of js.matchAll(/\bel\("([\w-]+)"\)/g))assert.match(html,new RegExp('id="'+id+'"'),id+" is missing");
});
test("the old page does not load it",()=>assert.doesNotMatch(old,/lot-quote/));
test("no numbered step counter on the lot map",()=>assert.doesNotMatch(html,/Step \d of \d|qCount|four short steps/));
test("the ALTA step is passed over for other surveys, in both directions",()=>{
  const src=engine.match(/function qTurn[^\n]+/)[0],make=(need,only)=>new Function("qData","qStep",src+";return qTurn")(()=>({need}),n=>({dataset:n===2&&only?{only:"alta"}:{}}));
  const topo=make("topo",true),alta=make("alta",true),plain=make("topo",false);
  assert.deepEqual([topo(1,1),topo(3,-1),topo(3,1),topo(4,1),topo(1,-1)],[3,1,4,4,1]);
  assert.deepEqual([alta(1,1),alta(3,-1)],[2,2]);assert.deepEqual([plain(1,1),plain(2,1),plain(2,-1)],[2,3,1]);
});

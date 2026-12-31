const {test}=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const read=f=>fs.readFileSync(path.join(__dirname,"../screen",f),"utf8"),html=read("lot-map.html"),open=read("lot-open.js");
test("only the map loads up front; the engine and report wait for Texas",()=>{
  assert.deepEqual([...html.matchAll(/<script src="([^"?]+)/g)].map(m=>m[1].split("/").pop()),["leaflet.js","lot-open.js"]);
  const late=[...html.matchAll(/<script type="lot-later" src="([^"?]+)/g)].map(m=>m[1].split("/").pop());
  assert.ok(late.indexOf("checks-webops-paper.js")<late.indexOf("screen-webops-dec17.js")&&late.indexOf("screen-webops-dec17.js")<late.indexOf("lot-map.js"));
  assert.match(open,/n\.async=false/);
});
test("late scripts start through LotOpen.ready, since DOMContentLoaded has passed",()=>{
  for(const f of ["checks-webops-paper.js","screen-webops-dec17.js","paper-review.js"])assert.match(read(f),/LotOpen\.ready/,f);
  for(const [,f] of html.matchAll(/type="lot-later" src="([^"?]+)/g))if(!/vendor|webops|paper-review/.test(f))assert.doesNotMatch(read(f),/DOMContentLoaded/,f);
});
test("late files resolve from the script's own address, and a shared link loads at once",()=>{assert.match(open,/currentScript/);assert.match(open,/loc\|sketch/)});
test("a slow font server never holds up the engine",()=>assert.match(open,/origin===new URL\(HERE\)\.origin\)jobs\.push/));

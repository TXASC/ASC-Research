"use strict";
// The phone layout drives the desktop page's own controls, so every id it reaches for has to be on the page.
const {test}=require("node:test"),assert=require("node:assert"),fs=require("fs"),path=require("path");
const read=f=>fs.readFileSync(path.join(__dirname,"../screen",f),"utf8"),html=read("lot-map.html"),js=read("lot-phone.js"),css=read("lot-phone.css");
test("every element the phone script uses is on the page",()=>{
  for(const [,id] of js.matchAll(/\bel\("([\w-]+)"\)/g))assert.match(html,new RegExp('id="'+id+'"'),id+" is missing");
});
test("the stylesheet and the script switch at the same screen size, and never on a desktop",()=>{
  const link=html.match(/href="lot-phone\.css[^"]*" media="([^"]+)"/)[1],mq=js.match(/mq=matchMedia\("([^"]+)"\)/)[1];
  assert.equal(link,mq);assert.match(css,/@media screen\{/);
});
test("zoom stays available and the page can be added to a home screen",()=>{
  assert.doesNotMatch(html,/user-scalable=no|maximum-scale/);
  const m=JSON.parse(read("lot-map.webmanifest"));assert.equal(m.display,"standalone");assert.ok(m.start_url.startsWith("lot-map.html"));
  for(const i of m.icons)assert.ok(fs.existsSync(path.join(__dirname,"../screen",i.src)));
});
test("map credits stay on the phone map",()=>{
  assert.match(read("lot-map.js"),/© Esri, Maxar, Earthstar Geographics · Parcels: TxGIO/);
  assert.doesNotMatch(css,/control-attribution\s*\{[^}]*display:none/);
});

test("the resting sheet keeps its limits line and its controls",()=>{
  assert.match(css,/control-attribution::after\{content:"Appraisal lines, not a survey"/);   // the sheet's own line is hidden on a phone
  assert.match(js,/lists\.prepend\(edit\);else head\.append\(edit\)/);                      // Undo and Clear move into the pulled-up list
  assert.match(js,/dragstart",\(\)=>\{if\(on\(\)&&isUp\(\)\)setUp\(false\)/);
});
test("the map behind the clock: page height, resting scroll and switch agree, and it stays off txasc.com",()=>{
  const open=read("lot-open.js"),rise=+open.match(/RISE=(\d+)/)[1];
  assert.match(css,new RegExp("height:calc\\(100dvh \\+ "+(rise+120)+"px\\)"));
  assert.match(open,/runs=!el\("asc-screen"\)&&!navigator\.standalone/);
  assert.match(read("lot-map.js"),/scrollTo\(\{top:window\.LotOpen\?\.rise\?\.\(\)\|\|0/);
});

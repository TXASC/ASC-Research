"use strict";
// The report below the sheet: its script and page agree, it stays off the old page, and it never prints.
const {test}=require("node:test"),assert=require("node:assert"),fs=require("fs"),path=require("path");
const read=f=>fs.readFileSync(path.join(__dirname,"../screen",f),"utf8"),html=read("lot-map.html"),js=read("lot-report.js"),css=read("lot-report.css");
test("every element the report script uses is on the page",()=>{
  for(const [,id] of js.matchAll(/\bel\("([\w-]+)"\)/g))assert.match(html,new RegExp('id="'+id+'"'),id+" is missing");
});
test("the old page does not load it",()=>assert.doesNotMatch(read("webops-dec17.html"),/lot-report/));
test("the screen-only parts never print",()=>{
  const m=css.match(/@media print\{([^{]+)\{display:none!important\}\}/);assert.ok(m);
  for(const c of [".rp-lots",".rp-pic",".rp-sheet"])assert.ok(m[1].split(",").includes(c),c);
});

test("opening the source details does not start a new screen", () => {
  // the engine treats a click inside any [data-open] element as "open this site"
  const src = require("fs").readFileSync(require("path").join(__dirname, "../screen/lot-map.js"), "utf8");
  assert.doesNotMatch(src, /dataset\.open\b/);
});

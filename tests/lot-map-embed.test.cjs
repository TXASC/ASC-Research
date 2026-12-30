"use strict";
// The txasc.com build of the lot map: same page, same scripts, fenced off from the site's own styles.
const {test}=require("node:test"),assert=require("node:assert"),fs=require("fs"),path=require("path"),os=require("os"),{execFileSync}=require("child_process");
const S=path.join(__dirname,"../screen"),read=f=>fs.readFileSync(path.join(S,f),"utf8");
const page=read("lot-map.html"),frag=read("embed/lot-fragment.html"),css=read("embed/lot-embed.css"),head=read("embed/lot-head.html"),foot=read("embed/lot-foot.html"),engine=read("screen-webops-dec17.js");
test("the committed build is what build_lot.py makes from the page today",()=>{
  const t=fs.mkdtempSync(path.join(os.tmpdir(),"lot-"));
  fs.cpSync(S,path.join(t,"screen"),{recursive:true,filter:f=>!/\.(mp4|jpg|png|webp|gif)$/.test(f)});fs.cpSync(path.join(S,"../grade/vendor"),path.join(t,"grade/vendor"),{recursive:true});
  execFileSync("python3",[path.join(t,"screen/embed/build_lot.py")]);
  for(const f of ["lot-embed.css","lot-fragment.html","lot-head.html","lot-foot.html"])assert.equal(fs.readFileSync(path.join(t,"screen/embed",f),"utf8"),read("embed/"+f),f+" is stale: run python3 screen/embed/build_lot.py");
  fs.rmSync(t,{recursive:true});
});
test("the embed fits Webflow's limit and keeps every id the page has inside <main>",()=>{
  assert.ok(frag.length<50000);
  const main=page.slice(page.indexOf("<main>"),page.indexOf("</main>"));
  for(const [,id] of main.matchAll(/\bid="([\w-]+)"/g))assert.ok(frag.includes('id="'+id+'"'),id);
  for(const s of ['class="noprint"','id="toast"','id="lotScrim"','HIFLD and Esri'])assert.ok(frag.includes(s),s);
});
test("scripts keep their order and their late loading",()=>{
  const list=h=>[...h.matchAll(/<script( type="lot-later")? src="([^"?]+)/g)].map(m=>(m[1]||"")+path.basename(m[2])).filter(x=>x!=="lot-site.js");
  assert.deepEqual(list(foot),list(page));
});
test("no rule reaches the site's header, footer or other pages' tags",()=>{
  const bare=css.replace(/\/\*[\s\S]*?\*\//g,"").replace(/@keyframes[^{]+\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g,"").replace(/@(font-face|page|property)[^{]*\{[^}]*\}/g,"");
  const ok=/#asc-screen|\.v2-header|\.v2-footer|Site Screen request|^html(\.lot-browse( body)?)?$|^body[\w.-]*::after$|^\.lot-map-page[\w.-]*::after$|^body\.dry::after$|^html body$/;
  for(const [,sel] of bare.matchAll(/(?:^|[{};])\s*([^{};@]+)\{/g))if(!/#asc-screen/.test(sel))for(const s of sel.split(","))assert.match(s.trim(),ok);
});
test("only txasc.com sends requests and analytics; the staging copy and ?dry=1 never do",()=>{
  const on=engine.match(/const ON_SITE = [^\n]+/)[0],dry=engine.match(/const DRY = [^\n]+/)[0],run=(hostname,search)=>new Function("location",on+"\n"+dry+"\nreturn DRY")({hostname,search});
  assert.equal(run("www.txasc.com",""),false);assert.equal(run("www.txasc.com","?loc=x&dry=1"),true);
  assert.equal(run("txasc.github.io",""),true);assert.equal(run("eviltxasc.com",""),true);
  assert.match(engine,/function track\([^)]*\)\{ if\(DRY\) return;/);
});
test("the public wording never says review, and the staging copy still does",()=>{
  const live=frag.replace(/<(span|li)[^>]*class="[^"]*dry-only[^>]*>[\s\S]*?<\/\1>/g,"");
  assert.doesNotMatch(live,/review only|review copy|review receipt|nothing (is|was) sent/i);assert.match(frag,/dry-only/);
  assert.doesNotMatch(head,/noindex/);
});

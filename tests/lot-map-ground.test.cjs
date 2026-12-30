const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm"),path=require("node:path");
const src=fs.readFileSync(path.join(__dirname,"../screen/lot-ground.js"),"utf8");
const N=64,PX=1e-4;
// a small file laid out the way USGS publishes the 10 m model: one LZW tile, byte steps, ground rising 0.1 m per column
function file(){const rows=Buffer.alloc(N*N*4);for(let y=0;y<N;y++){const r=Buffer.alloc(N*4);for(let x=0;x<N;x++){const c=Buffer.alloc(4);c.writeFloatBE(100+x*.1);for(let k=0;k<4;k++)r[k*N+x]=c[k]}for(let i=N*4-1;i>0;i--)r[i]=(r[i]-r[i-1])&255;r.copy(rows,y*N*4)}
  let bits="";rows.forEach((b,i)=>{if(i%200===0)bits+="100000000";bits+=b.toString(2).padStart(9,"0")});bits+="100000001";bits=bits.padEnd(Math.ceil(bits.length/8)*8,"0");const lzw=Buffer.from(bits.match(/.{8}/g).map(b=>parseInt(b,2)));
  const tags=[[256,3,[N]],[257,3,[N]],[258,3,[32]],[259,3,[5]],[317,3,[3]],[322,3,[N]],[323,3,[N]],[324,4,[20000]],[325,4,[lzw.length]],[339,3,[3]],[33550,12,[PX,PX,0]],[33922,12,[0,0,0,-96.9,32.9,0]]],b=Buffer.alloc(20000+lzw.length);b.write("II*\0","latin1");b.writeUInt32LE(8,4);b.writeUInt16LE(tags.length,8);let far=1000;
  tags.forEach(([t,ty,v],i)=>{const e=10+i*12;b.writeUInt16LE(t,e);b.writeUInt16LE(ty,e+2);b.writeUInt32LE(v.length,e+4);if(ty===12){b.writeUInt32LE(far,e+8);v.forEach(x=>{b.writeDoubleLE(x,far);far+=8})}else if(ty===4)b.writeUInt32LE(v[0],e+8);else b.writeUInt16LE(v[0],e+8)});lzw.copy(b,20000);return b}
const FILE=file(),cut=b=>b.buffer.slice(b.byteOffset,b.byteOffset+b.length);
function load({live,files=true}){const asked=[];const fetch=(u,o={})=>new Promise((yes,no)=>{o.signal?.addEventListener("abort",()=>no(new Error("aborted")));
    if(u==="live"){asked.push("live");const a=live(asked.filter(x=>x==="live").length);if(a==="hang")return;return a?setTimeout(()=>yes({ok:true,status:200,arrayBuffer:async()=>cut(Buffer.concat([Buffer.from("II"),Buffer.alloc(200)]))}),a):no(new Error("down"))}
    asked.push("file");if(!files)return no(new Error("down"));const [,a,z]=o.headers.Range.match(/(\d+)-(\d+)/);yes({status:206,arrayBuffer:async()=>cut(FILE.subarray(+a,+z+1))})});
  const G=vm.runInNewContext(src+"\nLotGround",{fetch,AbortController,setTimeout:(f,ms)=>setTimeout(f,ms/50),clearTimeout,Uint8Array,Float32Array,Int32Array,DataView,ArrayBuffer,Map,Set,Promise,Error,Math,document:{getElementById:()=>null}});
  return {G,asked,site:{frame:[-500,-500,500,500],P:{i:([x,y])=>[-96.8968+x*3e-6,32.8968+y*3e-6]}}}}
const read=(o,better=()=>{})=>o.G.read(o.site,"live",24,24,()=>({fine:true}),better);
test("a quick answer from USGS is used and the 10 m file is never asked for",async()=>{const o=load({live:()=>20});assert.equal((await read(o)).fine,true);await new Promise(r=>setTimeout(r,150));assert.deepEqual(o.asked,["live"])});
test("a slow answer is not hung up on: the 10 m model stands in, then the finer ground follows",async()=>{const o=load({live:()=>400});const got=[];const g=await read(o,f=>got.push(f));
  assert.equal(g.standIn,true);assert.equal(g.sourceFt,34);const mid=12*24;assert.ok(g.z[mid+23]>g.z[mid]);assert.ok(Math.abs(g.z[mid]/3.28084-(100+.1*((-96.8968+(-500+.5*1000/24)*3e-6+96.9)/PX-.5)))<.01);
  await new Promise(r=>setTimeout(r,500));assert.equal(got.length,1);assert.equal(got[0].fine,true)});
test("with the live service down the site still gets its ground",async()=>{const o=load({live:()=>0});assert.equal((await read(o)).standIn,true)});
test("with both down it ends with a failure instead of waiting on",async()=>{const t=Date.now();await assert.rejects(read(load({live:()=>0,files:false})));assert.ok(Date.now()-t<800);await assert.rejects(read(load({live:()=>"hang",files:false})))});
test("no dirt numbers anywhere from the 10 m model, and the sheet preview follows a swap",()=>{const engine=fs.readFileSync(path.join(__dirname,"../screen/screen-webops-dec17.js"),"utf8"),report=fs.readFileSync(path.join(__dirname,"../screen/lot-report.js"),"utf8");
  const row=engine.split("\n").find(l=>l.includes('row("Terrain", t&&')),say=t=>vm.runInNewContext("("+row.trim().replace(/^row\("Terrain", /,"").replace(/,$/,"")+")",{t,fmt:n=>String(Math.round(n)),sig2:n=>n});
  const t={status:"ok",min:1,max:5,relief:4,meanSlope:2,balanceCY:4200,grid:{}};assert.match(say(t),/4200 cubic yards/);t.grid.standIn=true;assert.doesNotMatch(say(t),/cubic yards/);assert.match(say(t),/Nearly level overall\.$/);
  assert.match(report,/if\(done\.grid!==g\)done\.sheet=null/)});

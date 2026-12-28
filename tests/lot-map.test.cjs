const test=require("node:test"),assert=require("node:assert/strict"),G=require("../screen/lot-geometry");
const rect=(x,y,w,h)=>[[x,y],[x+w,y],[x+w,y+h],[x,y+h],[x,y]];
test("shared edge, separated road, corner and line crossing",()=>{
 const a=[rect(0,0,100,100)];
 assert(G.adjoins(a,[rect(100,0,100,100)]));
 assert(!G.adjoins(a,[rect(100,100,100,100)]));
 assert(!G.adjoins(a,[rect(120,0,100,100)]));
 assert(!G.adjoins(a,[rect(50,-100,10,300)]));
 assert(!G.adjoins(a,[rect(104,0,60,100)]));
 assert(!G.adjoins(a,[rect(100,85,60,15)]));
 assert(G.adjoins(a,[rect(100.25,0,60,100)]));
});
test("split removal leaves independent components",()=>{const a=[rect(0,0,100,100)],b=[rect(100,0,100,100)],c=[rect(200,0,100,100)];assert(G.connected([a,b,c]));assert(!G.connected([a,c]));});
test("union deducts overlaps and keeps holes, gaps and disconnected components",()=>{
 assert.equal(G.area(G.union([[rect(0,0,100,100)],[rect(75,0,100,100)]])),17500);
 assert.equal(G.area(G.union([[rect(0,0,100,100),rect(20,20,10,10)]])),9900);
 assert.equal(G.union([[rect(0,0,100,100)],[rect(104,0,60,100)]]).length,2);
 assert.equal(G.area(G.union([[rect(0,0,100,100)],[rect(100,0,100,100)]])),20000);
});
test("narrow parcels are not lost by sampled area",()=>{assert.equal(G.area(G.union([[rect(0,0,10000,10000)],[rect(10000,0,1,10000)]])),100010000)});
test("25 parcels connected; service cap and reported truncation",()=>{const p=Array.from({length:25},(_,i)=>[rect(100*i,0,100,100)]);assert(G.connected(p));assert.equal(G.area(G.union(p)),250000);assert.equal(G.LIMIT,25);assert(G.capped({results:Array(2000)}));assert(G.capped({results:[],exceededTransferLimit:true}));assert(!G.capped({results:Array(1999)}));});
test("positive narrow wetland overlap and union of duplicate evidence",()=>{
 const tract=G.union([[rect(0,0,1000,1000)]]);
 assert.equal(G.share(tract,[[rect(500,0,.2,1000)],[rect(500,0,.2,1000)]]),.0002);
 assert.equal(G.share(tract,[[rect(1000,0,10,1000)]]),0);
});
test("prepared engine site uses the same union, identity count, and counties for 1, 4, 25 parcels",()=>{
 const fs=require("node:fs"),vm=require("node:vm"),src=fs.readFileSync(require("node:path").join(__dirname,"../screen/screen-webops-dec17.js"),"utf8");
 const f=src.slice(src.indexOf("function siteFromSelectedParcels("),src.indexOf("async function screenParcels("));
 const env={LotGeo:G,proj:()=>({f:p=>p,i:p=>p}),centroidLL:()=>({lat:0,lng:0}),insideLL:()=>({lat:1,lng:1}),newSite:o=>({...o}),ac:v=>v/43560,titleCase:x=>x,Date};
 const build=vm.runInNewContext(f+"\nsiteFromSelectedParcels",env);
 for(const n of [1,4,25]){const ps=Array.from({length:n},(_,i)=>({oid:i+10,propId:String(i+100),county:i===0?"Dallas":"Tarrant",ringsLL:[rect(i*100,0,100,100)]}));
 const s=build(ps);assert.equal(s.parcels.length,n);assert.equal(s.added.length,n-1);assert.equal(s.areaSqft,n*10000);assert.equal(s.acres,n*10000/43560);assert.equal(s.counties.length,n===1?1:2);assert.equal(s.oid,10)}
 assert.throws(()=>build(Array.from({length:26},(_,i)=>({oid:i,ringsLL:[rect(i*100,0,100,100)]}))),/25/);
});
test("invalid vertices are rejected; no invented closing edge",()=>assert.throws(()=>G.union([[[[0,0],[10,0],[NaN,10],[0,10],[0,0]]]]),/Invalid/));

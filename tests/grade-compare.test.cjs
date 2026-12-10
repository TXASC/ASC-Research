const test=require('node:test');const a=require('node:assert/strict');
const C=require('../grade/compare.js'), E=require('../grade/engine.js'), X=require('../grade/export.js');
const g=(n,z)=>({nx:n,ny:n,dx:5,dy:5,x0:0,ytop:5*n,z});
test('raises net haul and retains base; no estimate for pond or invalid offset',()=>{
 const grid=g(64,Float32Array.from({length:4096},(_,i)=>600+(i%64)*.05));
 const pad=[[90,90],[180,90],[180,180],[90,180]], base=E.run(grid,pad,{mode:'balance',shrink:.15,swell:.25});
 const scenarios=C.scenarios(E,grid,pad,base,6);
 a.equal(scenarios[1].result,base);
 a.ok(C.isBalanced(base));
 a.ok(scenarios[0].result.netCY<0);a.ok(scenarios[2].result.netCY>0);
 a.equal(scenarios[2].result.finishAtCenter-base.finishAtCenter,.5);
 a.equal(C.isBalanced({params:{mode:'elev'},netCY:15}),false);
 a.deepEqual(C.scenarios(E,grid,pad,{...base,params:{pond:true}},6),[]);
 a.deepEqual(C.scenarios(E,grid,pad,base,25),[]);
});
test('one capped grid; removed peak disappears from all exports',()=>{
 const n=251,z=new Float32Array(n*n).fill(100);z[n+1]=104;
 const grid=X.finalGrid(g(n,z));
 a.ok(grid.nx*grid.ny<=60000);
 a.equal(grid.x0+grid.dx/2,2.5);
 a.equal(grid.ytop-grid.dy/2,5*n-2.5);
 a.equal(X.tinContours(grid,1,(x,y)=>[x,y]).length,0);
 const opts={date:'2026-12-09',lines:['source']};
 const xml=X.landxml(grid,(x,y)=>[x,y],opts);
 const csv=X.csv(grid,(x,y)=>[x,y],{});
 a.equal((xml.match(/<P id=/g)||[]).length,csv.trimEnd().split(/\r?\n/).length-1);
 a.ok(!csv.includes(',104.000,'));
});
test('contours follow valid LandXML triangles, including saddle diagonal',()=>{
 const grid=g(2,new Float32Array([100,104,104,100]));
 const c=X.tinContours(grid,2,(x,y)=>[x*2,y*3]);
 const lines=c.filter(l=>l.z===102);a.equal(lines.length,2);
 const csv=X.csv(grid,(x,y)=>[x*2,y*3],{});
 a.equal(csv.trimEnd().split(/\r?\n/).length,5);
 const missing=g(2,new Float32Array([100,104,NaN,100]));
 a.equal(X.tinContours(missing,2,(x,y)=>[x,y]).filter(l=>l.z===102).length,1);
});

test('DXF declares R2018 survey feet and preserves unscaled State Plane vertices',()=>{
 const dxf=X.dxf([{pts:[[2433500,7027600],[2433504,7027605]],z:512.5,major:true}],(x,y)=>[x,y],{noteAt:[2433500,7027590],lines:['US survey feet'],textH:3});
 a.match(dxf,/\$ACADVER\r\n\s*1\r\nAC1032/);
 a.match(dxf,/\$INSUNITS\r\n\s*70\r\n21/);
 a.match(dxf,/\$INSBASE\r\n\s*10\r\n0\.0\r\n\s*20\r\n0\.0\r\n\s*30\r\n0\.0/);
 a.match(dxf,/\r\n10\r\n2433500\.000\r\n20\r\n7027600\.000/);
});

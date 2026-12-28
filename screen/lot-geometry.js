/* Parcel-only topology. Approximate appraisal geometry, never survey control. */
(function(root, factory){
  const api=factory(typeof module==="object"&&module.exports?require("./vendor/polygon-clipping-0.15.7.min.js"):root.polygonClipping);
  if(typeof module==="object"&&module.exports)module.exports=api; else root.LotGeo=api;
})(typeof globalThis!=="undefined"?globalThis:this, function(pc){
  "use strict";
  const LIMIT=25, GAP_FT=6, AUTO_GAP_FT=0.5, SHARED_FT=20;
  const ringArea=r=>r.reduce((a,p,i)=>{const q=r[(i+1)%r.length];return a+p[0]*q[1]-q[0]*p[1]},0)/2;
  function clean(r){if(!Array.isArray(r)||r.some(p=>!Array.isArray(p)||p.length<2||!p.slice(0,2).every(Number.isFinite)))throw Error("Invalid parcel vertex");const a=r.map(p=>p.slice(0,2));if(a.length<3)throw Error("Invalid parcel geometry");if(a[0][0]!==a.at(-1)[0]||a[0][1]!==a.at(-1)[1])a.push(a[0]);if(a.length<4||Math.abs(ringArea(a))<1e-8)throw Error("Invalid parcel geometry");return a}
  // XOR rings within a parcel preserves holes and disjoint components; union across parcels avoids double-counting.
  const polygon=rs=>pc.xor(...rs.map(r=>[[clean(r)]]));
  const union=parts=>pc.union(...parts.map(polygon));
  const area=mp=>mp.reduce((n,p)=>n+Math.abs(ringArea(p[0]))-p.slice(1).reduce((a,r)=>a+Math.abs(ringArea(r)),0),0);
  const segments=rs=>rs.flatMap(r=>{const c=clean(r),o=[];for(let i=0;i<c.length-1;i++){const p=c[(i+c.length-2)%(c.length-1)],q=c[i],v=c[i+1],a=[q[0]-p[0],q[1]-p[1]],b=[v[0]-q[0],v[1]-q[1]];if(Math.abs(a[0]*b[1]-a[1]*b[0])>1e-8||a[0]*b[0]+a[1]*b[1]<=0)o.push(q)}if(o.length<3)return [];return o.map((p,i)=>[p,o[(i+1)%o.length]])}).filter(([a,b])=>Math.hypot(b[0]-a[0],b[1]-a[1])>1e-8);
  function shared(a,b){
    // Require near-parallel overlapping edge runs, not a corner or a perpendicular crossing.
    const bs=segments(b);let longest=0;
    for(const [p,q] of segments(a)){
      const dx=q[0]-p[0],dy=q[1]-p[1],len=Math.hypot(dx,dy),ux=dx/len,uy=dy/len;
      let intervals=[];
      for(const [r,s] of bs){const vx=s[0]-r[0],vy=s[1]-r[1],vl=Math.hypot(vx,vy);
        if(Math.abs(ux*vy-uy*vx)/vl>0.12)continue;
        if(Math.max(Math.abs((r[0]-p[0])*uy-(r[1]-p[1])*ux),Math.abs((s[0]-p[0])*uy-(s[1]-p[1])*ux))>AUTO_GAP_FT)continue;
        const t=(r[0]-p[0])*ux+(r[1]-p[1])*uy,u=(s[0]-p[0])*ux+(s[1]-p[1])*uy;
        const lo=Math.max(0,Math.min(t,u)),hi=Math.min(len,Math.max(t,u));if(hi>lo)intervals.push([lo,hi]);
      }
      intervals.sort((x,y)=>x[0]-y[0]);let start=-Infinity,end=-Infinity;for(const [lo,hi] of intervals){if(lo>end+1e-7){start=lo;end=hi}else end=Math.max(end,hi);longest=Math.max(longest,end-start)}
    }
    return longest;
  }
  const adjoins=(a,b)=>Math.min(shared(a,b),shared(b,a))>=SHARED_FT;
  function connected(parts){if(parts.length<2)return true;const seen=new Set([0]),queue=[0];while(queue.length){const i=queue.shift();for(let j=0;j<parts.length;j++)if(!seen.has(j)&&adjoins(parts[i],parts[j])){seen.add(j);queue.push(j)}}return seen.size===parts.length}
  function share(subject,layers){if(!layers.length)return 0;const a=area(subject);if(!(a>0))throw Error("Invalid subject area");const intersections=layers.map(r=>pc.intersection(subject,polygon(r))).filter(x=>x.length);return intersections.length?Math.min(1,area(pc.union(...intersections))/a):0}
  // One appraisal record can cover land in several places. Groups its rings (in feet) into pieces that share a line, holes kept with their outline.
  function pieces(rs){
    if(rs.length<2)return [rs.map((_,i)=>i)];
    const shape=rs.map(r=>[[clean(r)]]),size=rs.map(r=>Math.abs(ringArea(clean(r)))),box=rs.map(r=>{const x=r.map(p=>p[0]),y=r.map(p=>p[1]);return [Math.min(...x),Math.min(...y),Math.max(...x),Math.max(...y)]});
    const root=rs.map((_,i)=>i),find=i=>root[i]===i?i:(root[i]=find(root[i]));
    for(let i=0;i<rs.length;i++)for(let j=i+1;j<rs.length;j++){
      const a=box[i],b=box[j];if(find(i)===find(j)||a[2]<b[0]-1||b[2]<a[0]-1||a[3]<b[1]-1||b[3]<a[1]-1)continue;
      if(area(pc.intersection(shape[i],shape[j]))>1e-3*Math.min(size[i],size[j])||adjoins([rs[i]],[rs[j]]))root[find(j)]=find(i);
    }
    const groups=new Map();rs.forEach((_,i)=>{const k=find(i);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(i)});return [...groups.values()];
  }
  const capped=r=>!!r.exceededTransferLimit||(r.results||[]).length>=2000;
  return {LIMIT,GAP_FT,AUTO_GAP_FT,SHARED_FT,polygon,union,area,share,adjoins,connected,pieces,capped};
});

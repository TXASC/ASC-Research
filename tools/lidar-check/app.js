/* Public lidar check: the USGS 3DEP ground model in 3D, draped with today's aerial, plus the collection facts. */
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
shell();

let renderer, scene, camera, controls, mesh, outline, grid, exag = 2, spin = true, raf;
const view = $("#view");

function setup(){
  if(renderer) return;
  renderer = new THREE.WebGLRenderer({antialias:true, alpha:true}); renderer.setPixelRatio(Math.min(2, devicePixelRatio));
  view.prepend(renderer.domElement);
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(40, 1.6, 1, 100000);
  controls = new OrbitControls(camera, renderer.domElement); controls.enableDamping = true; controls.maxPolarAngle = Math.PI*0.48;
  controls.addEventListener("start", ()=>{ spin = false; $("#spin").setAttribute("aria-pressed", "false"); });
  scene.add(new THREE.HemisphereLight(0xffffff, 0x334455, 1.1));
  const sun = new THREE.DirectionalLight(0xffffff, 1.4); sun.position.set(-1, 1.4, 0.8); scene.add(sun);
  const resize = ()=>{ const w = view.clientWidth, h = view.clientHeight; renderer.setSize(w, h, false); camera.aspect = w/h; camera.updateProjectionMatrix(); };
  new ResizeObserver(resize).observe(view); resize();
  const loop = ()=>{ raf = requestAnimationFrame(loop); if(spin && !matchMedia("(prefers-reduced-motion: reduce)").matches) controls.autoRotate = true, controls.autoRotateSpeed = 0.6; else controls.autoRotate = false; controls.update(); renderer.render(scene, camera); };
  loop();
}
view.querySelectorAll("[data-x]").forEach(b=>b.addEventListener("click", ()=>{ exag = +b.dataset.x; view.querySelectorAll("[data-x]").forEach(x=>x.setAttribute("aria-pressed", x===b)); if(mesh) mesh.scale.z = exag, outline && (outline.scale.z = exag); }));
$("#spin").addEventListener("click", ()=>{ spin = !spin; $("#spin").setAttribute("aria-pressed", spin); });
$("#slide").addEventListener("input", e=>{ $("#then").style.clipPath = `inset(0 ${100 - e.target.value}% 0 0)`; });

function hillshade(g, canvas){
  canvas.width = g.W; canvas.height = g.H; const ctx = canvas.getContext("2d"), im = ctx.createImageData(g.W, g.H);
  const dx = (g.b[0]-g.a[0])*Math.cos((g.a[1]+g.b[1])/2*Math.PI/180)*364000/g.W, dy = (g.b[1]-g.a[1])*364000/g.H;
  const az = 315*Math.PI/180, alt = 45*Math.PI/180;
  for(let j=0;j<g.H;j++) for(let i=0;i<g.W;i++){
    const z = (x,y)=>{ const v = g.z[Math.min(g.H-1,Math.max(0,y))*g.W + Math.min(g.W-1,Math.max(0,x))]; return isNaN(v) ? g.z[j*g.W+i] : v; };
    const p = (z(i+1,j)-z(i-1,j))/(2*dx), q = (z(i,j-1)-z(i,j+1))/(2*dy);
    const slope = Math.atan(5*Math.hypot(p,q)), aspect = Math.atan2(q, -p);
    let v = Math.cos(alt)*Math.cos(slope) + Math.sin(alt)*Math.sin(slope)*Math.cos(az - aspect); v = Math.max(0, Math.min(1, v));
    const k = (j*g.W+i)*4, c = 25 + Math.pow(v, 1.6)*230; im.data[k] = c; im.data[k+1] = c*1.01; im.data[k+2] = c*1.04; im.data[k+3] = 255;
  }
  ctx.putImageData(im, 0, 0);
}

wireLocator({form:$("#form"), input:$("#loc"), status:$("#status"), button:$("#go"), onSite: async (site, raw)=>{
  const [parcel, L] = await Promise.all([parcelAt(site).catch(()=>null), lidarAt(site).catch(()=>[])]);
  const P = proj(site), rings = parcel && parcel.rings.length ? parcel.rings : null;
  let b = rings ? bbox(rings.map(r=>r.map(P.f))) : [-400,-400,400,400];
  const cx = (b[0]+b[2])/2, cy = (b[1]+b[3])/2, half = Math.max(700, Math.max(b[2]-b[0], b[3]-b[1])*0.85);
  const box = [cx-half*1.6, cy-half, cx+half*1.6, cy+half], a = P.i([box[0], box[1]]), c = P.i([box[2], box[3]]);
  const g = await demGrid(a, c, 240);
  $("#out").hidden = false; setup();
  // terrain mesh in feet around the center
  if(mesh){ scene.remove(mesh); mesh.geometry.dispose(); } if(outline){ scene.remove(outline); } if(grid) scene.remove(grid);
  const Wf = box[2]-box[0], Hf = box[3]-box[1];
  let lo = Infinity; for(const v of g.z) if(!isNaN(v)) lo = Math.min(lo, v);
  const geo = new THREE.PlaneGeometry(Wf, Hf, g.W-1, g.H-1), pos = geo.attributes.position;
  for(let k=0;k<pos.count;k++){ const v = g.z[k]; pos.setZ(k, isNaN(v) ? 0 : v - lo); }
  geo.computeVertexNormals();
  const tex = await new Promise(res=>{ const ld = new THREE.TextureLoader(); ld.setCrossOrigin("anonymous"); ld.load(imageryUrl(a, c, 2048, Math.round(2048*Hf/Wf)), t=>{ t.colorSpace = THREE.SRGBColorSpace; res(t); }, undefined, ()=>res(null)); });
  mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial(tex ? {map:tex, roughness:0.95} : {color:0x8a9a7a, roughness:0.9}));
  mesh.rotation.x = -Math.PI/2; mesh.scale.z = exag; scene.add(mesh);
  if(rings){
    const pts = []; for(const r of rings) for(const ll of r){ const [x,y] = P.f(ll), i = Math.round((x-box[0])/Wf*(g.W-1)), j = Math.round((box[3]-y)/Hf*(g.H-1));
      const z = g.z[Math.max(0,Math.min(g.H-1,j))*g.W + Math.max(0,Math.min(g.W-1,i))]; pts.push(new THREE.Vector3(x-cx, y-cy, (isNaN(z)?0:z-lo)+3)); }
    outline = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({color:0xff4a3d, linewidth:2}));
    outline.rotation.x = -Math.PI/2; outline.scale.z = exag; scene.add(outline);
  }
  camera.position.set(0, half*1.3, half*2.1); controls.target.set(0, 0, 0); spin = true; $("#spin").setAttribute("aria-pressed","true");
  L.forEach(x=>x.ql = x.ql ? String(x.ql).replace(/\s+/g,"") : x.ql); const top = L[0];
  $("#hud").textContent = top ? `Public lidar, flown ${top.year}` : "Public elevation model";
  // then and now
  hillshade(g, $("#then")); $("#now").src = imageryUrl(a, c, 1280, Math.round(1280*Hf/Wf)); $("#thenLbl").textContent = top ? `Lidar, ${top.year}` : "Lidar";
  // facts
  const yr = new Date().getFullYear(), age = top && top.year ? yr - top.year : null;
  const QL = {QL0:"very dense (QL0)", QL1:"dense (QL1)", QL2:"standard (QL2)", QL3:"coarse (QL3)"};
  $("#facts").innerHTML = top ? `<h3>The public lidar here</h3><div class="big">Flown ${top.year}${age != null ? `, ${age} ${age === 1 ? "year" : "years"} ago` : ""}</div>
    <p>${top.ql ? "Point density: " + (QL[top.ql] || esc(top.ql)) + ". " : ""}${top.gsd ? `Ground model about ${fmt(top.gsd*FT, 1)} ft per cell.` : ""}</p>
    <p class="small">${age >= 5 ? `That's older than five years. Anything graded, built or cleared since ${top.year} isn't in it.` : "It's fairly recent, but grading since then won't show."} Public lidar is good for early planning. It doesn't show curbs, inverts, finished floors or utilities, and it isn't tied to your project's control.</p>
    <table class="tbl coll small"><tr><th>Collection</th><th>Flown</th><th>Quality</th></tr>${L.slice(0,4).map(x=>`<tr><td>${esc(String(x.project||"").replace(/_/g," "))}</td><td>${x.year||"–"}</td><td>${esc(x.ql||"–")}</td></tr>`).join("")}</table>
    <div class="src">USGS 3D Elevation Program (3DEP) index and elevation service. Shown for planning, not as a survey.</div>`
    : `<h3>The public lidar here</h3><p>No 3DEP lidar collection is indexed at this point. The 3D view uses the best public elevation model available, which may be coarse.</p>`;
  $("#close").innerHTML = `<h3>Need current ground?</h3><p class="small muted">We capture the site by drone and on the ground in the same visit, and deliver a surface your engineer can design on, tied to the project's coordinates. Your quote includes the scope and a delivery date.</p>
    <a class="btn btn-red" href="${quoteHref("aerial", raw, "Public lidar check: " + (top ? "flown " + top.year + " " + (top.ql||"") : "no index"))}">Request a drone and lidar quote</a>
    <p class="small" style="margin:10px 0 0"><a href="../cut-fill/?loc=${encodeURIComponent(raw)}">Estimate pad cut and fill here</a></p>`;
}});

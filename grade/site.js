/* ASC Site Grade Check: site tools. Pure functions, no network and no page, so Node tests cover them.
   Units: feet, square feet, cubic yards. Local plane feet: x east, y north (the same frame as engine.js).
   - drainage: finished slope, how much of the pad's edge has ground running back toward it, where water leaves
   - walls: retaining wall estimate where the side slopes can't fit inside a limit line or a setback
   - confidence: one High / Medium / Low rating with its reasons, used on the screen, the brief and the request
   - share links: every area and setting packed into the URL hash, nothing stored anywhere
   - several areas: site totals, and one shared raise or drop that balances the whole site
   - import: KML, GeoJSON and DXF outlines; LandXML TIN and CSV point surfaces, laid onto the ground grid */
(function(root){
"use strict";

const CY = 27;
const E = root.GradeEngine || (typeof require === "function" ? require("./engine.js") : null);

/* walk the outline's edges at about `step` ft; yields the point, the outward normal and the length it stands for */
function perimeter(pad, step){
  const out = [], n = pad.length, test = 0.5;
  for(let i = 0; i < n; i++){
    const [x1, y1] = pad[i], [x2, y2] = pad[(i + 1) % n], L = Math.hypot(x2 - x1, y2 - y1); if(!L) continue;
    const m = Math.max(1, Math.round(L / step)), tx = (x2 - x1) / L, ty = (y2 - y1) / L;
    let nx = ty, ny = -tx; // right-hand normal; flip it if it points into the outline
    const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
    if(E.inPoly(mx + nx * test, my + ny * test, pad)){ nx = -nx; ny = -ny; }
    for(let t = 0; t < m; t++){ const f = (t + 0.5) / m; out.push({x: x1 + (x2 - x1) * f, y: y1 + (y2 - y1) * f, nx, ny, len: L / m}); }
  }
  return out;
}
function finishFn(res){
  const p = res.params, [cx, cy] = res.center, s = (p.slopePct || 0) / 100, az = (p.slopeAz || 0) * Math.PI / 180;
  const ux = Math.sin(az), uy = Math.cos(az), T = res.finishAtCenter;
  return (x, y) => T - s * ((x - cx) * ux + (y - cy) * uy);
}

/* Drainage screening for a pad (not a pond).
   look: how far out to read the natural ground (ft). Ground there higher than the pad edge sends runoff toward the pad. */
function drainage(res, look){
  if(!res || !res.ok || res.params.pond) return null;
  const g = res.prep.grid, pad = res.prep.pad, F = finishFn(res); look = look || 25;
  let toward = 0, total = 0, out = null;
  for(const q of perimeter(pad, Math.max(g.dx, 2))){
    const zf = F(q.x, q.y), ox = q.x + q.nx * look, oy = q.y + q.ny * look, zo = E.sample(g, ox, oy);
    if(!(zo === zo)) continue;
    total += q.len; if(zo > zf + 0.5) toward += q.len; // half a foot of rise, so a level pad on level ground doesn't count
    if(!out || zo < out.z) out = {x: ox, y: oy, z: zo};
  }
  const slopePct = res.params.slopePct || 0;
  return {slopePct, flat: slopePct < 1, towardShare: total ? toward / total : 0, outlet: out};
}

/* Retaining walls. limit: a polygon (parcel line, local ft) the side slopes must stay inside, or null.
   setback: ft from the outline the slopes may use, when there is no limit polygon. Heights are retained height only. */
function walls(res, limit, setback){
  if(!res || !res.ok || res.params.pond) return null;
  const g = res.prep.grid, p = res.params, pad = res.prep.pad, F = finishFn(res);
  let length = 0, maxH = 0, face = 0, side = null;
  const sides = {}, dir = (nx, ny) => ["north", "east", "south", "west"][Math.round(((Math.atan2(nx, ny) * 180 / Math.PI) + 360) % 360 / 90) % 4];
  for(const q of perimeter(pad, Math.max(g.dx, 2))){
    const ze = E.sample(g, q.x, q.y); if(!(ze === ze)) continue;
    const zf = F(q.x, q.y) - (p.section || 0), h = zf - (ze - (p.topsoil || 0)); // + fill, - cut at the pad edge
    if(Math.abs(h) < 0.25) continue;
    const H = h > 0 ? p.fillH : p.cutH, need = Math.abs(h) * H;
    let room;
    if(limit && limit.length >= 3){
      if(!E.inPoly(q.x, q.y, limit)) room = 0;
      else { room = Infinity; // distance along the outward normal to the limit line
        for(let i = 0, n = limit.length; i < n; i++){
          const [ax, ay] = limit[i], [bx, by] = limit[(i + 1) % n], ex = bx - ax, ey = by - ay, den = q.nx * ey - q.ny * ex;
          if(Math.abs(den) < 1e-12) continue;
          const t = ((ax - q.x) * ey - (ay - q.y) * ex) / den, u = ((ax - q.x) * q.ny - (ay - q.y) * q.nx) / den;
          if(t >= 0 && u >= 0 && u <= 1 && t < room) room = t;
        }
      }
    } else room = setback != null && isFinite(setback) ? Math.max(0, setback) : Infinity;
    if(need <= room) continue;
    const wh = Math.abs(h) - room / H; if(wh <= 0) continue;
    length += q.len; face += wh * q.len; if(wh > maxH) maxH = wh;
    const s = dir(q.nx, q.ny); sides[s] = (sides[s] || 0) + q.len;
  }
  for(const k in sides) if(!side || sides[k] > sides[side]) side = k;
  return {length, maxH, faceSqft: face, side};
}

/* One rating for the whole answer. f: {src, year, now, noData, clipped, water, steep, floodBelow} */
function confidence(f){
  const why = []; let score = 3;
  if(f.src === "coarse"){ score = 1; why.push("No public lidar here; the 10 m model misses small grade changes."); }
  else if(f.src === "unknown"){ score = Math.min(score, 2); why.push("The USGS lidar index didn't answer, so the source isn't confirmed."); }
  else if(f.year && f.now){ const age = f.now - f.year; if(age > 8){ score--; why.push(`The lidar was flown in ${f.year}, ${age} years ago.`); } else why.push(`Lidar flown in ${f.year}.`); }
  if(f.noData > 0.05){ score = 1; why.push("Part of the outline has no elevation data."); }
  if(f.clipped){ score = Math.min(score, 1); why.push("The side slopes run past the area read, so the yards are low."); }
  if(f.water > 0.25){ score = 1; why.push("Much of the outline is at water level; lidar can't see under water."); }
  if(f.steep > 0.3){ score--; why.push("Steep ground: small outline changes move the yards a lot."); }
  if(f.floodBelow){ score = Math.min(score, 2); why.push("The finished grade sits below FEMA's base flood elevation."); }
  score = Math.max(1, Math.min(3, score));
  return {level: ["Low", "Medium", "High"][score - 1], score, why};
}

/* Share links: JSON in the URL hash as base64url. Coordinates to 6 decimals (about 4 inches). */
function b64e(s){ const b = typeof Buffer !== "undefined" ? Buffer.from(s, "utf8").toString("base64") : btoa(unescape(encodeURIComponent(s))); return b.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); }
function b64d(s){ s = s.replace(/-/g, "+").replace(/_/g, "/"); while(s.length % 4) s += "="; return typeof Buffer !== "undefined" ? Buffer.from(s, "base64").toString("utf8") : decodeURIComponent(escape(atob(s))); }
const r6 = v => Math.round(v * 1e6) / 1e6;
function encodeShare(state){
  const o = {v: 1, areas: state.areas.map(a => ({o: a.outline.map(([lat, lng]) => [r6(lat), r6(lng)]), p: a.params})), s: state.settings || {}, opt: state.option || "Base"};
  return "g=" + b64e(JSON.stringify(o));
}
function decodeShare(hash){
  const m = /(?:^|[#&])g=([A-Za-z0-9_-]+)/.exec(hash || ""); if(!m) return null;
  let o; try { o = JSON.parse(b64d(m[1])); } catch(_){ return null; }
  if(!o || o.v !== 1 || !Array.isArray(o.areas) || !o.areas.length || o.areas.length > 8) return null;
  const ok = pt => Array.isArray(pt) && pt.length === 2 && pt.every(Number.isFinite) && Math.abs(pt[0]) <= 90 && Math.abs(pt[1]) <= 180;
  const areas = [];
  for(const a of o.areas){
    if(!a || !Array.isArray(a.o) || a.o.length < 3 || a.o.length > 200 || !a.o.every(ok)) return null;
    areas.push({outline: a.o, params: a.p && typeof a.p === "object" ? a.p : {}});
  }
  return {areas, settings: o.s && typeof o.s === "object" ? o.s : {}, option: ["Lower", "Base", "Higher"].includes(o.opt) ? o.opt : "Base"};
}

/* Several areas */
function siteTotals(results){
  const t = {cutCY: 0, fillCY: 0, netCY: 0, looseCY: 0, padSqft: 0, clipped: false};
  for(const r of results){ if(!r || !r.ok) continue; t.cutCY += r.cutCY; t.fillCY += r.fillCY; t.netCY += r.netCY; t.padSqft += r.padSqft; t.clipped = t.clipped || r.slopesClipped; }
  return t;
}
/* netAt(delta) -> the whole site's net bank yards with every area raised by delta ft. Net rises with delta. */
function balanceTogether(netAt, span){
  span = span || 30; let lo = -span, hi = span, a = netAt(lo), b = netAt(hi);
  if(!(a <= 0 && b >= 0)) return null;
  for(let it = 0; it < 50 && hi - lo > 0.002; it++){ const m = (lo + hi) / 2, v = netAt(m); if(v > 0){ hi = m; b = v; } else { lo = m; a = v; } }
  return b > a ? lo - a * (hi - lo) / (b - a) : (lo + hi) / 2;
}

/* Import: outlines */
function parseKML(text){
  const m = /<(?:\w+:)?coordinates>([\s\S]*?)<\/(?:\w+:)?coordinates>/i.exec(text || ""); if(!m) return null;
  const pts = m[1].trim().split(/\s+/).map(t => t.split(",").map(Number)).filter(a => a.length >= 2 && Number.isFinite(a[0]) && Number.isFinite(a[1])).map(([lng, lat]) => [lat, lng]);
  return closeRing(pts);
}
function parseGeoJSON(text){
  let o; try { o = JSON.parse(text); } catch(_){ return null; }
  const geo = o.type === "FeatureCollection" ? (o.features.find(f => f.geometry && /Polygon/.test(f.geometry.type)) || {}).geometry : o.type === "Feature" ? o.geometry : o;
  if(!geo) return null;
  const ring = geo.type === "Polygon" ? geo.coordinates[0] : geo.type === "MultiPolygon" ? geo.coordinates[0][0] : null;
  return ring ? closeRing(ring.map(([lng, lat]) => [lat, lng])) : null;
}
/* first closed LWPOLYLINE or POLYLINE; returns [[easting, northing]] in the drawing's units */
function parseDXF(text){
  // every polyline in the file; the outline is the closed one on an outline-type layer, else the largest closed one
  const lines = String(text || "").split(/\r?\n/).map(s => s.trim()), pairs = [], found = [];
  for(let i = 0; i + 1 < lines.length; i += 2) pairs.push([lines[i], lines[i + 1]]);
  for(let i = 0; i < pairs.length; i++){
    if(pairs[i][0] !== "0" || !/^(LWPOLYLINE|POLYLINE)$/.test(pairs[i][1])) continue;
    const heavy = pairs[i][1] === "POLYLINE", pts = []; let x = null, layer = "", flag = 0, k = i + 1;
    for(; k < pairs.length; k++){
      const [c, v] = pairs[k];
      if(c === "0" && (!heavy || v === "SEQEND")) break; // an LWPOLYLINE ends at the next entity; a POLYLINE at SEQEND
      if(c === "8" && !layer) layer = v;
      if(c === "70" && !pts.length) flag = +v || 0;
      if(c === "10") x = +v;
      if(c === "20" && x != null){ pts.push([x, +v]); x = null; }
    }
    const raw = heavy ? pts.filter((q, n) => n > 0 || q[0] || q[1]) : pts; // a POLYLINE header carries a 0,0 point
    const a = raw[0], b = raw[raw.length - 1], shut = (flag & 1) || (raw.length > 3 && Math.abs(a[0] - b[0]) < 1e-6 && Math.abs(a[1] - b[1]) < 1e-6);
    const ring = closeRing(raw); if(ring) found.push({ring, layer, shut, area: Math.abs(ringArea(ring))});
    i = k;
  }
  if(!found.length) return null;
  const named = found.filter(f => /OUTLINE|BOUND|LIMIT|PAD|SITE|LOT|PARCEL/i.test(f.layer) && !/CONTOUR/i.test(f.layer));
  const pool = named.length ? named : found.filter(f => f.shut && !/CONTOUR/i.test(f.layer));
  const pick = (pool.length ? pool : found.filter(f => f.shut)).sort((p, q) => q.area - p.area)[0];
  return pick ? pick.ring : (found.length === 1 ? found[0].ring : null);
}
function ringArea(r){ let a = 0; for(let i = 0; i < r.length; i++){ const [x1, y1] = r[i], [x2, y2] = r[(i + 1) % r.length]; a += x1 * y2 - x2 * y1; } return a / 2; }
function closeRing(pts){
  if(!pts || pts.length < 3) return null;
  const a = pts[0], b = pts[pts.length - 1]; if(Math.abs(a[0] - b[0]) < 1e-9 && Math.abs(a[1] - b[1]) < 1e-9) pts = pts.slice(0, -1);
  return pts.length >= 3 ? pts : null;
}

/* Import: surfaces. LandXML TIN -> {pts: [[e, n, z]], faces: [[i, j, k]]}; CSV P,N,E,Z -> {pts} */
function parseLandXML(text){
  const ids = new Map(), pts = [], faces = [];
  const pre = /<(?:\w+:)?P\s[^>]*id\s*=\s*"([^"]+)"[^>]*>\s*([-\d.eE+]+)[\s,]+([-\d.eE+]+)[\s,]+([-\d.eE+]+)\s*<\/(?:\w+:)?P>/g;
  let m; while((m = pre.exec(text))){ const n = +m[2], e = +m[3], z = +m[4]; if([n, e, z].every(Number.isFinite)){ ids.set(m[1], pts.length); pts.push([e, n, z]); } }
  const fre = /<(?:\w+:)?F(?:\s[^>]*)?>\s*(\S+)\s+(\S+)\s+(\S+)\s*<\/(?:\w+:)?F>/g;
  while((m = fre.exec(text))){ const f = [m[1], m[2], m[3]].map(k => ids.get(k)); if(f.every(v => v != null)) faces.push(f); }
  return pts.length >= 3 && faces.length ? {pts, faces} : null;
}
function parseCSVPoints(text){
  const pts = [];
  for(const line of String(text || "").split(/\r?\n/)){
    const c = line.split(/[,\t]/).map(s => s.trim()); if(c.length < 4) continue;
    const n = +c[1], e = +c[2], z = +c[3]; if([n, e, z].every(Number.isFinite)) pts.push([e, n, z]);
  }
  return pts.length >= 3 ? {pts} : null;
}
/* Lay a surface onto the ground grid. toLocal(e, n) -> [x, y] local ft. Returns Float32Array (NaN where no surface). */
function surfaceGrid(grid, surf, toLocal){
  const {nx, ny, dx, dy, x0, ytop} = grid, out = new Float32Array(nx * ny).fill(NaN);
  const P = surf.pts.map(([e, n, z]) => { const [x, y] = toLocal(e, n); return [x, y, z]; });
  if(surf.faces){
    for(const [a, b, c] of surf.faces){
      const A = P[a], B = P[b], C = P[c], den = (B[1] - C[1]) * (A[0] - C[0]) + (C[0] - B[0]) * (A[1] - C[1]);
      if(Math.abs(den) < 1e-9) continue;
      const i0 = Math.max(0, Math.floor((Math.min(A[0], B[0], C[0]) - x0) / dx)), i1 = Math.min(nx - 1, Math.ceil((Math.max(A[0], B[0], C[0]) - x0) / dx));
      const j0 = Math.max(0, Math.floor((ytop - Math.max(A[1], B[1], C[1])) / dy)), j1 = Math.min(ny - 1, Math.ceil((ytop - Math.min(A[1], B[1], C[1])) / dy));
      for(let j = j0; j <= j1; j++) for(let i = i0; i <= i1; i++){
        const x = x0 + (i + 0.5) * dx, y = ytop - (j + 0.5) * dy;
        const w1 = ((B[1] - C[1]) * (x - C[0]) + (C[0] - B[0]) * (y - C[1])) / den, w2 = ((C[1] - A[1]) * (x - C[0]) + (A[0] - C[0]) * (y - C[1])) / den, w3 = 1 - w1 - w2;
        if(w1 >= -1e-9 && w2 >= -1e-9 && w3 >= -1e-9) out[j * nx + i] = w1 * A[2] + w2 * B[2] + w3 * C[2];
      }
    }
    return out;
  }
  // points: average per cell, then fill single-cell gaps from neighbors (two passes); no reach past the points' spacing
  const sum = new Float64Array(nx * ny), cnt = new Uint32Array(nx * ny);
  for(const [x, y, z] of P){ const i = Math.floor((x - x0) / dx), j = Math.floor((ytop - y) / dy); if(i < 0 || j < 0 || i >= nx || j >= ny) continue; sum[j * nx + i] += z; cnt[j * nx + i]++; }
  for(let k = 0; k < out.length; k++) if(cnt[k]) out[k] = sum[k] / cnt[k];
  for(let pass = 0; pass < 2; pass++){
    const prev = out.slice();
    for(let j = 0; j < ny; j++) for(let i = 0; i < nx; i++){
      const k = j * nx + i; if(prev[k] === prev[k]) continue; let s = 0, c = 0;
      for(const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]){ const ii = i + di, jj = j + dj; if(ii < 0 || jj < 0 || ii >= nx || jj >= ny) continue; const v = prev[jj * nx + ii]; if(v === v){ s += v; c++; } }
      if(c >= 2) out[k] = s / c;
    }
  }
  return out;
}
/* Surface minus ground inside `pad` (or everywhere they overlap when pad is null): + raise (fill), - lower (cut). */
function surfaceDiff(grid, surfZ, pad){
  const {nx, ny, dx, dy, x0, ytop, z} = grid, cell = dx * dy, depth = new Float32Array(nx * ny).fill(NaN);
  let up = 0, down = 0, cells = 0, maxUp = 0, maxDown = 0;
  for(let j = 0; j < ny; j++) for(let i = 0; i < nx; i++){
    const k = j * nx + i, a = surfZ[k], b = z[k]; if(!(a === a && b === b)) continue;
    if(pad && !E.inPoly(x0 + (i + 0.5) * dx, ytop - (j + 0.5) * dy, pad)) continue;
    const d = a - b; depth[k] = d; cells++;
    if(d > 0){ up += d * cell; if(d > maxUp) maxUp = d; } else { down -= d * cell; if(-d > maxDown) maxDown = -d; }
  }
  return {fillCY: up / CY, cutCY: down / CY, sqft: cells * cell, maxUp, maxDown, depth};
}

const api = {perimeter, drainage, walls, confidence, encodeShare, decodeShare, siteTotals, balanceTogether,
  parseKML, parseGeoJSON, parseDXF, parseLandXML, parseCSVPoints, surfaceGrid, surfaceDiff};
if(typeof module !== "undefined" && module.exports) module.exports = api; else root.GradeSite = api;
})(typeof window !== "undefined" ? window : globalThis);

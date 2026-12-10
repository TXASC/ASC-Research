/* ASC Site Grade Check: volume engine.
   Pure functions, no network and no page. The page hands in a ground grid and an outline, and gets back numbers.
   Units: feet for lengths and elevations, square feet for areas, cubic yards for volumes.
   Coordinates are local plane feet: x to the east, y to the north.

   Conventions (stated on the result card):
   - Cut is in-place (bank) yards. Fill is compacted yards.
   - Import or export (bank yards) = fill / (1 - shrink) - cut. Positive means import, negative means export.
   - Loose yards (what a truck carries) = bank yards x (1 + swell).
   - Topsoil is stripped across the pad and the side slopes, and is not counted as usable fill. */
(function(root){
"use strict";

const CY = 27;

function centroid(poly){
  let a = 0, cx = 0, cy = 0;
  for(let i = 0, n = poly.length; i < n; i++){
    const [x1, y1] = poly[i], [x2, y2] = poly[(i + 1) % n], f = x1 * y2 - x2 * y1;
    a += f; cx += (x1 + x2) * f; cy += (y1 + y2) * f;
  }
  if(Math.abs(a) < 1e-9){ const m = poly.reduce((s, p) => [s[0] + p[0], s[1] + p[1]], [0, 0]); return [m[0] / poly.length, m[1] / poly.length]; }
  return [cx / (3 * a), cy / (3 * a)];
}
function polyArea(poly){
  let a = 0; for(let i = 0, n = poly.length; i < n; i++){ const [x1, y1] = poly[i], [x2, y2] = poly[(i + 1) % n]; a += x1 * y2 - x2 * y1; }
  return Math.abs(a) / 2;
}
function inPoly(x, y, poly){
  let c = false;
  for(let i = 0, j = poly.length - 1; i < poly.length; j = i++){
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if(((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) c = !c;
  }
  return c;
}
// nearest point on the outline's edges: [distance, px, py]
function nearestOnPoly(x, y, poly){
  let best = Infinity, bx = 0, by = 0;
  for(let i = 0, n = poly.length; i < n; i++){
    const [x1, y1] = poly[i], [x2, y2] = poly[(i + 1) % n], vx = x2 - x1, vy = y2 - y1, L = vx * vx + vy * vy;
    let t = L ? ((x - x1) * vx + (y - y1) * vy) / L : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
    const px = x1 + t * vx, py = y1 + t * vy, d = (x - px) * (x - px) + (y - py) * (y - py);
    if(d < best){ best = d; bx = px; by = py; }
  }
  return [Math.sqrt(best), bx, by];
}

/* The finished surface: target elevation at the outline's centroid, flat or sloped one way.
   slopeAz is the compass direction the surface falls toward, in degrees (0 north, 90 east). */
function surfaceFn(pad, p){
  const [cx, cy] = centroid(pad), s = (p.slopePct || 0) / 100, az = (p.slopeAz || 0) * Math.PI / 180;
  const ux = Math.sin(az), uy = Math.cos(az); // unit vector pointing downhill
  return (x, y, T) => T - s * ((x - cx) * ux + (y - cy) * uy);
}

/* Precompute what does not depend on the target elevation: which cells are inside, how far each outside cell is
   from the outline, and where the nearest outline point is. Run once per outline, then solve many targets fast. */
function prepare(grid, pad){
  const {nx, ny, dx, dy, x0, ytop} = grid, N = nx * ny;
  const inside = new Uint8Array(N), dist = new Float32Array(N), bx = new Float32Array(N), by = new Float32Array(N);
  for(let j = 0; j < ny; j++) for(let i = 0; i < nx; i++){
    const k = j * nx + i, x = x0 + (i + 0.5) * dx, y = ytop - (j + 0.5) * dy;
    const [d, px, py] = nearestOnPoly(x, y, pad); dist[k] = d; bx[k] = px; by[k] = py;
    if(inPoly(x, y, pad)) inside[k] = 1; // inside: dist is the distance in from the edge, and bx/by the nearest edge point (ponds use both)
  }
  return {grid, pad, inside, dist, bx, by, area: polyArea(pad), center: centroid(pad)};
}

const DEFAULTS = {mode: "elev", target: null, slopePct: 0, slopeAz: 180, section: 0, topsoil: 0, cutH: 3, fillH: 3, shrink: 0.15, swell: 0.25};

/* One solve at finished-grade elevation T (at the centroid). Fills the depth array when asked
   (fill positive, cut negative, NaN where nothing changes) so the page can draw the heat map. */
function solveAt(prep, p, T, wantDepth){
  const {grid, inside, dist, bx, by} = prep, {nx, ny, dx, dy, z} = grid, N = nx * ny, cell = dx * dy;
  const surf = surfaceFn(prep.pad, p), sec = p.section || 0, top = p.topsoil || 0;
  const cutK = p.cutH > 0 ? 1 / p.cutH : Infinity, fillK = p.fillH > 0 ? 1 / p.fillH : Infinity;
  const depth = wantDepth ? new Float32Array(N).fill(NaN) : null;
  let lowest = Infinity, storage = 0, cut = 0, fill = 0, strip = 0, padCut = 0, padFill = 0, slopeCut = 0, slopeFill = 0, disturbed = 0, edge = false, padCells = 0, padNoData = 0;
  for(let j = 0; j < ny; j++) for(let i = 0; i < nx; i++){
    const k = j * nx + i, zk = z[k];
    if(inside[k] && p.pond){
      padCells++;
      if(!(zk === zk)){ padNoData++; continue; }
      // pond: side slopes run down inward from the outline (top of bank) to the bottom at T; never fills
      const e = zk - top, ze = sample(grid, bx[k], by[k]), rimZ = (ze === ze ? ze : zk) - top;
      let bowl = rimZ - dist[k] * cutK; if(bowl < T) bowl = T;
      const des = bowl < e ? bowl : e, d = des - e;
      strip += top * cell; disturbed += cell;
      if(d < 0){ cut -= d * cell; padCut -= d * cell; }
      if(des < lowest) lowest = des;
      if(p.rim != null && p.rim > des) storage += (p.rim - des) * cell;
      if(depth) depth[k] = d < 0 ? d : NaN;
      continue;
    }
    if(inside[k]){
      padCells++;
      if(!(zk === zk)){ padNoData++; continue; } // NaN check
      const x = grid.x0 + (i + 0.5) * dx, y = grid.ytop - (j + 0.5) * dy;
      const sub = surf(x, y, T) - sec, e = zk - top, d = sub - e;
      strip += top * cell; disturbed += cell;
      if(d > 0){ fill += d * cell; padFill += d * cell; } else { cut -= d * cell; padCut -= d * cell; }
      if(depth) depth[k] = d;
      continue;
    }
    if(!(zk === zk) || p.pond) continue;
    const dp = surf(bx[k], by[k], T) - sec, e = zk - top, d0 = dist[k];
    let d = 0;
    if(e > dp){ const s = dp + d0 * cutK; if(e > s) d = s - e; }       // cut slope rises away from the pad
    else { const s = dp - d0 * fillK; if(s > e) d = s - e; }            // fill slope falls away from the pad
    if(d !== 0){
      strip += top * cell; disturbed += cell;
      if(d > 0){ fill += d * cell; slopeFill += d * cell; } else { cut -= d * cell; slopeCut -= d * cell; }
      if(depth) depth[k] = d;
      if(i === 0 || j === 0 || i === nx - 1 || j === ny - 1) edge = true;
    }
  }
  const shrink = p.shrink || 0, swell = p.swell || 0;
  const cutCY = cut / CY, fillCY = fill / CY, netCY = fillCY / (1 - shrink) - cutCY;
  return {T, cutCY, fillCY, netCY, looseCY: Math.abs(netCY) * (1 + swell), stripCY: strip / CY,
    padCutCY: padCut / CY, padFillCY: padFill / CY, slopeCutCY: slopeCut / CY, slopeFillCY: slopeFill / CY,
    disturbedSqft: disturbed, storageCF: storage, slopesClipped: edge, padNoDataShare: padCells ? padNoData / padCells : 1,
    pondLowest: isFinite(lowest) ? lowest : null, depth}; // pondLowest: the deepest point the pond actually reaches (side slopes may meet first)
}

function groundStats(prep){
  const {grid, inside} = prep, z = grid.z; let mn = Infinity, mx = -Infinity, sum = 0, n = 0;
  for(let k = 0; k < z.length; k++) if(inside[k] && z[k] === z[k]){ const v = z[k]; if(v < mn) mn = v; if(v > mx) mx = v; sum += v; n++; }
  return n ? {min: mn, max: mx, mean: sum / n, relief: mx - mn, cells: n} : null;
}

/* Balance: the finished-grade elevation where import = 0 (fill / (1 - shrink) = cut). Net rises with T, so bisect. */
function balance(prep, p){
  const g = groundStats(prep); if(!g) return null;
  let lo = g.min - 40 - (p.section || 0), hi = g.max + 40;
  for(let it = 0; it < 60; it++){
    const mid = (lo + hi) / 2, r = solveAt(prep, p, mid, false);
    if(r.netCY > 0) hi = mid; else lo = mid;
    if(hi - lo < 0.005) break;
  }
  const a = solveAt(prep, p, lo, false).netCY, b = solveAt(prep, p, hi, false).netCY;
  // Locally interpolate the zero crossing inside the verified bracket.
  if(a <= 0 && b >= 0 && b > a) return lo - a * (hi - lo) / (b - a);
  return (lo + hi) / 2;
}

// lowest existing ground along the outline edge (a pond's top of bank spills there first)
function rimLow(grid, pad){
  let lo = Infinity; const step = Math.min(grid.dx, grid.dy);
  for(let i = 0, n = pad.length; i < n; i++){
    const [x1, y1] = pad[i], [x2, y2] = pad[(i + 1) % n], L = Math.hypot(x2 - x1, y2 - y1), m = Math.max(1, Math.ceil(L / step));
    for(let t = 0; t <= m; t++){ const z = sample(grid, x1 + (x2 - x1) * t / m, y1 + (y2 - y1) * t / m); if(z === z && z < lo) lo = z; }
  }
  return isFinite(lo) ? lo : null;
}
// true when two edges that don't share a corner cross
function selfIntersects(poly){
  const n = poly.length, cr = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  for(let i = 0; i < n; i++) for(let j = i + 1; j < n; j++){
    if(j === i + 1 || (i === 0 && j === n - 1)) continue;
    const a = poly[i], b = poly[(i + 1) % n], c = poly[j], d = poly[(j + 1) % n];
    const d1 = cr(c, d, a), d2 = cr(c, d, b), d3 = cr(a, b, c), d4 = cr(a, b, d);
    if(((d1 > 0) !== (d2 > 0)) && ((d3 > 0) !== (d4 > 0)) && d1 && d2 && d3 && d4) return true;
  }
  return false;
}
// average width: twice the area over the perimeter (a long strip W wide reads close to W)
function meanWidth(poly){ let P = 0; for(let i = 0; i < poly.length; i++){ const a = poly[i], b = poly[(i + 1) % poly.length]; P += Math.hypot(b[0] - a[0], b[1] - a[1]); } return P ? 2 * polyArea(poly) / P : 0; }

function run(grid, pad, params){
  const p = Object.assign({}, DEFAULTS, params || {});
  const prep = prepare(grid, pad), ground = groundStats(prep);
  if(!ground) return {ok: false, reason: "no ground data inside the outline"};
  let T;
  if(p.pond){ p.rim = rimLow(grid, pad); if(p.rim == null) return {ok: false, reason: "no ground data on the outline"}; T = p.target != null && isFinite(p.target) ? p.target : p.rim - (p.depth || 0); }
  else T = p.mode === "balance" ? balance(prep, p) : p.target;
  if(T == null || !isFinite(T)) return {ok: false, reason: "no finished grade"};
  // grade limits (balance only): the lowest and highest finish allowed at the center; say when one set the grade
  let limitHit = null;
  if(!p.pond && p.mode === "balance"){
    if(p.minT != null && isFinite(p.minT) && T < p.minT){ T = p.minT; limitHit = "min"; }
    if(p.maxT != null && isFinite(p.maxT) && T > p.maxT){ T = p.maxT; limitHit = limitHit ? "both" : "max"; }
  }
  const r = solveAt(prep, p, T, true), cov = coverage(prep, p, T);
  return Object.assign({ok: true, params: p, ground, padSqft: prep.area, center: prep.center, finishAtCenter: T, limitHit, prep}, r, cov);
}

/* Coverage of the grading area. The grading area is the outline plus a band as wide as a side slope could run:
   the relief to bridge (the larger of 10 ft and the most the known ground in the band sits above or below the
   finished edge) times the flatter side slope, plus two cells. The band widens until the known ground inside it
   needs no more. Any cell in it without ground data could hold work this data can't see, so it's a gap; no
   elevation is assumed for it. Gaps farther out than the band can't change the work. */
const RELIEF_MIN = 10;
function coverage(prep, p, T){
  const {grid, inside, dist, bx, by} = prep, {nx, ny, dx, dy, z} = grid, N = nx * ny, cell = dx * dy, step = Math.max(dx, dy);
  const H = p.pond ? (p.cutH || 0) : Math.max(p.cutH || 0, p.fillH || 0), surf = surfaceFn(prep.pad, p), sec = p.section || 0, top = p.topsoil || 0;
  const rise = new Float32Array(N).fill(NaN); // how far known ground sits from the finished edge it would tie to
  if(!p.pond) for(let k = 0; k < N; k++) if(!inside[k] && z[k] === z[k]) rise[k] = Math.abs(z[k] - top - (surf(bx[k], by[k], T) - sec));
  let band = RELIEF_MIN * H + 2 * step;
  for(let it = 0; it < 8 && !p.pond; it++){
    let r = RELIEF_MIN; for(let k = 0; k < N; k++) if(dist[k] <= band && rise[k] > r) r = rise[k];
    const next = r * H + 2 * step; if(next <= band) break; band = next;
  }
  if(p.pond) band = 0; // a pond's slopes run inside its outline
  let gap = 0, gapIn = 0, area = 0, reachesEdge = false;
  for(let j = 0; j < ny; j++) for(let i = 0; i < nx; i++){
    const k = j * nx + i, inArea = inside[k] || dist[k] <= band; if(!inArea) continue;
    area++; if(!(z[k] === z[k])){ gap++; if(inside[k]) gapIn++; }
    if(i === 0 || j === 0 || i === nx - 1 || j === ny - 1) reachesEdge = true;
  }
  // the band runs past the area read when its distance from the outline exceeds the outline's distance to the grid edge
  return {gradingBandFt: band, gradingAreaSqft: area * cell, coverageGapSqft: gap * cell, coverageGapInsideSqft: gapIn * cell,
    gradingAreaPastRead: reachesEdge && band > 0, incomplete: gap > 0 || (reachesEdge && band > 0)};
}

/* Section A-A' from a to b (local ft): existing ground, finished grade over the pad, side slopes outside. */
function section(res, a, b, n){
  const {prep, params: p, finishAtCenter: T} = res, g = prep.grid, surf = surfaceFn(prep.pad, p);
  n = n || 200; const L = Math.hypot(b[0] - a[0], b[1] - a[1]), out = [];
  const cutK = p.cutH > 0 ? 1 / p.cutH : Infinity, fillK = p.fillH > 0 ? 1 / p.fillH : Infinity;
  for(let s = 0; s <= n; s++){
    const t = s / n, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t, e = sample(g, x, y);
    let d = null;
    if(inPoly(x, y, prep.pad)) d = p.pond ? (e === e ? (([di, px, py]) => { const ze = sample(g, px, py), rz = (ze === ze ? ze : e) - (p.topsoil || 0); return Math.min(Math.max(T, rz - di * cutK), e - (p.topsoil || 0)); })(nearestOnPoly(x, y, prep.pad)) : null) : surf(x, y, T);
    else if(p.pond) d = null;
    else if(e === e){
      const [dist, px, py] = nearestOnPoly(x, y, prep.pad), dp = surf(px, py, T) - (p.section || 0), et = e - (p.topsoil || 0);
      if(et > dp){ const sv = dp + dist * cutK; if(et > sv) d = sv; }
      else { const sv = dp - dist * fillK; if(sv > et) d = sv; }
    }
    out.push({s: t * L, ground: e === e ? e : null, grade: d});
  }
  return out;
}
function sample(g, x, y){ // bilinear
  const fx = (x - g.x0) / g.dx - 0.5, fy = (g.ytop - y) / g.dy - 0.5, i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j;
  const at = (ii, jj) => (ii < 0 || jj < 0 || ii >= g.nx || jj >= g.ny) ? NaN : g.z[jj * g.nx + ii];
  const a = at(i, j), b = at(i + 1, j), c = at(i, j + 1), d = at(i + 1, j + 1);
  if([a, b, c, d].some(v2 => !(v2 === v2))) return at(Math.round(fx), Math.round(fy));
  return a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v;
}

/* Contours by marching squares, joined into polylines. Returns [{z, pts:[[x,y],...], closed}]. */
function contours(grid, interval, clip){
  const {nx, ny, dx, dy, x0, ytop, z} = grid; let mn = Infinity, mx = -Infinity;
  for(const v of z) if(v === v){ if(v < mn) mn = v; if(v > mx) mx = v; }
  if(!isFinite(mn)) return [];
  const X = i => x0 + (i + 0.5) * dx, Y = j => ytop - (j + 0.5) * dy, out = [];
  for(let lev = Math.ceil(mn / interval) * interval; lev <= mx; lev += interval){
    const segs = [];
    for(let j = 0; j < ny - 1; j++) for(let i = 0; i < nx - 1; i++){
      const a = z[j * nx + i], b = z[j * nx + i + 1], c = z[(j + 1) * nx + i + 1], d = z[(j + 1) * nx + i];
      if(!(a === a && b === b && c === c && d === d)) continue;
      if(clip && !clip(X(i) + dx / 2, Y(j) - dy / 2)) continue;
      const idx = (a >= lev ? 8 : 0) | (b >= lev ? 4 : 0) | (c >= lev ? 2 : 0) | (d >= lev ? 1 : 0);
      if(idx === 0 || idx === 15) continue;
      const e = (p, q, xp, yp, xq, yq) => { const t = (lev - p) / (q - p); return [xp + (xq - xp) * t, yp + (yq - yp) * t]; };
      const top = () => e(a, b, X(i), Y(j), X(i + 1), Y(j)), right = () => e(b, c, X(i + 1), Y(j), X(i + 1), Y(j + 1));
      const bot = () => e(d, c, X(i), Y(j + 1), X(i + 1), Y(j + 1)), left = () => e(a, d, X(i), Y(j), X(i), Y(j + 1));
      switch(idx){
        case 1: case 14: segs.push([left(), bot()]); break;
        case 2: case 13: segs.push([bot(), right()]); break;
        case 3: case 12: segs.push([left(), right()]); break;
        case 4: case 11: segs.push([top(), right()]); break;
        case 6: case 9: segs.push([top(), bot()]); break;
        case 7: case 8: segs.push([left(), top()]); break;
        case 5: segs.push([left(), top()]); segs.push([bot(), right()]); break;
        case 10: segs.push([top(), right()]); segs.push([left(), bot()]); break;
      }
    }
    for(const line of joinSegments(segs)) out.push({z: lev, pts: line.pts, closed: line.closed});
  }
  return out;
}
function joinSegments(segs){
  const key = p => p[0].toFixed(3) + "," + p[1].toFixed(3), ends = new Map(), used = new Uint8Array(segs.length), lines = [];
  segs.forEach((s, i) => { for(const p of s){ const k = key(p); if(!ends.has(k)) ends.set(k, []); ends.get(k).push(i); } });
  const next = (p, skip) => { const l = ends.get(key(p)) || []; for(const i of l) if(!used[i] && i !== skip) return i; return -1; };
  for(let i = 0; i < segs.length; i++){
    if(used[i]) continue; used[i] = 1; const pts = [segs[i][0], segs[i][1]];
    for(let dir = 0; dir < 2; dir++){
      for(;;){
        const tail = dir ? pts[0] : pts[pts.length - 1], n2 = next(tail, -1); if(n2 < 0) break; used[n2] = 1;
        const s = segs[n2], other = key(s[0]) === key(tail) ? s[1] : s[0];
        if(dir) pts.unshift(other); else pts.push(other);
      }
    }
    lines.push({pts, closed: pts.length > 3 && key(pts[0]) === key(pts[pts.length - 1])});
  }
  return lines;
}

/* Haul: loads, round-trip time, truck-days. Cost only when the user enters their own price per yard. */
function haul(looseCY, h){
  if(!isFinite(looseCY) || looseCY < 0) looseCY = 0;
  const truck = h.truckCY || 14, loads = Math.ceil(looseCY / truck);
  const cycleMin = (h.loadMin || 15) + 2 * (h.miles || 5) / (h.mph || 25) * 60;
  const tripsPerTruckDay = Math.max(1, Math.floor((h.hours || 9) * 60 / cycleMin));
  const truckDays = loads / tripsPerTruckDay, days = truckDays / Math.max(1, h.trucks || 1);
  return {loads, cycleMin, tripsPerTruckDay, truckDays, days, cost: h.pricePerCY ? h.pricePerCY * h.bankCY : null};
}

/* Shrink and swell defaults from the dominant soil texture (typical published ranges; a geotechnical report sets the real ones). */
const SOIL_FACTORS = {
  clay: {shrink: 0.20, swell: 0.30, label: "clay"},
  loam: {shrink: 0.15, swell: 0.25, label: "loam or silt"},
  sand: {shrink: 0.10, swell: 0.12, label: "sand or gravel"},
  rock: {shrink: -0.05, swell: 0.50, label: "rock"}
};
function soilClass(name){
  const s = String(name || "").toLowerCase();
  if(/rock|limestone|chalk|bedrock/.test(s) && !/clay|loam/.test(s)) return "rock";
  if(/clay/.test(s)) return "clay";
  if(/sand|gravel/.test(s) && !/loam/.test(s)) return "sand";
  return "loam";
}

const api = {rimLow, selfIntersects, meanWidth, centroid, polyArea, inPoly, nearestOnPoly, prepare, solveAt, groundStats, balance, run, section, sample, contours, haul, SOIL_FACTORS, soilClass, DEFAULTS};
if(typeof module !== "undefined" && module.exports) module.exports = api; else root.GradeEngine = api;
})(typeof window !== "undefined" ? window : globalThis);

const test = require('node:test'); const a = require('node:assert/strict');
const E = require('../grade/engine.js'), S = require('../grade/site.js'), X = require('../grade/export.js');
const grid = (n, f, d = 5) => { const z = new Float32Array(n * n); for(let j = 0; j < n; j++) for(let i = 0; i < n; i++) z[j * n + i] = f(i * d + d / 2, n * d - (j * d + d / 2)); return {nx: n, ny: n, dx: d, dy: d, x0: 0, ytop: n * d, z}; };
const sq = (x0, y0, w) => [[x0, y0], [x0 + w, y0], [x0 + w, y0 + w], [x0, y0 + w]];

test('grade limits hold balance inside the min and max, and say which one set it', () => {
  const g = grid(80, (x, y) => 600 + x * 0.05), pad = sq(150, 150, 100);
  const free = E.run(g, pad, {mode: 'balance'});
  const held = E.run(g, pad, {mode: 'balance', minT: free.finishAtCenter + 1});
  a.equal(held.limitHit, 'min'); a.ok(Math.abs(held.finishAtCenter - free.finishAtCenter - 1) < 1e-9); a.ok(held.netCY > 0);
  a.equal(E.run(g, pad, {mode: 'balance', maxT: free.finishAtCenter - 1}).limitHit, 'max');
  a.equal(E.run(g, pad, {mode: 'elev', target: 590, minT: 600}).limitHit, null); // limits apply to balance only
});

test('drainage: a pad in a bowl takes water from every side; one on a hill sheds it', () => {
  const bowl = grid(80, (x, y) => 600 + 0.002 * ((x - 200) ** 2 + (y - 200) ** 2)), hill = grid(80, (x, y) => 620 - 0.002 * ((x - 200) ** 2 + (y - 200) ** 2));
  const pad = sq(170, 170, 60);
  const db = S.drainage(E.run(bowl, pad, {mode: 'elev', target: 601})), dh = S.drainage(E.run(hill, pad, {mode: 'elev', target: 619}));
  a.ok(db.towardShare > 0.95); a.ok(dh.towardShare < 0.05); a.equal(db.flat, true);
  a.equal(S.drainage(E.run(hill, pad, {mode: 'elev', target: 619, slopePct: 2})).flat, false);
});

test('walls: a 4 ft fill with 5 ft of room at 3:1 needs walls about 2.33 ft tall all round', () => {
  const g = grid(80, () => 600), pad = sq(150, 150, 100), r = E.run(g, pad, {mode: 'elev', target: 604, fillH: 3});
  const w = S.walls(r, null, 5);
  a.ok(Math.abs(w.maxH - (4 - 5 / 3)) < 1e-6); a.ok(Math.abs(w.length - 400) < 1e-6); a.ok(Math.abs(w.faceSqft - 400 * (4 - 5 / 3)) < 1e-4);
  a.equal(S.walls(r, null, 12).length, 0); // 12 ft of room fits a 4 ft fill at 3:1
  const lim = sq(140, 140, 120); // the parcel line 10 ft out on every side
  a.ok(Math.abs(S.walls(r, lim, null).maxH - (4 - 10 / 3)) < 1e-6);
});

test('confidence: lidar is High; old lidar drops; coarse, clipped or water is Low', () => {
  a.equal(S.confidence({src: 'lidar', year: 2019, now: 2026}).level, 'High');
  a.equal(S.confidence({src: 'lidar', year: 2010, now: 2026}).level, 'Medium');
  a.equal(S.confidence({src: 'coarse'}).level, 'Low');
  a.equal(S.confidence({src: 'lidar', year: 2020, now: 2026, clipped: true}).level, 'Low');
  a.equal(S.confidence({src: 'lidar', year: 2020, now: 2026, floodBelow: true}).level, 'Medium');
  a.ok(S.confidence({src: 'lidar', year: 2020, now: 2026, water: 0.5}).why.length >= 2);
});

test('share links round-trip and refuse junk', () => {
  const st = {areas: [{outline: [[32.75, -97.33], [32.751, -97.33], [32.751, -97.329]], params: {mode: 'balance', cutH: 3}}], settings: {truckCY: 14}, option: 'Higher'};
  const back = S.decodeShare('#' + S.encodeShare(st));
  a.deepEqual(back.areas[0].outline, st.areas[0].outline); a.equal(back.option, 'Higher'); a.equal(back.settings.truckCY, 14);
  a.equal(S.decodeShare('#g=bm90IGpzb24'), null); a.equal(S.decodeShare(''), null);
  a.equal(S.decodeShare('#' + S.encodeShare({areas: [{outline: [[1, 2], [3, 4]], params: {}}]})), null);
});

test('several areas: totals add up and one shared change balances the site', () => {
  const g = grid(100, (x, y) => 600 + x * 0.04), A = sq(60, 200, 80), B = sq(300, 200, 80);
  const net = d => S.siteTotals([E.run(g, A, {mode: 'elev', target: 602 + d}), E.run(g, B, {mode: 'elev', target: 612 + d})]).netCY;
  const d = S.balanceTogether(net); a.ok(Math.abs(net(d)) < 1);
  a.equal(S.balanceTogether(() => 5), null);
});

test('import: KML, GeoJSON, LWPOLYLINE and POLYLINE outlines', () => {
  a.deepEqual(S.parseKML('<kml><Polygon><outerBoundaryIs><LinearRing><coordinates>-97.3,32.7,0 -97.2,32.7,0 -97.2,32.8,0 -97.3,32.7,0</coordinates></LinearRing></outerBoundaryIs></Polygon></kml>'), [[32.7, -97.3], [32.7, -97.2], [32.8, -97.2]]);
  a.deepEqual(S.parseGeoJSON(JSON.stringify({type: 'Feature', geometry: {type: 'Polygon', coordinates: [[[-97.3, 32.7], [-97.2, 32.7], [-97.2, 32.8], [-97.3, 32.7]]]}})), [[32.7, -97.3], [32.7, -97.2], [32.8, -97.2]]);
  const lw = ['0', 'LWPOLYLINE', '8', '0', '90', '3', '70', '1', '10', '100.5', '20', '200', '10', '150', '20', '200', '10', '150', '20', '260', '0', 'ENDSEC'].join('\n');
  a.deepEqual(S.parseDXF(lw), [[100.5, 200], [150, 200], [150, 260]]);
  const heavy = ['0', 'POLYLINE', '8', '0', '66', '1', '10', '0', '20', '0', '30', '0', '70', '1', '0', 'VERTEX', '10', '1', '20', '2', '0', 'VERTEX', '10', '3', '20', '2', '0', 'VERTEX', '10', '3', '20', '5', '0', 'SEQEND'].join('\r\n');
  a.deepEqual(S.parseDXF(heavy), [[1, 2], [3, 2], [3, 5]]);
  a.equal(S.parseDXF('0\nLINE\n10\n1\n20\n1\n0\nEOF'), null);
});

test('import: a LandXML surface the tool exported lays back onto the grid exactly', () => {
  const g = grid(40, (x, y) => 500 + x * 0.1 + y * 0.05, 5);
  const xml = X.landxml(g, (x, y) => [x + 1000, y + 2000], {date: '2026-12-10', lines: ['test']});
  const surf = S.parseLandXML(xml); a.ok(surf.faces.length > 100);
  const z = S.surfaceGrid(g, surf, (e, n) => [e - 1000, n - 2000]);
  let worst = 0, filled = 0; for(let k = 0; k < z.length; k++) if(z[k] === z[k]){ filled++; worst = Math.max(worst, Math.abs(z[k] - g.z[k])); }
  a.ok(filled > 0.9 * z.length); a.ok(worst < 1e-3);
  const up = S.surfaceDiff(g, z.map(v => v + 1), sq(50, 50, 100));
  a.ok(Math.abs(up.fillCY - 100 * 100 / 27) < 100 * 100 / 27 * 0.06); a.equal(up.cutCY, 0);
});

test('import: CSV points in the tool\'s own P,N,E,Z,D format', () => {
  const g = grid(30, () => 700, 5), csv = X.csv(g, (x, y) => [x, y], {code: 'T'});
  const pts = S.parseCSVPoints(csv); a.equal(pts.pts.length, 900);
  const z = S.surfaceGrid(g, pts, (e, n) => [e, n]); a.ok([...z].every(v => Math.abs(v - 700) < 1e-6));
});

test("DXF import skips contours and takes the outline layer", () => {
  const lw = (layer, pts, closed) => ["0","LWPOLYLINE","8",layer,"90",String(pts.length),"70",closed ? "1" : "0", ...pts.flatMap(([x,y]) => ["10",String(x),"20",String(y)])].join("\n");
  const contour = lw("CONTOUR-MINOR", [[0,0],[50,5],[90,2],[140,8]], false);
  const ring = lw("CONTOUR-MAJOR", [[10,10],[20,10],[20,20],[10,20]], true);
  const outline = lw("GRADE-OUTLINE", [[100,100],[300,100],[300,250],[100,250]], true);
  const dxf = ["0","SECTION","2","ENTITIES", contour, ring, outline, "0","ENDSEC","0","EOF"].join("\n");
  a.deepEqual(S.parseDXF(dxf), [[100,100],[300,100],[300,250],[100,250]]);
  // no outline layer: the largest closed polyline that isn't a contour
  const plain = ["0","SECTION","2","ENTITIES", contour, lw("0", [[0,0],[5,0],[5,5]], true), lw("0", [[0,0],[50,0],[50,50],[0,50]], true), "0","ENDSEC","0","EOF"].join("\n");
  a.equal(S.parseDXF(plain).length, 4);
});

test('LandXML: faces marked invisible are skipped, and units and coordinate system are read', () => {
  const g = grid(20, () => 500, 10);
  let xml = X.landxml(g, (x, y) => [x, y], {date: '2026-12-10', lines: ['test']});
  const all = S.parseLandXML(xml);
  let n = 0; const hid = xml.replace(/<F>/g, () => (n++ % 2 ? '<F i="1">' : '<F>'));
  const vis = S.parseLandXML(hid);
  a.equal(vis.hidden, Math.floor(n / 2)); a.equal(vis.faces.length + vis.hidden, all.faces.length);
  a.ok(Math.abs(vis.sqft - all.sqft / 2) < all.sqft * 0.02);
  a.equal(S.parseLandXML(xml.replace(/<F>/g, '<F i="1">')).error, 'hidden');
  // meters come back in US survey feet, and an unknown unit is refused
  const m = xml.replace(/<Units>[\s\S]*?<\/Units>/, '<Units><Metric linearUnit="meter" areaUnit="squareMeter" volumeUnit="cubicMeter"/></Units>');
  const mm = S.parseLandXML(m); a.equal(mm.unit, 'meter'); a.ok(Math.abs(mm.pts[0][2] - 500 * 3937 / 1200) < 1e-6);
  a.equal(S.parseLandXML(xml.replace(/linearUnit="[^"]+"/, 'linearUnit="chain"')).error, 'units');
  const cs = S.parseLandXML(xml.replace(/<CoordinateSystem[^>]*>/, '<CoordinateSystem epsgCode="2276" name="TX83-NCF"/>'));
  a.equal(cs.epsg, 2276); a.equal(cs.csName, 'TX83-NCF');
});

test('coverage: a gap near the pad makes the result incomplete; a gap far outside changes nothing', () => {
  // flat ground at the pad's grade with a raised patch just outside one side: the 2:1 cut slope has to climb it
  const mound = (x, y) => (x > 252 && x < 272 && y > 170 && y < 230) ? 606 : 600;
  const pad = sq(150, 150, 100), p = {mode: 'elev', target: 600, cutH: 2, fillH: 2};
  const full = E.run(grid(100, mound), pad, p);
  a.ok(full.cutCY > 30); a.equal(full.incomplete, false); a.equal(full.coverageGapSqft, 0);
  // near gap: hide only the raised patch. Every known cell sits at grade, so nothing visible needs cut,
  // but the patch is inside the grading area, so the result can't be complete
  const near = E.run(grid(100, (x, y) => (x > 252 && x < 272 && y > 170 && y < 230) ? NaN : 600), pad, p);
  a.equal(near.padNoDataShare, 0); a.equal(near.incomplete, true); a.ok(near.coverageGapSqft > 0);
  a.equal(S.confidence({src: 'lidar', year: 2022, now: 2026, incomplete: near.incomplete}).level, 'Low');
  // far gap: well past where any slope could reach; same yards, still complete
  const farZ = (x, y) => (x > 440 && y > 440) ? NaN : mound(x, y), far = E.run(grid(100, farZ), pad, p);
  a.equal(far.incomplete, false); a.equal(far.coverageGapSqft, 0); a.equal(far.cutCY, full.cutCY); a.equal(far.fillCY, full.fillCY);
  a.ok(full.gradingBandFt >= 20 && full.gradingBandFt < 100, String(full.gradingBandFt));
});

test('outlines: holes, extra shapes and open lines are refused; DXF arcs stay arcs', () => {
  const ring = [[-97.3, 32.7], [-97.2, 32.7], [-97.2, 32.8], [-97.3, 32.7]], hole = [[-97.26, 32.72], [-97.24, 32.72], [-97.24, 32.74], [-97.26, 32.72]];
  a.equal(S.parseGeoJSONOutline(JSON.stringify({type: 'Polygon', coordinates: [ring, hole]})).error, 'hole');
  a.equal(S.parseGeoJSONOutline(JSON.stringify({type: 'MultiPolygon', coordinates: [[ring], [ring]]})).error, 'many');
  a.equal(S.parseKMLOutline('<kml><Polygon><outerBoundaryIs><LinearRing><coordinates>-97.3,32.7 -97.2,32.7 -97.2,32.8 -97.3,32.7</coordinates></LinearRing></outerBoundaryIs><innerBoundaryIs><LinearRing><coordinates>-97.26,32.72 -97.24,32.72 -97.24,32.74 -97.26,32.72</coordinates></LinearRing></innerBoundaryIs></Polygon></kml>').error, 'hole');
  const lw = (layer, pts, closed, bulges) => ['0', 'LWPOLYLINE', '8', layer, '90', String(pts.length), '70', closed ? '1' : '0', ...pts.flatMap(([x, y], i) => ['10', String(x), '20', String(y), ...(bulges && bulges[i] ? ['42', String(bulges[i])] : [])])].join('\n');
  const wrap = e => ['0', 'SECTION', '2', 'ENTITIES', e, '0', 'ENDSEC', '0', 'EOF'].join('\n');
  a.equal(S.parseDXFOutline(wrap(lw('PAD-OUTLINE', [[0, 0], [100, 0], [100, 100], [0, 100]], false))).error, 'open');
  a.equal(S.parseDXF(wrap(lw('PAD-OUTLINE', [[0, 0], [100, 0], [100, 100], [0, 100]], false))), null);
  // a 100 x 100 square whose top edge is a half circle bulging out (bulge 1): area 10,000 + pi * 50^2 / 2
  const d = S.parseDXFOutline(wrap(lw('PAD-OUTLINE', [[0, 0], [100, 0], [100, 100], [0, 100]], true, [0, 0, 1, 0])));
  const area = Math.abs(d.ring.reduce((s, p, i) => { const q = d.ring[(i + 1) % d.ring.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
  a.ok(d.arcs); a.ok(Math.abs(area - (10000 + Math.PI * 2500 / 2)) < 60, String(area));
  a.ok(d.ring.some(([x, y]) => y > 140)); // the arc's top, about 150
});

test('LandXML with two surfaces is refused the same way in either order', () => {
  const g = grid(10, () => 500, 10), one = X.landxml(g, (x, y) => [x, y], {date: '2026-12-10', lines: ['t'], surfaceName: 'Existing'});
  const surf = name => one.match(/<Surface[\s\S]*?<\/Surface>/)[0].replace(/name="[^"]*"/, `name="${name}"`);
  const two = (a1, b1) => one.replace(/<Surfaces>[\s\S]*<\/Surfaces>/, `<Surfaces>${surf(a1)}${surf(b1)}</Surfaces>`);
  const ab = S.parseLandXML(two('Existing', 'Design')), ba = S.parseLandXML(two('Design', 'Existing'));
  a.equal(ab.error, 'surfaces'); a.equal(ba.error, 'surfaces');
  a.deepEqual(ab.names.slice().sort(), ba.names.slice().sort());
  a.ok(S.parseLandXML(one).faces.length > 0);
});

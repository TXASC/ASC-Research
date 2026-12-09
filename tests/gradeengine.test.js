// Hand-checked cases for the Site Grade Check volume engine. Run: node --test tests/gradeengine.test.js
const test = require("node:test");
const assert = require("node:assert");
const E = require("../grade/engine.js");

// A ground grid of 1 ft cells, 400 x 400 ft, centered on the origin, with ground z = f(x, y).
function grid(f, size = 400, cell = 1){
  const n = Math.round(size / cell), z = new Float32Array(n * n), x0 = -size / 2, ytop = size / 2;
  for(let j = 0; j < n; j++) for(let i = 0; i < n; i++) z[j * n + i] = f(x0 + (i + 0.5) * cell, ytop - (j + 0.5) * cell);
  return {nx: n, ny: n, dx: cell, dy: cell, x0, ytop, z};
}
const square = s => [[-s / 2, -s / 2], [s / 2, -s / 2], [s / 2, s / 2], [-s / 2, s / 2]];
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: got ${a}, expected ${b} +/- ${tol}`);
const VERTICAL = {cutH: 0, fillH: 0}; // no side slopes: pad volume only

test("flat ground, 100 ft square pad raised 2 ft, no side slopes: 20,000 cu ft = 740.7 CY of fill", () => {
  const r = E.run(grid(() => 100), square(100), {target: 102, ...VERTICAL, shrink: 0});
  near(r.fillCY, 740.74, 0.5, "fill"); near(r.cutCY, 0, 1e-6, "cut");
  near(r.netCY, 740.74, 0.5, "import (no shrink)");
});

test("3:1 fill slopes add a prism on four sides plus four quarter-cone corners (2,475 cu ft = 91.7 CY)", () => {
  const r = E.run(grid(() => 100), square(100), {target: 102, cutH: 3, fillH: 3, shrink: 0});
  // sides: 0.5 x 6 ft x 2 ft x 400 ft = 2,400; corners: pi x 6^2 x 2 / 3 = 75.4
  near(r.slopeFillCY, (2400 + Math.PI * 36 * 2 / 3) / 27, 2.5, "slope fill");
  near(r.padFillCY, 740.74, 0.5, "pad fill");
});

test("shrink: 740.7 CY compacted fill at 15% shrink needs 871.5 bank CY imported", () => {
  const r = E.run(grid(() => 100), square(100), {target: 102, ...VERTICAL, shrink: 0.15});
  near(r.netCY, 740.74 / 0.85, 0.6, "import");
  near(r.looseCY, 740.74 / 0.85 * 1.25, 0.8, "loose (25% swell)");
});

test("cut: pad lowered 1.5 ft on flat ground exports 555.6 bank CY", () => {
  const r = E.run(grid(() => 100), square(100), {target: 98.5, ...VERTICAL});
  near(r.cutCY, 555.56, 0.5, "cut"); near(r.netCY, -555.56, 0.5, "export");
});

test("balance on a 2% plane with no shrink lands at the mean ground elevation, cut = fill", () => {
  const r = E.run(grid((x) => 100 + 0.02 * x), square(100), {mode: "balance", ...VERTICAL, shrink: 0});
  near(r.finishAtCenter, 100, 0.01, "balance elevation");
  near(r.cutCY, r.fillCY, 0.5, "cut vs fill");
  // each half is a wedge: 0.5 x 50 ft x 1 ft x 100 ft = 2,500 cu ft = 92.6 CY
  near(r.cutCY, 92.59, 0.5, "cut");
});

test("balance with shrink sets the pad lower, and import is zero", () => {
  const r = E.run(grid((x) => 100 + 0.02 * x), square(100), {mode: "balance", ...VERTICAL, shrink: 0.15});
  assert.ok(r.finishAtCenter < 100, "lower than the no-shrink balance");
  near(r.netCY, 0, 0.5, "import");
});

test("a sloped pad that matches sloped ground moves no dirt", () => {
  // ground falls 2% to the south (z drops as y drops), pad slopes 2% toward the south (azimuth 180)
  const r = E.run(grid((x, y) => 100 + 0.02 * y), square(100), {target: 100, slopePct: 2, slopeAz: 180, cutH: 3, fillH: 3});
  near(r.cutCY + r.fillCY, 0, 0.5, "total earthwork");
});

test("section depth and topsoil strip", () => {
  const sec = E.run(grid(() => 100), square(100), {target: 100, section: 0.5, ...VERTICAL});
  near(sec.cutCY, 185.19, 0.3, "0.5 ft section on 10,000 sq ft is cut");
  const top = E.run(grid(() => 100), square(100), {target: 100, topsoil: 0.5, ...VERTICAL});
  near(top.stripCY, 185.19, 0.3, "strip"); near(top.fillCY, 185.19, 0.3, "fill to replace the stripped topsoil");
});

test("slopes that run off the grid are flagged", () => {
  const r = E.run(grid(() => 100, 120), square(100), {target: 110, cutH: 3, fillH: 3});
  assert.ok(r.slopesClipped);
});

test("haul: 1,000 loose CY at 14 CY = 72 loads; 5 mi at 25 mph + 15 min = 39 min cycle; 13 trips per 9 hr day", () => {
  const h = E.haul(1000, {truckCY: 14, miles: 5, mph: 25, loadMin: 15, hours: 9, trucks: 2});
  assert.strictEqual(h.loads, 72); near(h.cycleMin, 39, 1e-9, "cycle"); assert.strictEqual(h.tripsPerTruckDay, 13);
  near(h.days, 72 / 13 / 2, 1e-9, "days");
});

test("contours on a 2% plane are straight lines at each foot", () => {
  const c = E.contours(grid((x) => 100 + 0.02 * x, 200, 2), 1);
  assert.strictEqual(c.length, 3); // ground runs 98.02 to 101.98 ft: contours at 99, 100 and 101
  for(const l of c) for(const [x] of l.pts) near(100 + 0.02 * x, l.z, 1e-3, "contour elevation");
});

test("soil names map to texture classes", () => {
  assert.strictEqual(E.soilClass("Houston Black clay, 1 to 3 percent slopes"), "clay");
  assert.strictEqual(E.soilClass("Crockett fine sandy loam"), "loam");
  assert.strictEqual(E.soilClass("Patilo fine sand"), "sand");
});

test("pond: 100 ft square, 6 ft deep below a flat rim, 4:1 inside slopes = square frustum of 35,808 cu ft (1,326 CY)", () => {
  const r = E.run(grid(() => 100), square(100), {pond: true, depth: 6, cutH: 4, topsoil: 0});
  near(r.finishAtCenter, 94, 1e-6, "bottom elevation");
  // 6/3 x (100^2 + 52^2 + 100 x 52) = 35,808 cu ft
  near(r.cutCY, 35808 / 27, 13, "excavation (within 1%)");
  near(r.fillCY, 0, 1e-9, "a pond never fills");
  near(r.storageCF, 35808, 360, "storage up to the rim");
  assert.ok(r.netCY < 0, "excavation is export");
});

test("pond bottom hangs from the lowest point of the rim", () => {
  const r = E.run(grid((x) => 100 + 0.02 * x), square(100), {pond: true, depth: 5, cutH: 3, topsoil: 0});
  near(r.params.rim, 99, 0.05, "rim low on the west edge");
  near(r.finishAtCenter, 94, 0.05, "bottom 5 ft below the low rim");
});

test("pond: 200 ft square at 20:1 side slopes only gets 5 ft deep, not the 6 ft asked for", () => {
  const r = E.run(grid(() => 100), square(200), {pond: true, depth: 6, cutH: 20, topsoil: 0});
  near(r.finishAtCenter, 94, 1e-6, "bottom asked for");
  near(r.pondLowest, 95, 0.1, "deepest point reached: 100 ft in from the edge at 20:1");
});

test("self-crossing and thin outlines are caught", () => {
  assert.ok(E.selfIntersects([[0, 0], [100, 100], [100, 0], [0, 100]]), "bow-tie");
  assert.ok(!E.selfIntersects(square(100)), "square");
  near(E.meanWidth([[0, 0], [400, 0], [400, 3], [0, 3]]), 2.98, 0.01, "400 x 3 strip");
  near(E.meanWidth(square(100)), 50, 1e-9, "square");
});

test("a missing finished grade is refused, not guessed", () => {
  const r = E.run(grid(() => 100), square(100), {mode: "elev", target: null});
  assert.strictEqual(r.ok, false);
});

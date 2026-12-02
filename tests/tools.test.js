// node --test tests/tools.test.js
const test = require("node:test");
const assert = require("node:assert/strict");
const O = require("../tools/title-commitment/organizer.js");
const S = require("../tools/grid-surface/spcs.js");
const EW = require("../tools/cut-fill/earthwork.js");

const SAMPLE = `COMMITMENT FOR TITLE INSURANCE
G.F. No. 24-1187 Effective Date: March 4, 2026
Tract in Collin County, Texas
SCHEDULE B
EXCEPTIONS FROM COVERAGE
1. The following restrictive covenants of record itemized below: Volume 4410, Page 2210, Deed Records.
2. Any discrepancies, conflicts, or shortages in area or boundary lines, or any encroachments or protrusions, or any overlapping of improvements.
10. The following matters and all terms of the documents creating or offering evidence of the matters:
a. Easement to Oncor Electric Delivery recorded in Instrument No. 20150612000699870, Official Public Records.
b. 25 foot building line as shown on plat recorded in Volume 2019, Page 455, Plat Records.
SCHEDULE C
The lender requires Table A items 1, 2, 4, 6(a), 8 and 11(b).`;

test("organizer lists Schedule B items with their recording references and groups", () => {
  const r = O.organize(SAMPLE);
  assert.ok(r.foundScheduleB);
  const nums = r.items.map(i => i.num);
  assert.ok(nums.includes("10(a)") && nums.includes("10(b)"), nums.join(","));
  const ease = r.items.find(i => i.num === "10(a)");
  assert.equal(ease.group, "easement");
  assert.ok(ease.refs.length >= 1);
  assert.equal(r.items.find(i => i.num === "2").group, "standard");
  assert.equal(r.facts.county, "Collin");
});

test("Table A ids never pick up years", () => {
  const ids = O.tableAIn(SAMPLE).map(x => x.id);
  assert.ok(ids.includes("1") && ids.includes("11(b)"), ids.join(","));
  assert.ok(!ids.includes("20"));
});

test("State Plane round trip lands back on the same point in every zone", () => {
  const pts = {"4201": [35.2, -101.8], "4202": [32.776, -96.797], "4203": [30.267, -97.743], "4204": [29.7604, -95.3698], "4205": [26.2, -98.2]};
  for (const [z, [lat, lng]] of Object.entries(pts)) {
    const g = S.toGrid(z, lat, lng), b = S.toLatLng(z, g.e, g.n);
    assert.ok(Math.abs(b.lat - lat) < 1e-9 && Math.abs(b.lng - lng) < 1e-9, z);
  }
});

test("zone origins map to the published false easting and northing", () => {
  const g = S.toGrid("4202", 31 + 40 / 60, -98.5);
  assert.ok(Math.abs(g.e - 600000 * 3937 / 1200) < 1e-4 && Math.abs(g.n - 2000000 * 3937 / 1200) < 1e-4);
});

test("surface = grid x factor, and back", () => {
  const s = S.toSurface({e: 2500000, n: 7000000}, 1.000136);
  assert.ok(Math.abs(s.e - 2500340) < 1e-6);
  const g = S.toGridFromSurface(s, 1.000136);
  assert.ok(Math.abs(g.n - 7000000) < 1e-6);
});

test("earthwork: flat ground at 100 ft, pad at 102 ft is all fill", () => {
  const cells = Array.from({length: 100}, () => ({z: 100}));
  const v = EW.volumes(cells, 27, 102, 0);
  assert.equal(v.cut, 0); assert.equal(v.fill, 200);
});

test("earthwork: balance on a sloped pad sits between the high and low ground", () => {
  const cells = Array.from({length: 100}, (_, i) => ({z: 100 + i / 10}));
  const e = EW.balance(cells, 10, 0), v = EW.volumes(cells, 10, e, 0);
  assert.ok(e > 100 && e < 110); assert.ok(Math.abs(v.net) < 1e-6);
  const e2 = EW.balance(cells, 10, 15); assert.ok(e2 < e, "shrink lowers the balance grade");
});

test("TxDOT factor table covers all 254 counties", () => {
  global.window = {}; require("../tools/js/saf-data.js");
  assert.equal(window.ASC_SAF.length, 254);
  for (const [, z, , f] of window.ASC_SAF) { assert.ok(S.ZONES[z]); assert.ok(f > 0.9997 && f < 1.0004, String(f)); }
});

test("a plat reference is listed once, as Volume and Page", () => {
  assert.deepEqual(O.refsIn("25 foot building line as shown on plat recorded in Volume 2019, Page 455, Plat Records."), ["Volume 2019, Page 455"]);
});

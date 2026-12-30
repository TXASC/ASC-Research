// One appraisal record can be drawn in several separate places (6811 Ansley Ave, Dallas: seven pieces around Love Field).
// A click or a search must select only connected land.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), vm = require("node:vm"), path = require("node:path");
const G = require("../screen/lot-geometry.js");
const src = fs.readFileSync(path.join(__dirname, "../screen/screen-webops-dec17.js"), "utf8");
const from = src.indexOf("function splitPieces"), code = src.slice(from, src.indexOf("async function fetchNeighbors(env", from));
const splitPieces = vm.runInNewContext(code + "\nsplitPieces", {LotGeo:G, proj:()=>({f:p=>p}), centroidLL:()=>({}), acTxt:String});
const box = (x, y, w=100, h=100) => [[x,y],[x,y+h],[x+w,y+h],[x+w,y],[x,y]];

test("pieces apart from each other are separate, whatever the gap", () => {
  assert.deepEqual(G.pieces([box(0,0), box(5000,0), box(0,140)]), [[0],[1],[2]]);
});
test("pieces that share a line stay one lot, a corner touch does not join them", () => {
  assert.deepEqual(G.pieces([box(0,0), box(100,0), box(200,0)]), [[0,1,2]]);
  assert.deepEqual(G.pieces([box(0,0), box(100,100)]), [[0],[1]]);
});
test("a hole stays with its outline", () => {
  assert.deepEqual(G.pieces([box(0,0), box(40,40,20,20), box(900,0)]), [[0,1],[2]]);
});
test("a split record keeps its ID, moves the roll acreage off the piece, and never counts as adjoining itself", () => {
  const rec = {oid:"7", propId:"A1", legalAcres:30.8, ringsLL:[box(0,0), box(900,0)]}, ps = splitPieces(rec);
  assert.equal(ps.length, 2); assert.deepEqual(Array.from(ps, p => [p.propId, p.piece, p.pieces, p.legalAcres, p.recordAcres].join()), ["A1,1,2,,30.8","A1,2,2,,30.8"]);
  assert.equal(G.adjoins(ps[0].ringsLL, ps[1].ringsLL), false); assert.equal(splitPieces(ps[0]).length, 1);
});
test("an ordinary lot is untouched", () => { const p = {oid:"1", legalAcres:1, ringsLL:[box(0,0)]}; assert.equal(splitPieces(p)[0], p); });
test("the page's scripts parse together: no name is declared twice", () => {
  const dir = path.join(__dirname, "../screen"), html = fs.readFileSync(path.join(dir, "lot-map.html"), "utf8");
  const files = [...html.matchAll(/<script (?:type="lot-later" )?src="([^"?]+)/g)].map(m => m[1]).filter(f => !f.includes("vendor/"));
  assert.ok(files.length >= 5); new vm.Script(files.map(f => fs.readFileSync(path.join(dir, f), "utf8")).join("\n;\n"));
});
test("an island inside a hole is its own piece, unless it touches the land around it", () => {
  const ring = (a, b) => box(a, a, b-a, b-a);
  assert.deepEqual(G.pieces([ring(0,1000), ring(100,900), ring(400,500)]), [[0,1],[2]]);
  assert.deepEqual(G.pieces([ring(400,500), ring(100,900), ring(0,1000)]), [[0],[1,2]]);
  assert.deepEqual(G.pieces([ring(0,1000), ring(100,900), box(100,400,100,100)]), [[0,1,2]]);
});

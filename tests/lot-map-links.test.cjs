// Share links and searched points on the lot map: a link must reopen the same lots, or say why it can't.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), vm = require("node:vm"), path = require("node:path");
const read = f => fs.readFileSync(path.join(__dirname, "../screen", f), "utf8");
const MAP = read("lot-map.js"), ENGINE = read("screen-webops-dec17.js");
const cut = (src, from, to) => src.slice(src.indexOf(from), src.indexOf(to, src.indexOf(from)));
const lotKey = vm.runInNewContext(cut(ENGINE, "const lotKey", "\n") + "\nlotKey");
const sameLot = vm.runInNewContext(cut(MAP, "function plainKey", "async function fromLink") + "\nsameLot", {lotKey, decodeURIComponent, String});
const lot = (propId, oid, county = "Dallas") => ({propId, oid, county});

test("a lot is matched by county and appraisal ID, however many times the link was encoded", () => {
  const a = lot("00000775228000000", 2262529), key = lotKey(a);
  assert.equal(key, "DALLAS|00000775228000000");
  for(const k of [key, encodeURIComponent(key), encodeURIComponent(encodeURIComponent(key))]) assert.equal(sameLot([a], "2262529", k), a);
});
test("a new roll year moves the service's row numbers, not the lot", () => {
  const a = lot("123", 900001); assert.equal(sameLot([a], "17", "DALLAS|123"), a);
});
test("a different record at the point is never accepted", () => {
  assert.equal(sameLot([lot("999", 17)], "17", "DALLAS|123"), null);
  assert.equal(sameLot([lot("123", 17, "Tarrant")], "17", "DALLAS|123"), null);
  assert.equal(sameLot([], "17", "DALLAS|123"), null);
});
test("lots stacked on one outline are told apart", () => {
  const a = lot("1", 10), b = lot("2", 11); assert.equal(sameLot([a, b], "11", "DALLAS|2"), b);
});
test("a lot with no appraisal ID, or a link without one, falls back to the row number", () => {
  const a = lot(null, 17); assert.equal(sameLot([a], "17", "DALLAS|"), a); assert.equal(sameLot([a], "18", "DALLAS|"), null);
  assert.equal(sameLot([lot("5", 17)], "17", undefined).oid, 17);
});
test("an ID holding the list separator survives the trip", () => {
  const a = lot("12;34", 1), b = lot("56", 2), sent = [a, b].map(lotKey).join(";"), back = new URLSearchParams(new URLSearchParams({keys:sent}).toString()).get("keys").split(";");
  assert.equal(back.length, 2); assert.equal(sameLot([a], "1", back[0]), a); assert.equal(sameLot([b], "2", back[1]), b);
});
test("distance from the pin is to the lot's nearest line, and zero on the lot", () => {
  const inRings = (x, y, rs) => { let c = false; for(const r of rs) for(let i = 0, j = r.length - 1; i < r.length; j = i++) if((r[i][1] > y) !== (r[j][1] > y) && x < (r[j][0]-r[i][0])*(y-r[i][1])/(r[j][1]-r[i][1])+r[i][0]) c = !c; return c; };
  const pinFeet = vm.runInNewContext(cut(MAP, "function pinFeet", "function describeCounty") + "\npinFeet", {inRings, Math, Infinity, proj: o => ({f: ([x, y]) => [x - o.lng, y - o.lat]})});
  const sq = {ringsLL: [[[10,0],[110,0],[110,100],[10,100],[10,0]]]};
  assert.equal(pinFeet({lng: 0, lat: 50}, sq), 10); assert.equal(pinFeet({lng: 60, lat: 50}, sq), 0); assert.equal(pinFeet({lng: 7, lat: -4}, sq), 5);
});

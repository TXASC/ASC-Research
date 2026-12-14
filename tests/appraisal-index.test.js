// Appraisal ID index (Dec 14 2026): the browser must normalize and hash a typed ID exactly as
// tools/appraisal-index/build.py did, or it reads the wrong shard. Vectors below come from build.py.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");

const SRC = fs.readFileSync(path.join(__dirname, "..", "screen", "screen.js"), "utf8");
const LINES = SRC.split("\n");
function cut(name){
  const re = new RegExp(`^(?:async\\s+)?(?:function\\s+${name}\\s*\\(|const\\s+${name}\\s*=)`);
  const i = LINES.findIndex(l => re.test(l)); if(i < 0) throw new Error("not found: " + name);
  let j = i + 1; while(j < LINES.length && !/^(const |let |var |function |async function |\/\*|\/\/|[A-Za-z_$])/.test(LINES[j])) j++;
  return LINES.slice(i, j).join("\n");
}
function load(names, extra = ""){
  const ctx = { console, URLSearchParams, Math, String, Number, Object, Array, Set, Map, Promise, setTimeout, clearTimeout, AbortController, JSON, TextEncoder, parseInt };
  vm.createContext(ctx);
  vm.runInContext(extra + "\n" + names.map(cut).join("\n") + "\n" + `this.__ = {${names.join(",")}};`, ctx);
  return ctx.__;
}

// [typed, normalized key, FNV-1a 32, shard] from build.py
const VECTORS = [
  ["16270", "16270", 138740411, "084"],
  ["00000101154000000", "101154000000", 1302378739, "4da"],
  ["R123456", "R123456", 4031495194, "f04"],
  ["286998.00000000", "286998", 2217769927, "843"],
  ["12-345-6", "123456", 2576725674, "999"],
  [" r 12 ", "R12", 3905134810, "e8c"],
];

test("normKey and fnv1a match the index builder", () => {
  const F = load(["normKey", "fnv1a"]);
  for(const [typed, key, hash, shard] of VECTORS){
    assert.equal(F.normKey(typed), key, typed);
    assert.equal(F.fnv1a(key), hash, key);
    assert.equal((F.fnv1a(key) >>> 20).toString(16).padStart(3, "0"), shard, key);
  }
});

test("lookupId reads one shard, keeps exact keys and narrows to a named county", async () => {
  const manifest = { shardBits:12, lat0:25.5, lon0:-107, scale:100000, counties:[["48209","HAYS"],["48365","PANOLA"]] };
  const shard = "16270,00,9lrm,j0fp\n16270,01,abcd,efgh\n162701,00,9lrm,j0fp\n";
  const asked = [];
  const extra = `
    const CONFIG = {idIndex:"https://idx.test/"};
    const TX_FIPS = {"HAYS":209,"PANOLA":365};
    const countyFips = c => { const n = TX_FIPS[String(c||"").toUpperCase()]; return n ? "48" + String(n).padStart(3,"0") : null; };
    async function getJSON(u){ ASK(u); return MANIFEST; }
    async function getText(u){ ASK(u); return SHARD; }
    let ID_MANIFEST = null;`;
  const ctx = { console, Math, String, Number, Object, Array, Set, Map, Promise, JSON, TextEncoder, parseInt,
    ASK:u => asked.push(u), MANIFEST:manifest, SHARD:shard };
  vm.createContext(ctx);
  vm.runInContext(extra + "\n" + ["normKey","fnv1a","idManifest","lookupId"].map(cut).join("\n") + "\nthis.__ = {lookupId};", ctx);
  const all = await ctx.__.lookupId("016270", null);
  assert.equal(all.length, 2);
  assert.equal(all.map(h => h.county).join(","), "HAYS,PANOLA");
  assert.ok(Math.abs(all[0].lat - 29.98114) < 1e-9 && Math.abs(all[0].lng + 98.12971) < 1e-9);
  assert.ok(asked.includes("https://idx.test/0/84.txt"));
  const hays = await ctx.__.lookupId("16270", "HAYS");
  assert.equal(hays.length, 1); assert.equal(hays[0].fips, "48209");
});

test("appraisalId still reads bare, named and county-number forms", () => {
  const extra = `const TX_FIPS = {"HAYS":209,"DALLAS":113};
    const countyFips = c => { const k = String(c||"").toUpperCase().replace(/\\s+COUNTY$/,"").trim(); const n = TX_FIPS[k]; return n ? "48" + String(n).padStart(3,"0") : null; };`;
  const F = load(["appraisalId"], extra);
  assert.deepEqual({...F.appraisalId("Hays 16270")}, {propId:"16270", county:"HAYS"});
  assert.deepEqual({...F.appraisalId("Dallas CAD 00000101154000000")}, {propId:"00000101154000000", county:"DALLAS"});
  assert.equal(F.appraisalId("00000101154000000").propId, "00000101154000000");
  assert.equal(F.appraisalId("Hays 78666"), null); // a ZIP after a county name stays an address
  assert.deepEqual({...F.appraisalId("Hays 16270.00000000")}, {propId:"16270", county:"HAYS"});
  assert.equal(F.appraisalId("286998.00000000").propId, "286998");
});

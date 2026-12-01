// Site Screen packet requests (Dec 1): a visitor sees "your request is in" only when the request actually went
// through. Codex P1 on PR 16: with the native "Site Screen request" form missing on txasc.com, the request was
// skipped and the success screen still showed. screen.js is a browser script, so the pieces are lifted out by name.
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

// deliverRequest with the page around it stubbed: where we are, whether the form is there, what sending does
function delivery({onSite, form = null, send = async () => {}}){
  const calls = { sent: [], fieldsBuilt: 0 };
  const ctx = { Promise, setTimeout, Error, onSite, form, send, calls };
  vm.createContext(ctx);
  vm.runInContext(`const ON_SITE = onSite;
    function webflowForm(){ return form; }
    async function sendWebflow(f, fields){ calls.sent.push(fields); return send(f, fields); }
    ${cut("sleep")}
    ${cut("deliverRequest")}
    this.__ = {deliverRequest};`, ctx);
  const fields = () => { calls.fieldsBuilt++; return {Name: "Pat Visitor", Site: "123 Main St"}; };
  return { run: dry => ctx.__.deliverRequest(dry, fields), calls };
}

test("on txasc.com with the request form missing, the request fails instead of reporting success", async () => {
  const d = delivery({onSite: true, form: null});
  await assert.rejects(d.run(false), /form missing/);
  assert.equal(d.calls.sent.length, 0);
});

test("on txasc.com with the form present, the request goes through it with the fields", async () => {
  const d = delivery({onSite: true, form: {}});
  assert.equal(await d.run(false), "sent");
  assert.equal(d.calls.sent.length, 1);
  assert.equal(d.calls.sent[0].Site, "123 Main St");
});

test("when Webflow reports a failure or times out, the request fails", async () => {
  const d = delivery({onSite: true, form: {}, send: async () => { throw new Error("webflow form failed"); }});
  await assert.rejects(d.run(false), /webflow form failed/);
});

test("the GitHub preview sends nothing and opens the packet locally", async () => {
  const d = delivery({onSite: false, form: null});
  assert.equal(await d.run(false), "local");
  assert.equal(d.calls.sent.length, 0);
});

test("test mode sends nothing, even on the site with the form present", async () => {
  const d = delivery({onSite: true, form: {}});
  assert.equal(await d.run(true), "dry");
  assert.equal(d.calls.sent.length, 0);
  assert.equal(d.calls.fieldsBuilt, 0);
});

test("ON_SITE covers txasc.com and Webflow staging, not the GitHub preview", () => {
  const on = host => { const ctx = { location: { hostname: host } }; vm.createContext(ctx); vm.runInContext(cut("ON_SITE") + "\nthis.__ = ON_SITE;", ctx); return ctx.__; };
  assert.equal(on("www.txasc.com"), true);
  assert.equal(on("txasc.com"), true);
  assert.equal(on("asc-site.webflow.io"), true);
  assert.equal(on("txasc.github.io"), false);
  assert.equal(on("localhost"), false);
  assert.equal(on("txasc.com.evil.example"), false);
});

test("the success screen only shows after the request is delivered, and failures show the email/call line", () => {
  const body = cut("submitRequest");
  const send = body.indexOf("await deliverRequest(");
  const done = body.indexOf('$("#reqDone").hidden = false');
  const catchAt = body.indexOf("catch(ex)");
  assert.ok(send > 0, "submitRequest no longer goes through deliverRequest");
  assert.ok(done > send && done < catchAt, "success is shown before (or outside) the delivered request");
  assert.equal((body.match(/#reqDone"\)\.hidden = false/g) || []).length, 1, "a second path shows success");
  assert.match(body.slice(catchAt), /didn't go through/);
  assert.match(body.slice(catchAt), /mailto:surveytx@txasc\.com/);
});

// sendWebflow against a small fake of Webflow's form block: div.w-form > form + .w-form-done + .w-form-fail
function fakeWebflow(outcome){
  const done = { style: { display: "none" } }, fail = { style: { display: "none" } };
  const inputs = [];
  const wrap = { querySelector: sel => sel === ".w-form-done" ? done : sel === ".w-form-fail" ? fail : null };
  const form = { parentElement: wrap, style: { display: "none" },
    querySelectorAll: () => inputs.filter(i => i.attrs["data-asc"]),
    appendChild: i => inputs.push(i),
    querySelector: sel => sel === '[type="submit"]' ? { click(){ if(outcome === "done") done.style.display = "block"; if(outcome === "fail") fail.style.display = "block"; } } : null };
  return { form, inputs };
}
function loadSend(){
  let now = 0;
  const ctx = { Promise, Error, Object, String,
    Date: { now: () => (now += 1000) },   // every poll moves the clock a second, so the 20 s limit is reached quickly
    setTimeout: fn => setImmediate(fn),
    document: { createElement: () => { const el = { attrs: {}, setAttribute(k, v){ el.attrs[k] = v; } }; return el; } } };
  vm.createContext(ctx);
  vm.runInContext(cut("sendWebflow") + "\nthis.__ = sendWebflow;", ctx);
  return ctx.__;
}

test("sendWebflow resolves on Webflow's success block and posts every field", async () => {
  const { form, inputs } = fakeWebflow("done");
  await loadSend()(form, { Name: "Pat Visitor", Site: "123 Main St" });
  assert.deepEqual(inputs.map(i => [i.name, i.value]), [["Name", "Pat Visitor"], ["Site", "123 Main St"]]);
});

test("sendWebflow rejects on Webflow's error block", async () => {
  const { form } = fakeWebflow("fail");
  await assert.rejects(loadSend()(form, { Name: "x" }), /webflow form failed/);
});

test("sendWebflow rejects when Webflow never answers", async () => {
  const { form } = fakeWebflow("silent");
  await assert.rejects(loadSend()(form, { Name: "x" }), /timeout/);
});

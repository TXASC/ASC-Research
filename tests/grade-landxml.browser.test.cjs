/* LandXML import tests that run in a real browser (headless Chrome over the DevTools protocol), because the
   importer uses the browser's own XML parser. Skipped when no Chrome or Chromium is found; set CHROME_PATH to point at one. */
const test = require('node:test'); const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path'), {spawn} = require('child_process');

const CANDIDATES = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  '/opt/pw-browsers/chromium', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].filter(Boolean);
const CHROME = CANDIDATES.find(p => { try { return fs.statSync(p).isFile(); } catch(_){ return false; } });
const root = path.join(__dirname, '..', 'grade');

// what runs inside the page: the same helpers as the Node tests, and a small assert
const PRELUDE = `
const S = window.GradeSite, X = window.GradeExport;
const grid = (n, f, d = 5) => { const z = new Float32Array(n * n); for(let j = 0; j < n; j++) for(let i = 0; i < n; i++) z[j * n + i] = f(i * d + d / 2, n * d - (j * d + d / 2)); return {nx: n, ny: n, dx: d, dy: d, x0: 0, ytop: n * d, z}; };
const sq = (x0, y0, w) => [[x0, y0], [x0 + w, y0], [x0 + w, y0 + w], [x0, y0 + w]];
const a = {
  ok(v, m){ if(!v) throw new Error('not ok: ' + (m || '')); },
  equal(x, y, m){ if(!Object.is(x, y)) throw new Error('expected ' + JSON.stringify(y) + ', got ' + JSON.stringify(x) + (m ? ' (' + m + ')' : '')); },
  deepEqual(x, y){ if(JSON.stringify(x) !== JSON.stringify(y)) throw new Error('expected ' + JSON.stringify(y) + ', got ' + JSON.stringify(x)); }};
// a copy of an XML text with every attribute in single quotes
const singleQuoted = xml => xml.replace(/="([^"]*)"/g, "='$1'");
`;

let chrome, ws, seq = 0; const waiting = new Map();
function send(method, params = {}){ const id = ++seq; ws.send(JSON.stringify({id, method, params})); return new Promise((res, rej) => waiting.set(id, {res, rej})); }
async function evalIn(expr){
  const r = await send('Runtime.evaluate', {expression: expr, awaitPromise: true, returnByValue: true});
  if(r.exceptionDetails) throw new Error((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text);
  return r.result.value;
}
const inPage = body => evalIn(`(() => { ${PRELUDE}\n(${body.toString()})(); return 'ok'; })()`);

test('LandXML in the browser', {skip: CHROME ? false : 'no Chrome found (set CHROME_PATH)'}, async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'grade-lx-'));
  chrome = spawn(CHROME, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--remote-debugging-port=0', '--user-data-dir=' + dir, 'about:blank'], {stdio: 'ignore'});
  try {
    let port; for(let i = 0; i < 100 && !port; i++){ try { port = fs.readFileSync(path.join(dir, 'DevToolsActivePort'), 'utf8').split('\n')[0]; } catch(_){ await new Promise(r => setTimeout(r, 100)); } }
    assert.ok(port, 'Chrome did not start');
    const pages = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(), page = pages.find(p => p.type === 'page');
    ws = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
    ws.onmessage = m => { const d = JSON.parse(m.data); const w = waiting.get(d.id); if(w){ waiting.delete(d.id); d.error ? w.rej(new Error(d.error.message)) : w.res(d.result); } };
    for(const f of ['engine.js', 'site.js', 'export.js']) await evalIn(fs.readFileSync(path.join(root, f), 'utf8'));
    assert.equal(await evalIn('typeof window.GradeSite.parseLandXML + typeof window.DOMParser'), 'functionfunction');

    await t.test('a surface the tool exported lays back onto the grid exactly', () => inPage(() => {
      const g = grid(40, (x, y) => 500 + x * 0.1 + y * 0.05, 5);
      const xml = X.landxml(g, (x, y) => [x + 1000, y + 2000], {date: '2026-12-10', lines: ['test']});
      const surf = S.parseLandXML(xml); a.ok(surf.faces.length > 100);
      const z = S.surfaceGrid(g, surf, (e, n) => [e - 1000, n - 2000]);
      let worst = 0, filled = 0; for(let k = 0; k < z.length; k++) if(z[k] === z[k]){ filled++; worst = Math.max(worst, Math.abs(z[k] - g.z[k])); }
      a.ok(filled > 0.9 * z.length); a.ok(worst < 1e-3);
      const up = S.surfaceDiff(g, z.map(v => v + 1), sq(50, 50, 100));
      a.ok(Math.abs(up.fillCY - 100 * 100 / 27) < 100 * 100 / 27 * 0.06); a.equal(up.cutCY, 0);
    }));

    await t.test('hidden faces are skipped; units and coordinate system are read', () => inPage(() => {
      const g = grid(20, () => 500, 10), xml = X.landxml(g, (x, y) => [x, y], {date: '2026-12-10', lines: ['test']});
      const all = S.parseLandXML(xml);
      let n = 0; const hid = xml.replace(/<F>/g, () => (n++ % 2 ? '<F i="1">' : '<F>')), vis = S.parseLandXML(hid);
      a.equal(vis.hidden, Math.floor(n / 2)); a.equal(vis.faces.length + vis.hidden, all.faces.length);
      a.ok(Math.abs(vis.sqft - all.sqft / 2) < all.sqft * 0.02);
      a.equal(S.parseLandXML(xml.replace(/<F>/g, '<F i="1">')).error, 'hidden');
      const m = xml.replace(/<Units>[\s\S]*?<\/Units>/, '<Units><Metric linearUnit="meter" areaUnit="squareMeter" volumeUnit="cubicMeter"/></Units>');
      const mm = S.parseLandXML(m); a.equal(mm.unit, 'meter'); a.ok(Math.abs(mm.pts[0][2] - 500 * 3937 / 1200) < 1e-6);
      a.equal(S.parseLandXML(xml.replace(/linearUnit="[^"]+"/, 'linearUnit="chain"')).error, 'units');
      const cs = S.parseLandXML(xml.replace(/<CoordinateSystem[^>]*>/, '<CoordinateSystem epsgCode="2276" name="TX83-NCF"/>'));
      a.equal(cs.epsg, 2276); a.equal(cs.csName, 'TX83-NCF');
      a.equal(S.parseLandXML(xml.replace('</LandXML>', '')).error, 'xml'); // not well-formed
    }));

    await t.test('single and double quotes read the same: area, hidden faces and coordinate zone', () => inPage(() => {
      const g = grid(24, (x, y) => 600 + x * 0.02, 10);
      let n = 0, xml = X.landxml(g, (x, y) => [x, y], {date: '2026-12-10', lines: ['test']}).replace(/<F>/g, () => (n++ % 3 ? '<F>' : '<F i="1">'));
      xml = xml.replace(/<CoordinateSystem[^>]*>/, '<CoordinateSystem epsgCode="2278" name="TX83-SCF"/>');
      const sq1 = singleQuoted(xml); a.ok(sq1 !== xml && !/="/.test(sq1), 'the copy should use single quotes only');
      const d = S.parseLandXML(xml), s = S.parseLandXML(sq1);
      a.ok(d.sqft > 0); a.equal(s.sqft, d.sqft); a.equal(s.faces.length, d.faces.length);
      a.equal(s.hidden, d.hidden); a.ok(d.hidden > 0);
      a.equal(s.epsg, 2278); a.equal(d.epsg, 2278); a.equal(s.csName, d.csName);
      a.equal(s.unit, d.unit); a.deepEqual(s.pts.slice(0, 5), d.pts.slice(0, 5));
      // a mix of quote styles and an entity in an attribute read the same too
      const mixed = xml.replace(/<F i="1">/g, "<F i='1'>").replace('name="TX83-SCF"', 'name="TX83&#45;SCF"');
      const x2 = S.parseLandXML(mixed); a.equal(x2.hidden, d.hidden); a.equal(x2.sqft, d.sqft); a.equal(x2.csName, 'TX83-SCF');
    }));

    await t.test('two surfaces are refused the same way in either order and either quote style', () => inPage(() => {
      const g = grid(10, () => 500, 10), one = X.landxml(g, (x, y) => [x, y], {date: '2026-12-10', lines: ['t'], surfaceName: 'Existing'});
      const block = one.match(/<Surface\s[\s\S]*?<\/Surface>/)[0], named = nm => block.replace(/^<Surface\s+name="[^"]*"/, `<Surface name="${nm}"`);
      const two = (p, q) => one.replace(block, named(p) + named(q));
      for(const f of [x => x, singleQuoted]){
        const ab = S.parseLandXML(f(two('Existing', 'Design'))), ba = S.parseLandXML(f(two('Design', 'Existing')));
        a.equal(ab.error, 'surfaces'); a.equal(ba.error, 'surfaces');
        a.deepEqual(ab.names.slice().sort(), ['Design', 'Existing']); a.deepEqual(ba.names.slice().sort(), ['Design', 'Existing']);
      }
      a.ok(S.parseLandXML(one).faces.length > 0);
    }));
  } finally {
    try { ws && ws.close(); } catch(_){}
    chrome.kill();
    await new Promise(r => setTimeout(r, 300)); try { fs.rmSync(dir, {recursive: true, force: true}); } catch(_){}
  }
});

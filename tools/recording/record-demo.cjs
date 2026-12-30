// Records a scripted Site Screen v2 run (sample tract, dry) through the CDP screencast, with a drawn cursor.
const { chromium } = require('playwright'); const fs = require('fs');
const OUT = '/tmp/rec/frames'; fs.rmSync(OUT, {recursive:true, force:true}); fs.mkdirSync(OUT, {recursive:true});
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({viewport:{width:960, height:600}, deviceScaleFactor:2});
  const p = await ctx.newPage(); const cdp = await ctx.newCDPSession(p);
  await p.goto('http://localhost:8765/screen/?preview=1&dry=1', {waitUntil:'load'}); await p.waitForTimeout(2500);
  await p.addStyleTag({content:`#rc{position:fixed;z-index:99999;left:0;top:0;width:22px;height:22px;pointer-events:none;transition:transform .55s cubic-bezier(.3,.7,.2,1);filter:drop-shadow(0 2px 3px rgba(0,0,0,.5))}#rc.down svg{transform:scale(.86)}#rc i{position:absolute;left:-14px;top:-14px;width:28px;height:28px;border-radius:50%;border:2px solid rgba(232,190,120,.9);opacity:0}#rc.down i{animation:rp .5s ease-out}@keyframes rp{from{opacity:1;transform:scale(.3)}to{opacity:0;transform:scale(1.4)}}.toast{display:none!important}body.dry::after{display:none!important}`});
  await p.evaluate(() => { const d = document.createElement('div'); d.id = 'rc'; d.innerHTML = '<i></i><svg width="22" height="22" viewBox="0 0 22 22"><path d="M3 2l14 9-6 1.4 3.6 6.6-2.6 1.4-3.6-6.6L3 18z" fill="#fff" stroke="#111" stroke-width="1.2"/></svg>'; document.body.appendChild(d);
    window.__mv = (x,y) => { d.style.transform = `translate(${x}px,${y}px)`; }; window.__click = () => { d.classList.remove('down'); void d.offsetWidth; d.classList.add('down'); }; window.__mv(700, 420); });
  const marks = []; let n = 0, t0 = null;
  cdp.on('Page.screencastFrame', async f => { const t = f.metadata.timestamp; if(t0 === null) t0 = t; const file = `${OUT}/${String(n++).padStart(5,'0')}.jpg`; fs.writeFileSync(file, Buffer.from(f.data, 'base64')); marks.push([file, t - t0]); try { await cdp.send('Page.screencastFrameAck', {sessionId:f.sessionId}); } catch(_){} });
  await cdp.send('Page.startScreencast', {format:'jpeg', quality:92, maxWidth:1920, maxHeight:1200, everyNthFrame:1});
  const W = ms => p.waitForTimeout(ms);
  const at = async (sel, dx=0.5, dy=0.5) => { const r = await p.locator(sel).first().boundingBox(); const x = r.x + r.width*dx, y = r.y + r.height*dy; await p.evaluate(([x,y]) => window.__mv(x,y), [x,y]); await W(650); return [x,y]; };
  const click = async (sel) => { await at(sel); await p.evaluate(() => window.__click()); await W(120); await p.locator(sel).first().click(); };
  const scrollTo = async (sel, block='start', off=0) => { await p.evaluate(([s,b,o]) => { const e = document.querySelector(s); const y = e.getBoundingClientRect().top + scrollY - (b==='start' ? 70 : 0) + o; window.scrollTo({top:y, behavior:'smooth'}); }, [sel, block, off]); await W(1300); };
  const glide = async (dy, ms) => { const steps = Math.round(ms/40); for(let i=0;i<steps;i++){ await p.evaluate(d => window.scrollBy(0, d), dy/steps); await W(40); } };
  const mark = l => console.log('MARK', l, n);
  // 1 Find
  mark('find'); await W(900); await at('#loc', 0.3); await p.locator('#loc').first().click(); await p.keyboard.type('Industrial tract, Southern Dallas County', {delay:38}); await W(500);
  await p.locator('#loc').fill(''); await W(150);
  // 2 Paste (sample)
  mark('paste'); await click('#samples [data-s="ind"]'); await W(2300);
  // 3 Read
  mark('read'); await scrollTo('#results'); await W(1400); await scrollTo('#checks'); await W(1400); await glide(560, 3600); await W(900); await glide(380, 2200); await W(700);
  // 4 Draw
  mark('draw'); await p.evaluate(() => { const m = document.getElementById('more'); if(m) m.open = true; }); await scrollTo('#more'); await W(2400);
  await click('#tabModel'); await W(2800); await click('#tabSheet'); await W(600);
  // 5 Deliver
  mark('deliver'); await scrollTo('#packet'); await W(2000); await p.evaluate(() => document.getElementById('btnProposal').click()); await W(700); await scrollTo('#quote'); await W(1200);
  await at('#quote button, #quote .chip, #quote label', 0.5, 0.5).catch(()=>{}); await W(1800);
  mark('end');
  await cdp.send('Page.stopScreencast'); await W(300);
  fs.writeFileSync('/tmp/rec/marks.json', JSON.stringify(marks)); console.log('frames', n, 'secs', marks.length ? marks[marks.length-1][1].toFixed(1) : 0);
  await b.close();
})();

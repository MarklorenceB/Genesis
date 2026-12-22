// node tools/shots.mjs 5,20,60 [--w 1470 --h 956 --scale 1 --q high]  -> .shots/*.jpg
import { chromium } from 'playwright-core'; import fs from 'node:fs';
const a = process.argv.slice(2), o = (k, d) => { const i = a.indexOf('--' + k); return i < 0 ? d : a[i + 1]; };
const times = (a[0] && !a[0].startsWith('--') ? a[0] : '6,15,20,30,42,50,60,72,82,92,97.5,106,118,124,130,138,146,150,158,166,174,181,189,194,202,210,216,220,225,230,236,246,251,258,266').split(',').map(Number);
const url = o('url', 'http://localhost:5199/'), dir = o('dir', '.shots'); fs.mkdirSync(dir, { recursive: true });
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars'] });
const p = await b.newPage({ viewport: { width: +o('w', 1470), height: +o('h', 956) }, deviceScaleFactor: 1 }); const logs = []; p.on('console', m => { if (['error', 'warning'].includes(m.type())) logs.push(m.text().slice(0, 1800)); }); p.on('pageerror', e => logs.push('PAGEERROR ' + e.message + (e.stack || '').slice(0, 400)));
await p.goto(`${url}?manual&debug&nowarm&scale=${o('scale', 1)}${o('q') ? '&q=' + o('q') : ''}`); await p.waitForFunction(() => window.__genesis?.ready, null, { timeout: 120000 }).catch(() => logs.push('TIMEOUT waiting for ready'));
if (!logs.some(l => /PAGEERROR|TIMEOUT/.test(l))) { console.log(await p.evaluate(() => { const g = __genesis.gl, e = g.getExtension('WEBGL_debug_renderer_info'); return g.getParameter(e.UNMASKED_RENDERER_WEBGL) + ' tier ' + __genesis.q.name; }));
  for (const t of times) { await p.evaluate(t => new Promise(r => { __genesis.setTime(40 + t); __genesis.still(t, 3); requestAnimationFrame(() => { __genesis.still(t, 1); r(); }); }), t); await p.screenshot({ path: `${dir}/${String(t).padStart(5, '0')}.jpg`, type: 'jpeg', quality: 90 }); } }
[...new Set(logs)].slice(0, 12).forEach(l => console.log('LOG', l)); await b.close();

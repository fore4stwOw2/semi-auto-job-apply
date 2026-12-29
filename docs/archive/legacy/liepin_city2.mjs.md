# liepin_city2.mjs（已停用）

~~~~javascript
import fs from 'node:fs';
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
const pages = await listPages();
const t = pages.find(p => p.url.includes('c.liepin.com/resume/create'));
const c = await connectPage(p => p.id === t.id);
const r = await c.evaluate(`(() => {
  const s = [...document.querySelectorAll('input')].find(e => e.type === 'search' && e.getBoundingClientRect().width > 100);
  const dds = [...document.querySelectorAll('[class*=dropdown], [class*=select-dropdown], [class*=option], [role=listbox]')].filter(e => { const b = e.getBoundingClientRect(); return b.width>0 && b.height>0; });
  return JSON.stringify({val: s ? s.value : null, dds: dds.slice(0,8).map(e => ({cls: String(e.className).slice(0,60), txt: (e.innerText||'').replace(/\\s+/g,' ').slice(0,300)}))});
})()`);
console.log(r.slice(0,1500));
const shot = await c.send('Page.captureScreenshot', {format:'png'});
fs.writeFileSync('shot_liepin_city.png', Buffer.from(shot.data, 'base64'));
c.close(); process.exit(0);

~~~~

# liepin_work_findopts.mjs（已停用）

~~~~javascript
import fs from 'node:fs';
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
const pages = await listPages();
const t = pages.find(p => p.url.includes('c.liepin.com/resume/create'));
const c = await connectPage(p => p.id === t.id);
const r = await c.evaluate(`(() => {
  const dds = [...document.querySelectorAll('[class*=dropdown]')].map(e => ({cls:String(e.className).slice(0,60), w:Math.round(e.getBoundingClientRect().width), txt:(e.innerText||'').replace(/\\s+/g,' ').slice(0,100)}));
  return JSON.stringify(dds.slice(-8));
})()`);
console.log(r.slice(0,1500));
const shot = await c.send('Page.captureScreenshot', {format:'png'});
fs.writeFileSync('shot_liepin_ind.png', Buffer.from(shot.data,'base64'));
c.close(); process.exit(0);

~~~~

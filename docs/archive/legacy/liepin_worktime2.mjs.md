# liepin_worktime2.mjs（已停用）

~~~~javascript
import fs from 'node:fs';
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
const pages = await listPages();
const t = pages.find(p => p.url.includes('c.liepin.com/resume/create'));
const c = await connectPage(p => p.id === t.id);
const dd = await c.evaluate(`(() => {
  const dd = [...document.querySelectorAll('[class*=dropdown], [class*=picker], [class*=panel]')].filter(e => { const b=e.getBoundingClientRect(); return b.width>0 && b.height>0; });
  return JSON.stringify(dd.slice(-8).map(e => ({cls:String(e.className).slice(0,60), txt:(e.innerText||'').replace(/\\s+/g,' ').slice(0,200)})));
})()`);
console.log(dd.slice(0,1500));
const shot = await c.send('Page.captureScreenshot', {format:'png'});
fs.writeFileSync('shot_liepin_worktime.png', Buffer.from(shot.data,'base64'));
c.close(); process.exit(0);

~~~~

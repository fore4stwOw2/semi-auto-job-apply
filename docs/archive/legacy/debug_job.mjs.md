# debug_job.mjs（已停用）

~~~~javascript
import fs from 'node:fs';
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
const t = (await listPages()).find(p => p.url.includes('/job_detail/'));
const c = await connectPage(p => p.id === t.id);
const raw = await c.evaluate(`(() => {
  const els = [...document.querySelectorAll('div,a,button,span')].filter(e => (e.innerText||'').trim()==='立即沟通');
  return JSON.stringify({url: location.href, n: els.length, els: els.map(e => { const r = e.getBoundingClientRect(); return {x:r.x,y:r.y,w:r.width,h:r.height,cls:String(e.className).slice(0,50), vis: r.width>0&&r.height>0}; }), vh: innerHeight, sc: scrollY});
})()`);
console.log(raw);
const shot = await c.send('Page.captureScreenshot', { format: 'png' });
fs.writeFileSync('shot_debug.png', Buffer.from(shot.data, 'base64'));
c.close(); process.exit(0);

~~~~

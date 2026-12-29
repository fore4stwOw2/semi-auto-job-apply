# debug_chiguang.mjs（已停用）

~~~~javascript
import fs from 'node:fs';
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
import { bossUrl } from './lib/search.mjs';

const { url } = bossUrl(process.argv[2]);
const t = (await listPages()).find(p => p.url.includes('/web/geek/chat'));
const c = await connectPage(p => p.id === t.id);
await c.send('Page.navigate', { url });
await sleep(5000);
const info = await c.evaluate(`(() => {
  const els = [...document.querySelectorAll('div,a,button,span')].filter(e => (e.innerText||'').trim()==='立即沟通');
  return JSON.stringify({url: location.href, n: els.length, rects: els.map(e => {const r=e.getBoundingClientRect(); return {x:Math.round(r.x), y:Math.round(r.y), w:Math.round(r.width), h:Math.round(r.height), cls:String(e.className).slice(0,50), parentCls:String(e.parentElement.className).slice(0,50)};}), vw: innerWidth, vh: innerHeight, scrollY});
})()`);
console.log('INFO', info);
const shot = await c.send('Page.captureScreenshot', { format: 'png' });
fs.writeFileSync('shot_job.png', Buffer.from(shot.data, 'base64'));
c.close(); process.exit(0);

~~~~

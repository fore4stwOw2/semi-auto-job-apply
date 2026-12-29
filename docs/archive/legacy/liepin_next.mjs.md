# liepin_next.mjs（已停用）

~~~~javascript
import fs from 'node:fs';
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
const pages = await listPages();
const t = pages.find(p => p.url.includes('c.liepin.com/resume/create'));
const c = await connectPage(p => p.id === t.id);
const r = await c.evaluate(`(() => {
  const btn = [...document.querySelectorAll('button')].find(e => (e.innerText||'').trim() === '下一步' && e.getBoundingClientRect().width > 0);
  if (!btn) return 'no-btn';
  btn.click(); return 'clicked';
})()`);
console.log(r);
await sleep(2500);
const out = await c.evaluate(`JSON.stringify({url: location.href, title: document.title.slice(0,50), body: document.body.innerText.replace(/\\s+/g,' ').slice(0,1200)})`);
console.log(out.slice(0,1600));
const shot = await c.send('Page.captureScreenshot', {format:'png'});
fs.writeFileSync('shot_liepin_next.png', Buffer.from(shot.data, 'base64'));
c.close(); process.exit(0);

~~~~

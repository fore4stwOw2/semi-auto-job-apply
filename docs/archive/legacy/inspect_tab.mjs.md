# inspect_tab.mjs（已停用）

~~~~javascript
import fs from 'node:fs';
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
const match = process.argv[2] || 'job_detail';
const t = (await listPages()).find(p => p.url.includes(match));
const c = await connectPage(p => p.id === t.id);
const raw = await c.evaluate(`(() => {
  const body = document.body.innerText.replace(/\\n{2,}/g,'\\n').replace(/[ \\t]+/g,' ');
  const dialogs = [...document.querySelectorAll('[class*=dialog], [class*=modal], [class*=popover], [class*=chat]')].filter(e=>{const r=e.getBoundingClientRect(); return r.width>0&&r.height>0;}).map(e=>String(e.className).slice(0,80)).slice(0,15);
  return JSON.stringify({url: location.href, top: body.slice(0, 500), dialogs});
})()`);
console.log(raw);
const shot = await c.send('Page.captureScreenshot', { format: 'png' });
fs.writeFileSync('shot_tengzhuo.png', Buffer.from(shot.data, 'base64'));
c.close(); process.exit(0);

~~~~

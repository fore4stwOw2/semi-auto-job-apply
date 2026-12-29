# liepin_expect_probe.mjs（已停用）

~~~~javascript
import fs from 'node:fs';
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
const pages = await listPages();
const t = pages.find(p => p.url.includes('c.liepin.com/resume/create'));
const c = await connectPage(p => p.id === t.id);
const r = await c.evaluate(`(() => {
  const ins=[...document.querySelectorAll('input')].map((e,i)=>({i,type:e.type,ph:e.placeholder||'',val:e.value||'',x:Math.round(e.getBoundingClientRect().x),y:Math.round(e.getBoundingClientRect().y),w:Math.round(e.getBoundingClientRect().width)})).filter(x=>x.w>0);
  const txt=document.body.innerText.replace(/\\s+/g,' ').slice(0,600);
  return JSON.stringify({ins, txt});
})()`);
console.log(r.slice(0,2000));
const shot = await c.send('Page.captureScreenshot',{format:'png'});
fs.writeFileSync('shot_liepin_expect.png', Buffer.from(shot.data,'base64'));
c.close(); process.exit(0);

~~~~

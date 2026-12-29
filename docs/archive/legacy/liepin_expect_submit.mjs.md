# liepin_expect_submit.mjs（已停用）

~~~~javascript
import fs from 'node:fs';
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
const pages = await listPages();
const t = pages.find(p => p.url.includes('c.liepin.com/resume/create'));
const c = await connectPage(p => p.id === t.id);
const r = await c.evaluate(`(() => { const b=[...document.querySelectorAll('button')].find(e=>(e.innerText||'').trim()==='开启求职之旅' && e.getBoundingClientRect().width>0); if(!b) return 'no-btn'; b.click(); return 'clicked-submit'; })()`);
console.log(r);
await sleep(3000);
console.log(await c.evaluate(`JSON.stringify({url:location.href, title:document.title.slice(0,50), body:document.body.innerText.replace(/\\s+/g,' ').slice(0,800)})`).then(x=>x.slice(0,1200)));
const shot = await c.send('Page.captureScreenshot',{format:'png'});
fs.writeFileSync('shot_liepin_submit.png', Buffer.from(shot.data,'base64'));
c.close(); process.exit(0);

~~~~

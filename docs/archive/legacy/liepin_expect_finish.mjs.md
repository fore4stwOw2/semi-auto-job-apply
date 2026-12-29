# liepin_expect_finish.mjs（已停用）

~~~~javascript
import fs from 'node:fs';
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
const pages = await listPages();
const t = pages.find(p => p.url.includes('c.liepin.com/resume/create'));
const c = await connectPage(p => p.id === t.id);
async function mouseClick(x, y) {
  await c.send('Input.dispatchMouseEvent',{type:'mouseMoved',x,y});
  await sleep(100);
  await c.send('Input.dispatchMouseEvent',{type:'mousePressed',x,y,button:'left',clickCount:1});
  await sleep(70);
  await c.send('Input.dispatchMouseEvent',{type:'mouseReleased',x,y,button:'left',clickCount:1});
}
// first field -> 12k
await mouseClick(324.5, 484);
await sleep(600);
await c.evaluate(`(() => { const h=[...document.querySelectorAll('.rc-virtual-list-holder')].find(e=>e.getBoundingClientRect().width>0); if(h){ h.scrollTop=250; h.dispatchEvent(new Event('scroll',{bubbles:true})); } return !!h; })()`);
await sleep(300);
let r = await c.evaluate(`(() => { const el=[...document.querySelectorAll('.ant-c-select-item-option')].filter(e=>e.getBoundingClientRect().width>0).find(e=>(e.innerText||'').trim()==='12k'); if(!el) return 'no'; el.click(); return 'clicked12k'; })()`);
console.log(r);
await sleep(400);
// click heading to close
await mouseClick(600, 260);
await sleep(300);
let shot = await c.send('Page.captureScreenshot',{format:'png'});
fs.writeFileSync('shot_liepin_expect8.png', Buffer.from(shot.data,'base64'));
// click submit
r = await c.evaluate(`(() => { const b=[...document.querySelectorAll('button')].find(e=>(e.innerText||'').trim()==='开启求职之旅' && e.getBoundingClientRect().width>0); if(!b) return 'no-btn'; b.click(); return 'clicked-submit'; })()`);
console.log(r);
await sleep(2500);
console.log(await c.evaluate(`JSON.stringify({url:location.href, title:document.title.slice(0,50), body:document.body.innerText.replace(/\\s+/g,' ').slice(0,800)})`).then(x=>x.slice(0,1200)));
shot = await c.send('Page.captureScreenshot',{format:'png'});
fs.writeFileSync('shot_liepin_expect9.png', Buffer.from(shot.data,'base64'));
c.close(); process.exit(0);

~~~~

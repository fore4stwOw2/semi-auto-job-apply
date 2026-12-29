# liepin_salary_fix2.mjs（已停用）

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
async function scrollList(top) {
  await c.evaluate(`(() => { const h=[...document.querySelectorAll('.rc-virtual-list-holder')].find(e=>e.getBoundingClientRect().width>0); if(h){ h.scrollTop=${top}; h.dispatchEvent(new Event('scroll',{bubbles:true})); } return !!h; })()`);
  await sleep(350);
}
async function visibleOpts() {
  return await c.evaluate(`JSON.stringify([...new Set([...document.querySelectorAll('.ant-c-select-item-option')].filter(e=>e.getBoundingClientRect().width>0).map(e=>(e.innerText||'').trim()))])`);
}

// Step 1: click first field
await mouseClick(324.5, 484);
await sleep(600);
await scrollList(0);
let opts = await visibleOpts(); console.log('first@0:', opts.slice(0,200));
await scrollList(250);
opts = await visibleOpts(); console.log('first@250:', opts.slice(0,200));
let r = await c.evaluate(`(() => { const el=[...document.querySelectorAll('.ant-c-select-item-option')].filter(e=>e.getBoundingClientRect().width>0).find(e=>(e.innerText||'').trim()==='12k'); if(!el) return 'no-12k'; el.click(); return 'clicked-12k'; })()`);
console.log('click 12k:', r);
await sleep(500);
let shot = await c.send('Page.captureScreenshot',{format:'png'});
fs.writeFileSync('shot_liepin_expect4.png', Buffer.from(shot.data,'base64'));

// Step 2: click second field
await mouseClick(424.5, 484);
await sleep(600);
console.log('after 2nd click options:', (await visibleOpts()).slice(0,200));
await scrollList(400);
opts = await visibleOpts(); console.log('2nd@400:', opts.slice(0,200));
r = await c.evaluate(`(() => { const el=[...document.querySelectorAll('.ant-c-select-item-option')].filter(e=>e.getBoundingClientRect().width>0).find(e=>(e.innerText||'').trim()==='20k'); if(!el) return 'no-20k'; el.click(); return 'clicked-20k'; })()`);
console.log('click 20k:', r);
await sleep(700);
shot = await c.send('Page.captureScreenshot',{format:'png'});
fs.writeFileSync('shot_liepin_expect5.png', Buffer.from(shot.data,'base64'));
c.close(); process.exit(0);

~~~~

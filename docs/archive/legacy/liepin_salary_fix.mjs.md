# liepin_salary_fix.mjs（已停用）

~~~~javascript
import fs from 'node:fs';
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
const pages = await listPages();
const t = pages.find(p => p.url.includes('c.liepin.com/resume/create'));
const c = await connectPage(p => p.id === t.id);

async function mouseClick(x, y) {
  await c.send('Input.dispatchMouseEvent',{type:'mouseMoved',x,y});
  await sleep(120);
  await c.send('Input.dispatchMouseEvent',{type:'mousePressed',x,y,button:'left',clickCount:1});
  await sleep(70);
  await c.send('Input.dispatchMouseEvent',{type:'mouseReleased',x,y,button:'left',clickCount:1});
}

// 1) first select -> 12k
await mouseClick(324.5, 484);
await sleep(800);
let r = await c.evaluate(`(() => { const el=[...document.querySelectorAll('.ant-c-select-item-option')].filter(e=>e.getBoundingClientRect().width>0).find(e=>(e.innerText||'').trim()==='12k'); if(!el) return 'no-12k'; el.click(); return 'clicked-12k'; })()`);
console.log('first select 12k:', r);
await sleep(500);
console.log('after: body.', await c.evaluate(`document.body.innerText.replace(/\\s+/g,' ').slice(180,300)`));

// 2) second select
await mouseClick(424.5, 484);
await sleep(800);
r = await c.evaluate(`JSON.stringify([...new Set([...document.querySelectorAll('.ant-c-select-item-option')].filter(e=>e.getBoundingClientRect().width>0).map(e=>(e.innerText||'').trim()))])`);
console.log('second options:', r.slice(0,200));
// scroll to 400 and click 20k immediately
let s = await c.evaluate(`(() => { const h=[...document.querySelectorAll('.rc-virtual-list-holder')].find(e=>e.getBoundingClientRect().width>0); if(!h) return 'no-holder'; h.scrollTop=400; h.dispatchEvent(new Event('scroll',{bubbles:true})); return 'scrolled'; })()`);
console.log(s);
await sleep(350);
r = await c.evaluate(`(() => { const el=[...document.querySelectorAll('.ant-c-select-item-option')].filter(e=>e.getBoundingClientRect().width>0).find(e=>(e.innerText||'').trim()==='20k'); if(!el) return 'no-20k'; el.click(); return 'clicked-20k'; })()`);
console.log('second click 20k:', r);
await sleep(800);
const shot = await c.send('Page.captureScreenshot',{format:'png'});
fs.writeFileSync('shot_liepin_expect3.png', Buffer.from(shot.data,'base64'));
console.log('text:', (await c.evaluate(`document.body.innerText.replace(/\\s+/g,' ')`)).slice(150,300));
c.close(); process.exit(0);

~~~~

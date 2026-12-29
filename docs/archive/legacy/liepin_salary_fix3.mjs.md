# liepin_salary_fix3.mjs（已停用）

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
async function clickOpt(name) {
  return await c.evaluate(`(() => { const el=[...document.querySelectorAll('.ant-c-select-item-option')].filter(e=>e.getBoundingClientRect().width>0).find(e=>(e.innerText||'').trim()===${JSON.stringify(name)}); if(!el) return 'no-'+${JSON.stringify(name)}; el.click(); return 'clicked-'+${JSON.stringify(name)}; })()`);
}

// 1) first field -> 12k
await mouseClick(324.5, 484);
await sleep(600);
await scrollList(250);
console.log('set 12k:', await clickOpt('12k'));
await sleep(500);
// close dropdown
await c.send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
await c.send('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
await sleep(400);
let shot = await c.send('Page.captureScreenshot',{format:'png'});
fs.writeFileSync('shot_liepin_salary6.png', Buffer.from(shot.data,'base64'));

// 2) second field -> 20k
await mouseClick(424.5, 484);
await sleep(700);
let opts = await c.evaluate(`JSON.stringify([...new Set([...document.querySelectorAll('.ant-c-select-item-option')].filter(e=>e.getBoundingClientRect().width>0).map(e=>(e.innerText||'').trim()))])`);
console.log('options after 2nd click:', opts.slice(0,200));
await scrollList(400);
console.log('set 20k:', await clickOpt('20k'));
await sleep(500);
shot = await c.send('Page.captureScreenshot',{format:'png'});
fs.writeFileSync('shot_liepin_salary7.png', Buffer.from(shot.data,'base64'));
c.close(); process.exit(0);

~~~~

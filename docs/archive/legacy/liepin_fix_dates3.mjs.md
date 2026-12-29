# liepin_fix_dates3.mjs（已停用）

~~~~javascript
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
const pages = await listPages();
const t = pages.find(p => p.url.includes('c.liepin.com/resume/create'));
const c = await connectPage(p => p.id === t.id);
// blur and click neutral heading
await c.evaluate(`(() => { if (document.activeElement) document.activeElement.blur(); const h=[...document.querySelectorAll('div,span')].find(e=>(e.innerText||'').trim()==='你最近一段工作经历'); if (h) h.click(); return true; })()`);
await sleep(700);
console.log('visible pickers after blur:', await c.evaluate(`JSON.stringify([...document.querySelectorAll('.ant-c-picker-dropdown')].filter(e=>e.getBoundingClientRect().width>0).map(d=>(d.innerText||'').replace(/\\s+/g,' ').slice(0,80)))`));
// click 入职 input again
const rect = await c.evaluate(`(() => { const inp=[...document.querySelectorAll('input')].find(e=>(e.placeholder||'').includes('入职时间')); if(!inp) return 'no'; const b=inp.getBoundingClientRect(); return JSON.stringify({x:b.x+b.width/2,y:b.y+b.height/2}); })()`);
console.log('rect', rect);
const p = JSON.parse(rect);
await c.send('Input.dispatchMouseEvent',{type:'mouseMoved',x:p.x,y:p.y});
await sleep(120);
await c.send('Input.dispatchMouseEvent',{type:'mousePressed',x:p.x,y:p.y,button:'left',clickCount:1});
await sleep(70);
await c.send('Input.dispatchMouseEvent',{type:'mouseReleased',x:p.x,y:p.y,button:'left',clickCount:1});
await sleep(700);
console.log('picker after click:', await c.evaluate(`JSON.stringify([...document.querySelectorAll('.ant-c-picker-dropdown')].filter(e=>e.getBoundingClientRect().width>0).map(d=>(d.innerText||'').replace(/\\s+/g,' ').slice(0,200)))`));
c.close(); process.exit(0);

~~~~

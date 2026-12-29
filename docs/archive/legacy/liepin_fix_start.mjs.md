# liepin_fix_start.mjs（已停用）

~~~~javascript
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
const pages = await listPages();
const t = pages.find(p => p.url.includes('c.liepin.com/resume/create'));
const c = await connectPage(p => p.id === t.id);
const rect = await c.evaluate(`(() => { const inp=[...document.querySelectorAll('input')].find(e=>(e.placeholder||'').includes('入职时间')); if(!inp) return 'no'; const b=inp.getBoundingClientRect(); return JSON.stringify({x:b.x+b.width/2,y:b.y+b.height/2}); })()`);
console.log('rect', rect);
const p = JSON.parse(rect);
await c.send('Input.dispatchMouseEvent',{type:'mouseMoved',x:p.x,y:p.y});
await sleep(150);
await c.send('Input.dispatchMouseEvent',{type:'mousePressed',x:p.x,y:p.y,button:'left',clickCount:1});
await sleep(75);
await c.send('Input.dispatchMouseEvent',{type:'mouseReleased',x:p.x,y:p.y,button:'left',clickCount:1});
await sleep(700);
console.log('picker:', await c.evaluate(`JSON.stringify([...document.querySelectorAll('.ant-c-picker-dropdown')].filter(e=>e.getBoundingClientRect().width>0).map(d=>(d.innerText||'').replace(/\\s+/g,' ').slice(0,160)))`));
let r = await c.evaluate(`(() => {
  const dds=[...document.querySelectorAll('.ant-c-picker-dropdown')].filter(e=>e.getBoundingClientRect().width>0);
  const d = dds[dds.length-1]; if(!d) return 'no-picker';
  if ((d.innerText||'').includes('至今')) return 'still-tillnow';
  const cell=[...d.querySelectorAll('.ant-c-picker-cell-inner')].find(e=>(e.innerText||'').trim()==='6月');
  if(!cell) return 'no-6月';
  cell.click(); return 'clicked-6月';
})()`);
console.log(r);
await sleep(600);
console.log('after:', await c.evaluate(`JSON.stringify([...document.querySelectorAll('input')].filter(e=>e.type==='text').map(e=>({ph:e.placeholder,val:e.value})))`));
c.close(); process.exit(0);

~~~~

# liepin_startdate.mjs（已停用）

~~~~javascript
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
const pages = await listPages();
const t = pages.find(p => p.url.includes('c.liepin.com/resume/create'));
const c = await connectPage(p => p.id === t.id);
// click 入职时间 input
const r = await c.evaluate(`(() => {
  const inp = [...document.querySelectorAll('input')].find(e => e.placeholder === '入职时间');
  if (!inp) return 'no-input';
  const b = inp.getBoundingClientRect();
  return JSON.stringify({x: b.x + b.width/2, y: b.y + b.height/2});
})()`);
console.log('rect', r);
const p = JSON.parse(r);
await c.send('Input.dispatchMouseEvent',{type:'mouseMoved',x:p.x,y:p.y});
await sleep(120);
await c.send('Input.dispatchMouseEvent',{type:'mousePressed',x:p.x,y:p.y,button:'left',clickCount:1});
await sleep(70);
await c.send('Input.dispatchMouseEvent',{type:'mouseReleased',x:p.x,y:p.y,button:'left',clickCount:1});
await sleep(1000);
const dd = await c.evaluate(`(() => {
  const dd = [...document.querySelectorAll('.ant-c-picker-dropdown')].filter(e => e.getBoundingClientRect().width > 0);
  const d = dd[dd.length-1];
  if (!d) return 'no-dd';
  const year = (d.innerText||'').match(/\\d{4}年/);
  const months = [...d.querySelectorAll('.ant-c-picker-cell-inner')].map(e=>(e.innerText||'').trim()).filter(Boolean).slice(0,80);
  return JSON.stringify({year: year ? year[0] : null, months: [...new Set(months)].slice(0,20), txt:(d.innerText||'').replace(/\\s+/g,' ').slice(0,100)});
})()`);
console.log(dd.slice(0,800));
c.close(); process.exit(0);

~~~~

# liepin_salary.mjs（已停用）

~~~~javascript
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
const pages = await listPages();
const t = pages.find(p => p.url.includes('c.liepin.com/resume/create'));
const c = await connectPage(p => p.id === t.id);
const r = await c.evaluate(`(() => {
  const ins = [...document.querySelectorAll('input[type=search]')].find(e => Math.round(e.getBoundingClientRect().x) === 672 && Math.round(e.getBoundingClientRect().y) > 430);
  if (!ins) return 'no';
  const sel = ins.closest('.ant-c-select');
  const b = sel.getBoundingClientRect();
  return JSON.stringify({x: b.x + b.width/2, y: b.y + b.height/2});
})()`);
console.log('rect', r);
if (r !== 'no') {
  const p = JSON.parse(r);
  await c.send('Input.dispatchMouseEvent',{type:'mouseMoved',x:p.x,y:p.y});
  await sleep(120);
  await c.send('Input.dispatchMouseEvent',{type:'mousePressed',x:p.x,y:p.y,button:'left',clickCount:1});
  await sleep(70);
  await c.send('Input.dispatchMouseEvent',{type:'mouseReleased',x:p.x,y:p.y,button:'left',clickCount:1});
  await sleep(900);
}
const dd = await c.evaluate(`(() => {
  const dds = [...document.querySelectorAll('.ant-c-select-dropdown')].filter(e => e.getBoundingClientRect().width > 0);
  return JSON.stringify(dds.map(e => ({t:(e.innerText||'').replace(/\\s+/g,' ').slice(0,300), items:[...e.querySelectorAll('[class*=select-item], [role=option], li')].map(x=>(x.innerText||'').trim()).filter(Boolean).slice(0,20)})));
})()`);
console.log(dd.slice(0,1200));
c.close(); process.exit(0);

~~~~

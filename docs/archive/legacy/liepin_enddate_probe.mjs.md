# liepin_enddate_probe.mjs（已停用）

~~~~javascript
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
const pages = await listPages();
const t = pages.find(p => p.url.includes('c.liepin.com/resume/create'));
const c = await connectPage(p => p.id === t.id);
const rect = await c.evaluate(`(() => {
  const inp = [...document.querySelectorAll('input')].find(e => e.placeholder === '请选择离职时间' || e.placeholder === '离职时间');
  if (!inp) return 'no-input';
  const b = inp.getBoundingClientRect(); return JSON.stringify({x: b.x + b.width/2, y: b.y + b.height/2});
})()`);
console.log('rect', rect);
if (rect !== 'no-input') {
  const p = JSON.parse(rect);
  await c.send('Input.dispatchMouseEvent',{type:'mouseMoved',x:p.x,y:p.y});
  await sleep(120);
  await c.send('Input.dispatchMouseEvent',{type:'mousePressed',x:p.x,y:p.y,button:'left',clickCount:1});
  await sleep(70);
  await c.send('Input.dispatchMouseEvent',{type:'mouseReleased',x:p.x,y:p.y,button:'left',clickCount:1});
  await sleep(800);
}
const dd = await c.evaluate(`(() => {
  const cands = [...document.querySelectorAll('.ant-c-picker-dropdown')].filter(e => e.getBoundingClientRect().width > 0);
  const d = cands[cands.length-1];
  if (!d) return 'no-dd';
  return JSON.stringify({txt:(d.innerText||'').replace(/\\s+/g,' ').slice(0,300), xtras:[...d.querySelectorAll('button,a,span')].map(e=>(e.innerText||'').trim()).filter(x=>x && x.length<10).slice(0,12)});
})()`);
console.log(dd.slice(0,800));
c.close(); process.exit(0);

~~~~

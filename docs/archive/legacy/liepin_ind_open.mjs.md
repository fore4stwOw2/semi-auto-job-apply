# liepin_ind_open.mjs（已停用）

~~~~javascript
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
const pages = await listPages();
const t = pages.find(p => p.url.includes('c.liepin.com/resume/create'));
const c = await connectPage(p => p.id === t.id);
const rect = await c.evaluate(`(() => {
  const labels = [...document.querySelectorAll('label,div,span')].filter(e => (e.innerText||'').trim() === '所属行业');
  let lab = labels[labels.length-1];
  let box = lab; 
  // climb to form item row
  for (let i=0;i<6 && box;i++) { if ((box.innerText||'').includes('请选择')) break; box = box.parentElement; }
  const sel = box ? box.querySelector('.ant-c-select-selector, .ant-c-select') : null;
  if (!sel) return 'no-sel';
  const b = sel.getBoundingClientRect();
  return JSON.stringify({x: b.x + b.width/2, y: b.y + b.height/2, w: b.width, h: b.height});
})()`);
console.log('rect', rect);
if (rect !== 'no-sel') {
  const p = JSON.parse(rect);
  await c.send('Input.dispatchMouseEvent', {type:'mouseMoved', x:p.x, y:p.y});
  await sleep(150);
  await c.send('Input.dispatchMouseEvent', {type:'mousePressed', x:p.x, y:p.y, button:'left', clickCount:1});
  await sleep(80);
  await c.send('Input.dispatchMouseEvent', {type:'mouseReleased', x:p.x, y:p.y, button:'left', clickCount:1});
  await sleep(1200);
}
const dd = await c.evaluate(`(() => {
  const dds = [...document.querySelectorAll('.ant-c-select-dropdown')].filter(e => e.getBoundingClientRect().width > 0);
  const d = dds[dds.length-1];
  if (!d) return 'no-dd';
  return JSON.stringify({txt:(d.innerText||'').replace(/\\s+/g,' ').slice(0,500), items:[...d.querySelectorAll('[class*=select-item], [role=option], li, div')].map(e=>(e.innerText||'').trim()).filter(x=>x && x.length<30).slice(0,30)});
})()`);
console.log(dd.slice(0,1200));
c.close(); process.exit(0);

~~~~

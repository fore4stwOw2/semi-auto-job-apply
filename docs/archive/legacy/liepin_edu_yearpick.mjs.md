# liepin_edu_yearpick.mjs（已停用）

~~~~javascript
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
const pages = await listPages();
const t = pages.find(p => p.url.includes('c.liepin.com/resume/create'));
const c = await connectPage(p => p.id === t.id);
let r = await c.evaluate(`(() => {
  const panels=[...document.querySelectorAll('.ant-c-picker-panel')].filter(e=>e.getBoundingClientRect().width>0);
  const p = panels[panels.length-1];
  if (!p) return 'no-panel';
  const cell=[...p.querySelectorAll('*')].filter(e=>{const b=e.getBoundingClientRect(); return b.width>0&&b.height>0&&(e.innerText||'').trim()==='2020'&&e.children.length===0;});
  if (!cell.length) return 'no-2020';
  cell[0].click(); return 'clicked-2020 cls='+String(cell[0].className).slice(0,40);
})()`);
console.log(r);
await sleep(600);
// now month panel
r = await c.evaluate(`(() => {
  const panels=[...document.querySelectorAll('.ant-c-picker-panel')].filter(e=>e.getBoundingClientRect().width>0);
  const p = panels[panels.length-1];
  if (!p) return 'no-panel2';
  const txt=(p.innerText||'').replace(/\\s+/g,' ').slice(0,200);
  const cell=[...p.querySelectorAll('*')].filter(e=>{const b=e.getBoundingClientRect(); return b.width>0&&b.height>0&&(e.innerText||'').trim()==='7月'&&e.children.length===0;});
  if (!cell.length) return 'no-7月 | ' + txt;
  cell[0].click(); return 'clicked-7月 cls='+String(cell[0].className).slice(0,40) + ' | ' + txt;
})()`);
console.log(r);
await sleep(600);
console.log('inputs:', await c.evaluate(`JSON.stringify([...document.querySelectorAll('input')].filter(e=>e.type==='text').map(e=>({ph:e.placeholder,val:e.value})))`));
c.close(); process.exit(0);

~~~~

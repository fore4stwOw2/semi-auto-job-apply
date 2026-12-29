# liepin_date_pick.mjs（已停用）

~~~~javascript
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
const pages = await listPages();
const t = pages.find(p => p.url.includes('c.liepin.com/resume/create'));
const c = await connectPage(p => p.id === t.id);
let r = await c.evaluate(`(() => {
  const dd = [...document.querySelectorAll('.ant-c-picker-dropdown')].find(e => e.getBoundingClientRect().width>0);
  const cell = [...dd.querySelectorAll('.ant-c-picker-cell-inner')].find(e => (e.innerText||'').trim() === '2026');
  if (!cell) return 'no-2026';
  cell.click(); return 'clicked-2026';
})()`);
console.log(r);
await sleep(600);
r = await c.evaluate(`(() => {
  const dd = [...document.querySelectorAll('.ant-c-picker-dropdown')].find(e => e.getBoundingClientRect().width>0);
  if (!dd) return 'no-dd';
  const cells = [...dd.querySelectorAll('.ant-c-picker-cell-inner')].map(e => (e.innerText||'').trim()).filter(Boolean);
  return JSON.stringify({header:(dd.querySelector('.ant-c-picker-header-view')?.innerText||'').trim(), cells:[...new Set(cells)].slice(0,20)});
})()`);
console.log(r);
// now click 6月
r = await c.evaluate(`(() => {
  const dd = [...document.querySelectorAll('.ant-c-picker-dropdown')].find(e => e.getBoundingClientRect().width>0);
  const cell = [...dd.querySelectorAll('.ant-c-picker-cell-inner')].find(e => (e.innerText||'').trim() === '6月');
  if (!cell) return 'no-6月';
  cell.click(); return 'clicked-6月';
})()`);
console.log(r);
await sleep(700);
console.log('inputs:', await c.evaluate(`JSON.stringify([...document.querySelectorAll('input')].filter(e=>e.type==='text').map(e=>e.value))`));
c.close(); process.exit(0);

~~~~

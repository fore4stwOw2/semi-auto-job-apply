# liepin_date_yearview.mjs（已停用）

~~~~javascript
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
const pages = await listPages();
const t = pages.find(p => p.url.includes('c.liepin.com/resume/create'));
const c = await connectPage(p => p.id === t.id);
const r1 = await c.evaluate(`(() => { const b=document.querySelector('.ant-c-picker-year-btn'); if(!b) return 'no-btn'; b.click(); return b.innerText.trim(); })()`);
console.log('clicked year btn:', r1);
await sleep(600);
const r = await c.evaluate(`(() => {
  const dd = [...document.querySelectorAll('.ant-c-picker-dropdown')].find(e => e.getBoundingClientRect().width>0);
  if (!dd) return 'no-dd';
  const cells = [...dd.querySelectorAll('.ant-c-picker-cell-inner')].map(e => (e.innerText||'').trim()).filter(Boolean);
  return JSON.stringify({header: (dd.querySelector('.ant-c-picker-header-view')?.innerText||'').trim(), cells: [...new Set(cells)].slice(0,40)});
})()`);
console.log(r.slice(0,1000));
c.close(); process.exit(0);

~~~~

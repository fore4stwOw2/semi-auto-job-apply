# liepin_city_pick2.mjs（已停用）

~~~~javascript
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
const pages = await listPages();
const t = pages.find(p => p.url.includes('c.liepin.com/resume/create'));
const c = await connectPage(p => p.id === t.id);
const r = await c.evaluate(`(() => {
  const els = [...document.querySelectorAll('button, [class*=btn], span')].filter(e => { const b=e.getBoundingClientRect(); return b.width>0 && (e.innerText||'').trim() === '全深圳'; });
  if (!els.length) return 'no-btn';
  els[els.length-1].click();
  return 'clicked';
})()`);
console.log(r);
await sleep(1200);
const val = await c.evaluate(`(() => { const item = document.querySelector('.antd-lp-city .ant-c-select-selection-item-content'); return item ? item.innerText : 'no-item'; })()`);
console.log('city now:', val);
console.log('modal open:', await c.evaluate(`(() => { const m = [...document.querySelectorAll('div')].find(e => (e.innerText||'').includes('请选择城市') && e.getBoundingClientRect().width>0); return !!m; })()`));
c.close(); process.exit(0);

~~~~

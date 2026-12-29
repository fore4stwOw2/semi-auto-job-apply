# liepin_city_pick.mjs（已停用）

~~~~javascript
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
const pages = await listPages();
const t = pages.find(p => p.url.includes('c.liepin.com/resume/create'));
const c = await connectPage(p => p.id === t.id);
const r = await c.evaluate(`(() => {
  const els = [...document.querySelectorAll('div,span,button,li,a')].filter(e => { const b = e.getBoundingClientRect(); return b.width > 0 && b.height > 0 && (e.innerText||'').trim() === '深圳'; });
  if (!els.length) return 'not-found';
  const el = els[els.length - 1];
  el.click();
  return 'clicked ' + el.tagName + '.' + String(el.className).slice(0,40);
})()`);
console.log(r);
await sleep(1000);
const val = await c.evaluate(`(() => {
  const item = document.querySelector('.antd-lp-city .ant-c-select-selection-item-content');
  return item ? item.innerText : 'no-item';
})()`);
console.log('city now:', val);
// check modal gone
console.log('modal:', await c.evaluate(`(() => { const m = [...document.querySelectorAll('div')].find(e => (e.innerText||'').includes('请选择城市') && e.getBoundingClientRect().width>0); return m ? 'open' : 'closed'; })()`));
c.close(); process.exit(0);

~~~~

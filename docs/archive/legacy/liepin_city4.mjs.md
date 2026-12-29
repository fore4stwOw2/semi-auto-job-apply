# liepin_city4.mjs（已停用）

~~~~javascript
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
const pages = await listPages();
const t = pages.find(p => p.url.includes('c.liepin.com/resume/create'));
const c = await connectPage(p => p.id === t.id);
const rm = await c.evaluate(`(() => {
  const rm = document.querySelector('.ant-c-select-selection-item-remove');
  if (!rm) return 'no-rm';
  rm.click(); return 'removed';
})()`);
console.log(rm);
await sleep(600);
const opened = await c.evaluate(`(() => {
  const sel = document.querySelector('.antd-lp-city .ant-c-select-selector');
  if (!sel) return 'no-sel';
  sel.click(); return 'clicked-sel';
})()`);
console.log(opened);
await sleep(1200);
const dd = await c.evaluate(`(() => {
  const dds = [...document.querySelectorAll('[class*=dropdown], [class*=option]')].filter(e => { const b = e.getBoundingClientRect(); return b.width>0 && b.height>0; });
  return JSON.stringify(dds.slice(-10).map(e => ({cls: String(e.className).slice(0,60), txt: (e.innerText||'').replace(/\\s+/g,' ').slice(0,300)})));
})()`);
console.log(dd.slice(0, 1500));
c.close(); process.exit(0);

~~~~

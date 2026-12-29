# liepin_worktime.mjs（已停用）

~~~~javascript
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
const pages = await listPages();
const t = pages.find(p => p.url.includes('c.liepin.com/resume/create'));
const c = await connectPage(p => p.id === t.id);
const r = await c.evaluate(`(() => {
  const inp = [...document.querySelectorAll('input')].filter(e => e.type==='text' && e.placeholder==='请选择').pop();
  if (!inp) return 'no-input';
  inp.focus(); inp.click();
  return 'clicked';
})()`);
console.log(r);
await sleep(1000);
const dd = await c.evaluate(`(() => {
  const dd = [...document.querySelectorAll('.ant-c-picker-dropdown')].filter(e => e.getBoundingClientRect().width>0 && (e.innerText||'').includes('年'));
  if (!dd.length) return 'no-dd';
  const d = dd[dd.length-1];
  return JSON.stringify({txt: (d.innerText||'').replace(/\\s+/g,' ').slice(0,300), html: d.outerHTML.slice(0,500)});
})()`);
console.log(dd.slice(0,1200));
c.close(); process.exit(0);

~~~~

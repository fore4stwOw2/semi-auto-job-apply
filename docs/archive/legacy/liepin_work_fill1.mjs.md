# liepin_work_fill1.mjs（已停用）

~~~~javascript
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
const pages = await listPages();
const t = pages.find(p => p.url.includes('c.liepin.com/resume/create'));
const c = await connectPage(p => p.id === t.id);

// 1) company name
let r = await c.evaluate(`(() => {
  const inp = [...document.querySelectorAll('input')].find(e => e.type === 'search' && e.getBoundingClientRect().width > 200 && e.getBoundingClientRect().y < 320);
  if (!inp) return 'no-company-input';
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  setter.call(inp, '<YOUR_COMPANY>');
  inp.dispatchEvent(new Event('input', { bubbles: true }));
  return 'typed-company';
})()`);
console.log(r);
await sleep(800);
// see if suggestion appears
r = await c.evaluate(`(() => {
  const dd = [...document.querySelectorAll('[class*=dropdown], [class*=listbox]')].filter(e => { const b=e.getBoundingClientRect(); return b.width>0 && b.height>0 && (e.innerText||'').includes('<YOUR_COMPANY>'); });
  return JSON.stringify(dd.slice(0,3).map(e => (e.innerText||'').replace(/\\s+/g,' ').slice(0,200)));
})()`);
console.log('suggest:', r);

// 2) open industry dropdown (top-right select)
r = await c.evaluate(`(() => {
  const inp = [...document.querySelectorAll('input[type=search]')].find(e => Math.round(e.getBoundingClientRect().x) === 672 && e.getBoundingClientRect().y < 320);
  if (!inp) return 'no-ind-input';
  const sel = inp.closest('.ant-c-select');
  const selector = sel ? sel.querySelector('.ant-c-select-selector') : inp;
  selector.click();
  return 'clicked-industry';
})()`);
console.log(r);
await sleep(1200);
const opts = await c.evaluate(`(() => {
  const dds = [...document.querySelectorAll('.ant-c-select-dropdown')].filter(e => { const b=e.getBoundingClientRect(); return b.width>0 && b.height>0; });
  const d = dds[dds.length-1];
  if (!d) return 'no-dd';
  const items = [...d.querySelectorAll('[class*=select-item], [role=option], li')].map(e => (e.innerText||'').trim()).filter(Boolean).slice(0,40);
  return JSON.stringify({txt:(d.innerText||'').replace(/\\s+/g,' ').slice(0,500), items});
})()`);
console.log(opts.slice(0,1500));
c.close(); process.exit(0);

~~~~

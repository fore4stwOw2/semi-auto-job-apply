# liepin_pick_company.mjs（已停用）

~~~~javascript
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
const pages = await listPages();
const t = pages.find(p => p.url.includes('c.liepin.com/resume/create'));
const c = await connectPage(p => p.id === t.id);
const r = await c.evaluate(`(() => {
  const els = [...document.querySelectorAll('*')].filter(e => { const b=e.getBoundingClientRect(); return b.width>0 && b.height>0 && (e.innerText||'').includes('<YOUR_COMPANY>') && e.children.length <= 2; });
  const el = els[els.length - 1];
  if (!el) return 'not-found';
  el.click();
  return 'clicked ' + el.tagName + '.' + String(el.className).slice(0,50);
})()`);
console.log(r);
await sleep(800);
const v = await c.evaluate(`(() => { const inp=[...document.querySelectorAll('input')].find(e=>e.type==='search' && e.getBoundingClientRect().width>200); return inp ? inp.value : 'no-input'; })()`);
console.log('company value:', v);
c.close(); process.exit(0);

~~~~

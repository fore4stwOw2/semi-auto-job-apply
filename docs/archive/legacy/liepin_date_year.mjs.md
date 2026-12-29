# liepin_date_year.mjs（已停用）

~~~~javascript
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
const pages = await listPages();
const t = pages.find(p => p.url.includes('c.liepin.com/resume/create'));
const c = await connectPage(p => p.id === t.id);
// find visible picker container
let r = await c.evaluate(`(() => {
  const cands = [...document.querySelectorAll('div')].filter(e => { const b=e.getBoundingClientRect(); return b.width>0 && b.height>0 && (e.innerText||'').includes('2023年') && (e.innerText||'').length < 200; });
  if (!cands.length) return 'no-picker';
  const p = cands[cands.length-1];
  const html = p.outerHTML.slice(0, 1000);
  return JSON.stringify({cls: String(p.className).slice(0,80), html});
})()`);
console.log(r.slice(0,1200));
// look for next-year arrow: elements with class including 'next' or aria label
r = await c.evaluate(`(() => {
  const els = [...document.querySelectorAll('*')].filter(e => { const b=e.getBoundingClientRect(); return b.width>0 && b.height>0 && (/next|next-year|nextyear/i.test(String(e.className)) || /下一|next/i.test(e.getAttribute('aria-label')||'')); });
  return JSON.stringify(els.slice(0,10).map(e => ({tag:e.tagName, cls:String(e.className).slice(0,60), aria:e.getAttribute('aria-label')||'', txt:(e.innerText||'').trim().slice(0,10)})));
})()`);
console.log(r.slice(0,1000));
c.close(); process.exit(0);

~~~~

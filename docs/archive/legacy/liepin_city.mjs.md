# liepin_city.mjs（已停用）

~~~~javascript
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
const pages = await listPages();
const t = pages.find(p => p.url.includes('c.liepin.com/resume/create'));
const c = await connectPage(p => p.id === t.id);
// inspect city select area
const info = await c.evaluate(`(() => {
  const s = [...document.querySelectorAll('input')].find(e => e.type === 'search' && e.getBoundingClientRect().width > 100);
  if (!s) return 'no-search-input';
  s.focus(); s.click();
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  setter.call(s, '深圳'); s.dispatchEvent(new Event('input', { bubbles: true }));
  return 'typed';
})()`);
console.log(info);
await sleep(1500);
const dd = await c.evaluate(`(() => {
  const els = [...document.querySelectorAll('[class*=select-item], [class*=option], li, div')].filter(e => { const b = e.getBoundingClientRect(); return b.width>0 && b.height>0 && (e.innerText||'').trim().includes('深圳') && (e.innerText||'').trim().length < 100; });
  return JSON.stringify(els.slice(0, 15).map(e => ({tag: e.tagName, cls: String(e.className).slice(0,50), t: (e.innerText||'').trim().slice(0,40)})));
})()`);
console.log(dd.slice(0, 1800));
c.close(); process.exit(0);

~~~~

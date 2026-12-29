# liepin_pos_pick.mjs（已停用）

~~~~javascript
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
const pages = await listPages();
const t = pages.find(p => p.url.includes('c.liepin.com/resume/create'));
const c = await connectPage(p => p.id === t.id);
const r = await c.evaluate(`(() => {
  const els = [...document.querySelectorAll('*')].filter(e => { const b=e.getBoundingClientRect(); return b.width>0 && b.height>0 && (e.innerText||'').includes('IT互联网产品 > 产品 > 产品专员/助理') && e.children.length < 3; });
  const el = els[els.length - 1];
  if (!el) return 'not-found';
  el.click();
  return 'clicked ' + el.tagName + '.' + String(el.className).slice(0,40);
})()`);
console.log(r);
await sleep(800);
const txt = await c.evaluate(`document.body.innerText.replace(/\\s+/g,' ').slice(0,500)`);
console.log(txt);
c.close(); process.exit(0);

~~~~

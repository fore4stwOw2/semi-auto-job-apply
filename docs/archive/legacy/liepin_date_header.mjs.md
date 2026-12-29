# liepin_date_header.mjs（已停用）

~~~~javascript
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
const pages = await listPages();
const t = pages.find(p => p.url.includes('c.liepin.com/resume/create'));
const c = await connectPage(p => p.id === t.id);
let r = await c.evaluate(`(() => {
  const view = document.querySelector('.ant-c-picker-header-view');
  if (!view) return 'no-view';
  let head = view.parentElement;
  const btns = [...head.querySelectorAll('button')].map(e => ({cls:String(e.className).slice(0,50), txt:(e.innerText||'').trim(), aria:e.getAttribute('aria-label')||''}));
  return JSON.stringify({headCls: String(head.className).slice(0,60), btns});
})()`);
console.log(r.slice(0,1200));
c.close(); process.exit(0);

~~~~

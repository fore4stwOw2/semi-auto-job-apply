# liepin_salary_find20.mjs（已停用）

~~~~javascript
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
const pages = await listPages();
const t = pages.find(p => p.url.includes('c.liepin.com/resume/create'));
const c = await connectPage(p => p.id === t.id);
// check total scroll height and find via step
for (const st of [0, 400, 800, 1200, 1600, 2000]) {
  const r = await c.evaluate(`(() => { const h=[...document.querySelectorAll('.rc-virtual-list-holder')].find(e=>e.getBoundingClientRect().width>0); if(!h) return 'no'; h.scrollTop=${st}; h.dispatchEvent(new Event('scroll',{bubbles:true})); return h.scrollHeight; })()`);
  await sleep(250);
  const opts = await c.evaluate(`JSON.stringify([...new Set([...document.querySelectorAll('.ant-c-select-item-option')].filter(e=>e.getBoundingClientRect().width>0).map(e=>(e.innerText||'').trim()))])`);
  console.log(st, '→', opts.slice(0,200));
}
c.close(); process.exit(0);

~~~~

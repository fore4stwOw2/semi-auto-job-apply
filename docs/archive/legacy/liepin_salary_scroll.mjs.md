# liepin_salary_scroll.mjs（已停用）

~~~~javascript
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
const pages = await listPages();
const t = pages.find(p => p.url.includes('c.liepin.com/resume/create'));
const c = await connectPage(p => p.id === t.id);
for (let i = 0; i < 4; i++) {
  const r = await c.evaluate(`(() => {
    const holder = [...document.querySelectorAll('.rc-virtual-list-holder')].find(e => e.getBoundingClientRect().width>0 && (e.innerText||'').includes('k'));
    if (!holder) return 'no-holder';
    holder.scrollTop = holder.scrollHeight;
    holder.dispatchEvent(new Event('scroll', {bubbles:true}));
    return 'scrolled ' + holder.scrollTop + '/' + holder.scrollHeight;
  })()`);
  console.log(r);
  await sleep(400);
  const opts = await c.evaluate(`JSON.stringify([...new Set([...document.querySelectorAll('.ant-c-select-item-option')].filter(e=>e.getBoundingClientRect().width>0).map(e=>(e.innerText||'').trim()))])`);
  console.log('options now:', opts.slice(0,600));
  if (opts.includes('"20k"')) break;
}
c.close(); process.exit(0);

~~~~

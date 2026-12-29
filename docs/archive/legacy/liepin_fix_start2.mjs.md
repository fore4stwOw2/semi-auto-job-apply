# liepin_fix_start2.mjs（已停用）

~~~~javascript
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
const pages = await listPages();
const t = pages.find(p => p.url.includes('c.liepin.com/resume/create'));
const c = await connectPage(p => p.id === t.id);
const r = await c.evaluate(`(() => {
  const dds=[...document.querySelectorAll('.ant-c-picker-dropdown')].filter(e=>e.getBoundingClientRect().width>0);
  const d = dds.find(x => !(x.innerText||'').includes('至今'));
  if (!d) return 'no-start-picker';
  const cell=[...d.querySelectorAll('.ant-c-picker-cell-inner')].find(e=>(e.innerText||'').trim()==='6月');
  if(!cell) return 'no-6月';
  cell.click(); return 'clicked-6月';
})()`);
console.log(r);
await sleep(600);
console.log('after:', await c.evaluate(`JSON.stringify([...document.querySelectorAll('input')].filter(e=>e.type==='text').map(e=>({ph:e.placeholder,val:e.value})))`));
c.close(); process.exit(0);

~~~~

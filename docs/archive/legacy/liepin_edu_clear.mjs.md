# liepin_edu_clear.mjs（已停用）

~~~~javascript
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
const pages = await listPages();
const t = pages.find(p => p.url.includes('c.liepin.com/resume/create'));
const c = await connectPage(p => p.id === t.id);
const r = await c.evaluate(`(() => {
  const clears=[...document.querySelectorAll('.ant-c-picker-clear')].filter(e=>e.getBoundingClientRect().width>0);
  if(!clears.length) return 'no-clear';
  clears[clears.length-1].click();
  return 'clicked clear x'+clears.length;
})()`);
console.log(r);
await sleep(600);
console.log('values:', await c.evaluate(`JSON.stringify([...document.querySelectorAll('input')].filter(e=>e.type==='text').map(e=>({ph:e.placeholder,val:e.value})))`));
console.log('panels:', await c.evaluate(`JSON.stringify([...document.querySelectorAll('.ant-c-picker-panel')].filter(e=>e.getBoundingClientRect().width>0).map(e=>(e.innerText||'').replace(/\\s+/g,' ').slice(0,80)))`));
c.close(); process.exit(0);

~~~~

# liepin_edu_click7b.mjs（已停用）

~~~~javascript
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
const pages = await listPages();
const t = pages.find(p => p.url.includes('c.liepin.com/resume/create'));
const c = await connectPage(p => p.id === t.id);
const r = await c.evaluate(`(() => {
  const p=[...document.querySelectorAll('.ant-c-picker-panel')].filter(e=>e.getBoundingClientRect().width>0)[0];
  if(!p) return 'no-panel';
  const el=[...p.querySelectorAll('*')].filter(e=>{const b=e.getBoundingClientRect(); return b.width>0&&b.height>0&&(e.innerText||'').trim()==='7月'&&e.children.length===0;})[0];
  if(!el) return 'no-7月';
  el.click(); return 'clicked-7月';
})()`);
console.log(r);
await sleep(500);
console.log('values:', await c.evaluate(`JSON.stringify([...document.querySelectorAll('input')].filter(e=>e.type==='text').map(e=>({ph:e.placeholder,val:e.value})))`));
console.log('panels:', await c.evaluate(`JSON.stringify([...document.querySelectorAll('.ant-c-picker-panel')].filter(e=>e.getBoundingClientRect().width>0).map(e=>(e.innerText||'').replace(/\\s+/g,' ').slice(0,60)))`));
c.close(); process.exit(0);

~~~~

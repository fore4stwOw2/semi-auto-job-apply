# liepin_edu_panels.mjs（已停用）

~~~~javascript
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
const pages = await listPages();
const t = pages.find(p => p.url.includes('c.liepin.com/resume/create'));
const c = await connectPage(p => p.id === t.id);
const r = await c.evaluate(`(() => {
  const ps = [...document.querySelectorAll('.ant-c-picker-panel')].filter(e=>e.getBoundingClientRect().width>0);
  return JSON.stringify(ps.map((p,i)=>({i, txt:(p.innerText||'').replace(/\\s+/g,' ').slice(0,120), btns:[...p.querySelectorAll('button')].map(b=>({cls:String(b.className).slice(0,50), t:(b.innerText||'').trim().slice(0,12)}))})));
})()`);
console.log(r.slice(0,2500));
c.close(); process.exit(0);

~~~~

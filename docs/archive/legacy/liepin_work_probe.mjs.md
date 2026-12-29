# liepin_work_probe.mjs（已停用）

~~~~javascript
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
const pages = await listPages();
const t = pages.find(p => p.url.includes('c.liepin.com/resume/create'));
const c = await connectPage(p => p.id === t.id);
const r = await c.evaluate(`(() => {
  const ins = [...document.querySelectorAll('input')].map((e,i) => { const b=e.getBoundingClientRect(); return {i, type:e.type, ph:e.placeholder||'', val:e.value||'', w:Math.round(b.width), x:Math.round(b.x), y:Math.round(b.y)}; }).filter(x=>x.w>0);
  return JSON.stringify({inputs: ins, text: document.body.innerText.replace(/\\s+/g,' ').slice(0,800)});
})()`);
console.log(r.slice(0,2200));
c.close(); process.exit(0);

~~~~

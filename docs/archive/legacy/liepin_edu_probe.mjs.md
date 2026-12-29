# liepin_edu_probe.mjs（已停用）

~~~~javascript
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
const pages = await listPages();
const t = pages.find(p => p.url.includes('c.liepin.com/resume/create'));
const c = await connectPage(p => p.id === t.id);
const r = await c.evaluate(`(() => {
  const ins=[...document.querySelectorAll('input')].map((e,i)=>({i,type:e.type,ph:e.placeholder||'',val:e.value||'',checked:e.checked,x:Math.round(e.getBoundingClientRect().x),y:Math.round(e.getBoundingClientRect().y),w:Math.round(e.getBoundingClientRect().width)})).filter(x=>x.w>0||x.type==='radio');
  const labels=[...document.querySelectorAll('label,div,span')].filter(e=>{const b=e.getBoundingClientRect(); return b.width>0 && (e.innerText||'').trim().length<10 && /统招|本科/.test(e.innerText||'');}).map(e=>({t:(e.innerText||'').trim(), cls:String(e.className).slice(0,40)}));
  return JSON.stringify({ins, labels: labels.slice(0,10)});
})()`);
console.log(r.slice(0,2500));
c.close(); process.exit(0);

~~~~

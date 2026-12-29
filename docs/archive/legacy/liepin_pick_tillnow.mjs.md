# liepin_pick_tillnow.mjs（已停用）

~~~~javascript
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
const pages = await listPages();
const t = pages.find(p => p.url.includes('c.liepin.com/resume/create'));
const c = await connectPage(p => p.id === t.id);
let r = await c.evaluate(`(() => {
  const dds=[...document.querySelectorAll('.ant-c-picker-dropdown')].filter(e=>e.getBoundingClientRect().width>0);
  const d = dds[dds.length-1]; if(!d) return 'no-picker';
  const els=[...d.querySelectorAll('*')].filter(e=>{const b=e.getBoundingClientRect(); return b.width>0 && b.height>0 && (e.innerText||'').trim()==='至今' && e.children.length===0;});
  if(!els.length) return 'no-至今';
  els[0].click(); return 'clicked 至今 '+els[0].tagName+'.'+String(els[0].className).slice(0,30);
})()`);
console.log(r);
await sleep(800);
console.log('after:', await c.evaluate(`JSON.stringify([...document.querySelectorAll('input')].filter(e=>e.type==='text').map(e=>({ph:e.placeholder,val:e.value})))`));
c.close(); process.exit(0);

~~~~

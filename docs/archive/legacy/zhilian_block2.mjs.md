# zhilian_block2.mjs（已停用）

~~~~javascript
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
const pages = await listPages();
const t = pages.find(p => p.url.includes('zhaopin.com'));
const c = await connectPage(p => p.id === t.id);
let r = await c.evaluate(`(() => { const el=document.querySelector('.add-shielding-dialog-index__keyword-item'); if(!el) return 'no-item'; el.click(); return 'clicked item'; })()`);
console.log(r);
await sleep(1200);
let d = await c.evaluate(`(() => { const m=[...document.querySelectorAll('.a-modal')].filter(e=>e.getBoundingClientRect().width>0)[0]; return JSON.stringify({txt:(m.innerText||'').replace(/\\s+/g,' ').slice(0,300), inputs:[...m.querySelectorAll('input')].map(e=>({type:e.type,checked:e.checked,cls:String(e.className).slice(0,40)})), html:m.outerHTML.slice(0,1200)}); })()`);
console.log(d.slice(0,1600));
c.close(); process.exit(0);

~~~~

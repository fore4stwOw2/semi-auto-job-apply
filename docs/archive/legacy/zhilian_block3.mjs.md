# zhilian_block3.mjs（已停用）

~~~~javascript
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
const pages = await listPages();
const t = pages.find(p => p.url.includes('zhaopin.com'));
const c = await connectPage(p => p.id === t.id);
let r = await c.evaluate(`(() => { const it=document.querySelector('.add-shielding-dialog-index__company-item'); if(!it) return 'no-item'; it.click(); return 'clicked company'; })()`);
console.log(r);
await sleep(600);
let d = await c.evaluate(`(() => { const m=[...document.querySelectorAll('.a-modal')].filter(e=>e.getBoundingClientRect().width>0)[0]; if(!m) return 'no-modal'; const footer=m.querySelector('.add-shielding-dialog-index__footer'); return JSON.stringify({footer: footer ? footer.outerHTML.slice(0,800) : null, txt:(m.innerText||'').replace(/\\s+/g,' ').slice(0,200)}); })()`);
console.log(d.slice(0,1100));
// click the 屏蔽 submit
r = await c.evaluate(`(() => { const m=[...document.querySelectorAll('.a-modal')].filter(e=>e.getBoundingClientRect().width>0)[0]; if(!m) return 'no-modal'; const btn=[...m.querySelectorAll('span,button,a,div')].filter(e=>{const b=e.getBoundingClientRect(); return b.width>0&&(e.innerText||'').trim()==='屏蔽'&&e.children.length===0;})[0]; if(!btn) return 'no-btn'; btn.click(); return 'clicked 屏蔽'; })()`);
console.log(r);
await sleep(1500);
console.log('after:', (await c.evaluate(`document.body.innerText.replace(/\\s+/g,' ')`)).slice(250, 450));
c.close(); process.exit(0);

~~~~

# liepin_next3.mjs（已停用）

~~~~javascript
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
const pages = await listPages();
const t = pages.find(p => p.url.includes('c.liepin.com/resume/create'));
const c = await connectPage(p => p.id === t.id);
const r = await c.evaluate(`(() => { const b=[...document.querySelectorAll('button')].find(e=>(e.innerText||'').trim()==='下一步' && e.getBoundingClientRect().width>0); if(!b) return 'no-btn'; b.click(); return 'clicked'; })()`);
console.log(r);
await sleep(2000);
console.log(await c.evaluate(`JSON.stringify({body:document.body.innerText.replace(/\\s+/g,' ').slice(0,600), url:location.href})`));
c.close(); process.exit(0);

~~~~

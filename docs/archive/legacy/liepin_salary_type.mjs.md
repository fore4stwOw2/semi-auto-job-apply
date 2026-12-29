# liepin_salary_type.mjs（已停用）

~~~~javascript
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
const pages = await listPages();
const t = pages.find(p => p.url.includes('c.liepin.com/resume/create'));
const c = await connectPage(p => p.id === t.id);
await c.send('Input.insertText', { text: '20k' });
await sleep(700);
const r = await c.evaluate(`JSON.stringify({opts:[...new Set([...document.querySelectorAll('.ant-c-select-item-option')].filter(e=>e.getBoundingClientRect().width>0).map(e=>(e.innerText||'').trim()))], body:document.body.innerText.replace(/\\s+/g,' ').slice(200,330)})`);
console.log(r.slice(0,800));
c.close(); process.exit(0);

~~~~

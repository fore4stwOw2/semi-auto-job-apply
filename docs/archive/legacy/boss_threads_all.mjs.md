# boss_threads_all.mjs（已停用）

~~~~javascript
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
const t = (await listPages()).find(p => p.url.includes('/web/geek/chat'));
const c = await connectPage(p => p.id === t.id);
const names = ['<COMPANY_A>', '<COMPANY_B>', '<COMPANY_C>', '<COMPANY_D>', '<COMPANY_E>', '<HR_NAME>'];
const out = [];
for (const n of names) {
  await c.evaluate(`(() => { const el = [...document.querySelectorAll('.friend-content')].find(e => (e.innerText||'').includes(${JSON.stringify(n)})); if (el) el.click(); return !!el; })()`);
  await sleep(1500);
  const raw = await c.evaluate(`(() => {
    const top = document.querySelector('.top-info-content');
    const rec = document.querySelector('.chat-record');
    return JSON.stringify({top: top ? (top.innerText||'').replace(/\\s+/g,' ').slice(0,160) : null, rec: rec ? (rec.innerText||'').replace(/\\n{2,}/g,'\\n').slice(0,900) : null});
  })()`);
  out.push({ n, ...JSON.parse(raw) });
}
console.log(JSON.stringify(out, null, 1));
c.close(); process.exit(0);

~~~~

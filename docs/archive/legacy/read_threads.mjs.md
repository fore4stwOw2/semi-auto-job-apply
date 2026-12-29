# read_threads.mjs（已停用）

~~~~javascript
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
const names = process.argv.slice(2);
const t = (await listPages()).find(p => p.url.includes('/web/geek/chat'));
const c = await connectPage(p => p.id === t.id);
for (const n of names) {
  const ok = await c.evaluate(`(() => { const el = [...document.querySelectorAll('.friend-content')].find(e => (e.innerText||'').includes(${JSON.stringify(n)})); if (el) el.click(); return !!el; })()`);
  await sleep(1300);
  const raw = await c.evaluate(`(() => {
    const top = document.querySelector('.top-info-content');
    const rec = document.querySelector('.chat-record');
    return JSON.stringify({top: top ? (top.innerText||'').replace(/\\s+/g,' ').trim().slice(0,180) : null, rec: rec ? (rec.innerText||'').replace(/\\n{2,}/g,'\\n').trim().slice(0,1200) : null});
  })()`);
  console.log('\n===== ' + n + ' =====');
  console.log(raw);
  await sleep(300);
}
c.close(); process.exit(0);

~~~~

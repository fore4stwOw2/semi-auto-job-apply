# boss_thread_read.mjs（已停用）

~~~~javascript
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
const name = process.argv[2];
const t = (await listPages()).find(p => p.url.includes('/web/geek/chat'));
const c = await connectPage(p => p.id === t.id);
if (name) {
  await c.evaluate(`(() => { const el = [...document.querySelectorAll('.friend-content')].find(e => (e.innerText||'').includes(${JSON.stringify(name)})); if (el) el.click(); return !!el; })()`);
  await sleep(2000);
}
const raw = await c.evaluate(`(() => {
  const rec = document.querySelector('.chat-record');
  const pos = document.querySelector('.chat-position-content') || document.querySelector('.chat-position-content, [class*=position-content]');
  const top = document.querySelector('.top-info-content');
  return JSON.stringify({
    pos: pos ? (pos.innerText||'').replace(/\\s+/g,' ').slice(0,300) : null,
    top: top ? (top.innerText||'').replace(/\\s+/g,' ').slice(0,200) : null,
    record: rec ? (rec.innerText||'').replace(/\\n{2,}/g,'\\n').slice(0,1500) : null
  });
})()`);
console.log(raw);
c.close(); process.exit(0);

~~~~

# boss_chat_read.mjs（已停用）

~~~~javascript
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
const t = (await listPages()).find(p => p.url.includes('/web/geek/chat'));
const c = await connectPage(p => p.id === t.id);
const raw = await c.evaluate(`(() => {
  const items = [...document.querySelectorAll('.friend-content')];
  return JSON.stringify(items.map(el => ({
    text: (el.innerText||'').replace(/\\s+/g,' ').trim().slice(0,260),
    cls: el.className
  })));
})()`);
console.log(raw);
c.close(); process.exit(0);

~~~~

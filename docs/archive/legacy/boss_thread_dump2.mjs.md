# boss_thread_dump2.mjs（已停用）

~~~~javascript
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
const t = (await listPages()).find(p => p.url.includes('/web/geek/chat'));
const c = await connectPage(p => p.id === t.id);
const raw = await c.evaluate(`(() => {
  const all = [...document.querySelectorAll('div,li,section')].filter(e => (e.innerText||'').includes('利益') || (e.innerText||'').trim() === '更多' );
  // just collect class names of candidate containers
  const cls = new Set();
  document.querySelectorAll('*').forEach(e => { const s = String(e.className||''); if (/dialog|msg|message|chat|item|content/i.test(s)) cls.add(s); });
  const main = document.querySelector('.chat-dialog, .chat-item, #chat-dialog, [class*=dialog]');
  const bodyAfter = (document.body.innerText||'').replace(/\\n{2,}/g,'\\n');
  return JSON.stringify({classes:[...cls].slice(0,60), mainExists: !!main, bodyLen: bodyAfter.length, tail2: bodyAfter.slice(-1200)});
})()`);
console.log(raw);
c.close(); process.exit(0);

~~~~

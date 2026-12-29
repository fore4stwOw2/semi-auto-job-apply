# boss_thread_dump.mjs（已停用）

~~~~javascript
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
const name = process.argv[2];
const t = (await listPages()).find(p => p.url.includes('/web/geek/chat'));
const c = await connectPage(p => p.id === t.id);
await c.evaluate(`(() => { const el = [...document.querySelectorAll('.friend-content')].find(e => (e.innerText||'').includes(${JSON.stringify(name)})); if (el) el.click(); return !!el; })()`);
await sleep(2000);
const raw = await c.evaluate(`(() => {
  const body = document.body.innerText.replace(/\\n{2,}/g,'\\n').replace(/[ \\t]+/g,' ');
  const idx = body.indexOf('消息');
  // find elements whose class hints at message list
  const els = [...document.querySelectorAll('[class*=message], [class*=chat]')].filter(e=>e.children.length<30).map(e=>({c:String(e.className).slice(0,70), l:(e.innerText||'').length})).slice(0,40);
  return JSON.stringify({tail: body.slice(-1800), els});
})()`);
const d = JSON.parse(raw);
console.log(d.tail);
console.log('---ELS---');
console.log(JSON.stringify(d.els).slice(0,1500));
c.close(); process.exit(0);

~~~~

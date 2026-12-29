# boss_state.mjs（已停用）

~~~~javascript
import { listPages, connectPage, newTab, sleep, closeTarget } from './cdp_helpers.mjs';
let t = (await listPages()).find(p => p.url.includes('/web/geek/chat'));
if (!t) { t = await newTab('https://www.zhipin.com/web/geek/chat'); await sleep(4000); }
const c = await connectPage(p => p.url.includes('/web/geek/chat'));
await sleep(2500);
const raw = await c.evaluate(`(() => {
  const items = [...document.querySelectorAll('.friend-content, .friend-list li, [class*=friend-content]')].slice(0,40).map(e => (e.innerText||'').replace(/\\s+/g,' ').trim().slice(0,160));
  const body = (document.body.innerText||'').replace(/\\s+/g,' ');
  const logged = !body.includes('登录/注册');
  return JSON.stringify({logged, title: document.title, url: location.href, count: items.length, items: items.slice(0,30), tail: body.slice(-500)});
})()`);
console.log(raw);
c.close();
process.exit(0);

~~~~

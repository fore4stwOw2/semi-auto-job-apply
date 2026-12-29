# boss_chat_probe.mjs（已停用）

~~~~javascript
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
const t = (await listPages()).find(p => p.url.includes('/web/geek/chat'));
const c = await connectPage(p => p.id === t.id);
// click first of the 5 threads (<COMPANY_A>)
const clicked = await c.evaluate(`(() => {
  const el = [...document.querySelectorAll('.friend-content')].find(e => (e.innerText||'').includes('<COMPANY_A>'));
  if (el) el.click();
  return !!el;
})()`);
await sleep(1800);
const raw = await c.evaluate(`(() => {
  const ta = [...document.querySelectorAll('textarea, [contenteditable="true"]')].map(e => ({tag:e.tagName, cls:String(e.className).slice(0,60), ph:e.getAttribute('placeholder')||e.getAttribute('data-placeholder')||''}));
  const btns = [...document.querySelectorAll('button, [class*=send], [class*=Send]')].map(e => ({txt:(e.innerText||'').trim().slice(0,20), cls:String(e.className).slice(0,60)})).filter(x=>x.txt);
  const main = [...document.querySelectorAll('[class*=chat-content], [class*=chat-record], [class*=message], [class*=conversation]')].map(e => ({cls:String(e.className).slice(0,60), len:(e.innerText||'').length})).slice(0,8);
  const paneText = (document.querySelector('.chat-content, .chat-record, [class*=chat-content]')?.innerText || document.body.innerText).replace(/\\s+/g,' ');
  return JSON.stringify({clicked: ${clicked}, ta, btns: btns.slice(0,15), main, paneText: paneText.slice(0, 1500)});
})()`);
console.log(raw);
c.close(); process.exit(0);

~~~~

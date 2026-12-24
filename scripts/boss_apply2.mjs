import fs from 'node:fs';
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';

const href = process.argv[2];
const keyword = process.argv[3];
const msg = fs.readFileSync(process.argv[4], 'utf8').trim();

const pages = await listPages();
const t = pages.find(p => p.url.includes('/job_detail/')) || pages.find(p => p.url.includes('/web/geek/job')) || pages[0];
const c = await connectPage(p => p.id === t.id);

await c.send('Page.navigate', { url: 'https://www.zhipin.com' + href });
// wait until job page & button ready
let hasBtn = false;
for (let i = 0; i < 12; i++) {
  await sleep(1000);
  hasBtn = await c.evaluate(`!!([...document.querySelectorAll('div,a,button,span')].find(e => (e.innerText||'').trim()==='立即沟通' && e.getBoundingClientRect().width>0))`);
  if (hasBtn) break;
}
console.log('READY', hasBtn);
if (!hasBtn) { console.log('NO_BTN'); c.close(); process.exit(1); }
await sleep(10000);

async function clickGreet() {
  const r = JSON.parse(await c.evaluate(`(() => { const el = [...document.querySelectorAll('div,a,button,span')].find(e => (e.innerText||'').trim()==='立即沟通' && e.getBoundingClientRect().width>0); const b = el.getBoundingClientRect(); return JSON.stringify({x: b.x+b.width/2, y: b.y+b.height/2}); })()`));
  await c.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: r.x, y: r.y });
  await sleep(180);
  await c.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: r.x, y: r.y, button: 'left', clickCount: 1 });
  await sleep(90);
  await c.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: r.x, y: r.y, button: 'left', clickCount: 1 });
}

let sent = false;
for (let i = 0; i < 3 && !sent; i++) {
  await clickGreet();
  await sleep(3000);
  sent = await c.evaluate(`document.body.innerText.includes('已发送')`);
  if (!sent) await sleep(5000);
}
console.log('GREETED', sent);
if (!sent) { c.close(); process.exit(2); }

// go to chat, send tailored message
await c.send('Page.navigate', { url: 'https://www.zhipin.com/web/geek/chat' });
await sleep(4000);
const found = await c.evaluate(`(() => { const el = [...document.querySelectorAll('.friend-content')].find(e => (e.innerText||'').includes(${JSON.stringify(keyword)})); if (el) el.click(); return !!el; })()`);
console.log('THREAD_FOUND', found);
if (!found) { c.close(); process.exit(3); }
await sleep(1600);
await c.evaluate(`(() => { const el = document.querySelector('.chat-input'); if (el) el.focus(); return !!el; })()`);
await c.send('Input.insertText', { text: msg });
await sleep(500);
const btn = await c.evaluate(`(() => { const b = document.querySelector('.btn-send'); return b ? b.className : 'no-btn'; })()`);
if (/disabled/.test(btn)) { console.log('SEND_DISABLED', btn); c.close(); process.exit(4); }
await c.evaluate(`(() => { const b = document.querySelector('.btn-send'); if (b) b.click(); return !!b; })()`);
await sleep(1500);
const ok = await c.evaluate(`(() => { const rec = document.querySelector('.chat-record'); return rec ? rec.innerText.includes(${JSON.stringify(msg.slice(0, 24))}) : false; })()`);
console.log('MSG_SENT', ok);
c.close(); process.exit(0);

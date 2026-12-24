import fs from 'node:fs';
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';

const href = process.argv[2];          // /job_detail/xxx.html
const keyword = process.argv[3];      // company keyword in chat list
const msgFile = process.argv[4];
const msg = fs.readFileSync(msgFile, 'utf8').trim();

async function getWorkTab() {
  const pages = await listPages();
  return pages.find(p => p.url.includes('/job_detail/')) || pages.find(p => p.url.includes('/web/geek/job')) || pages.find(p => !p.url.includes('/web/geek/chat')) || pages[0];
}

const t = await getWorkTab();
let c = await connectPage(p => p.id === t.id);

// 1) open job page
await c.send('Page.navigate', { url: 'https://www.zhipin.com' + href });
await sleep(4500);
const st = await c.evaluate(`JSON.stringify({title: document.title.slice(0,70), hasBtn: !!([...document.querySelectorAll('div,a,button,span')].find(e => (e.innerText||'').trim()==='立即沟通' && e.getBoundingClientRect().width>0)), body: document.body.innerText.replace(/\\s+/g,' ').slice(0,160)})`);
console.log('PAGE', st);
const stj = JSON.parse(st);
if (!stj.hasBtn) { console.log('NO_GREET_BTN (maybe already chatted)'); c.close(); process.exit(1); }

// 2) real click on 立即沟通
const r = JSON.parse(await c.evaluate(`(() => {
  const el = [...document.querySelectorAll('div,a,button,span')].find(e => (e.innerText||'').trim()==='立即沟通' && e.getBoundingClientRect().width>0);
  const b = el.getBoundingClientRect();
  return JSON.stringify({x: b.x + b.width/2, y: b.y + b.height/2});
})()`));
await c.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: r.x, y: r.y });
await sleep(150);
await c.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: r.x, y: r.y, button: 'left', clickCount: 1 });
await sleep(80);
await c.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: r.x, y: r.y, button: 'left', clickCount: 1 });
await sleep(3000);
const sent = await c.evaluate(`document.body.innerText.includes('已发送') || document.body.innerText.includes('Boss好')`);
console.log('GREETED', sent);

// 3) go to chat page, find the thread, send tailored message
await c.send('Page.navigate', { url: 'https://www.zhipin.com/web/geek/chat' });
await sleep(4000);
const found = await c.evaluate(`(() => {
  const el = [...document.querySelectorAll('.friend-content')].find(e => (e.innerText||'').includes(${JSON.stringify(keyword)}));
  if (el) el.click();
  return !!el;
})()`);
console.log('THREAD', keyword, found);
if (!found) { c.close(); process.exit(2); }
await sleep(1500);
await c.evaluate(`(() => { const el = document.querySelector('.chat-input'); if (el) el.focus(); return !!el; })()`);
await c.send('Input.insertText', { text: msg });
await sleep(500);
const btn = await c.evaluate(`(() => { const b = document.querySelector('.btn-send'); return b ? b.className : 'no-btn'; })()`);
if (/disabled/.test(btn)) { console.log('SEND_DISABLED', btn); c.close(); process.exit(3); }
await c.evaluate(`(() => { const b = document.querySelector('.btn-send'); if (b) b.click(); return !!b; })()`);
await sleep(1300);
const ok = await c.evaluate(`(() => { const rec = document.querySelector('.chat-record'); return rec ? rec.innerText.includes(${JSON.stringify(msg.slice(0, 24))}) : false; })()`);
console.log('MSG_SENT', ok);
c.close(); process.exit(0);

import fs from 'node:fs';
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
const keyword = process.argv[2];
const msg = fs.readFileSync(process.argv[3], 'utf8').trim();
const t = (await listPages()).find(p => p.url.includes('/web/geek/chat')) || (await listPages()).find(p => p.url.includes('/job_detail/'));
const c = await connectPage(p => p.id === t.id);
if (!t.url.includes('/web/geek/chat')) {
  await c.send('Page.navigate', { url: 'https://www.zhipin.com/web/geek/chat' });
  await sleep(4000);
}
const found = await c.evaluate(`(() => { const el = [...document.querySelectorAll('.friend-content')].find(e => (e.innerText||'').includes(${JSON.stringify(keyword)})); if (el) el.click(); return !!el; })()`);
console.log('THREAD_FOUND', found);
if (!found) { c.close(); process.exit(2); }
await sleep(1600);
await c.evaluate(`(() => { const el = document.querySelector('.chat-input'); if (el) el.focus(); return !!el; })()`);
await c.send('Input.insertText', { text: msg });
await sleep(500);
const btn = await c.evaluate(`(() => { const b = document.querySelector('.btn-send'); return b ? b.className : 'no-btn'; })()`);
if (/disabled/.test(btn)) { console.log('SEND_DISABLED', btn); c.close(); process.exit(3); }
await c.evaluate(`(() => { const b = document.querySelector('.btn-send'); if (b) b.click(); return !!b; })()`);
await sleep(1500);
const ok = await c.evaluate(`(() => { const rec = document.querySelector('.chat-record'); return rec ? rec.innerText.includes(${JSON.stringify(msg.slice(0, 24))}) : false; })()`);
console.log('MSG_SENT', ok);
c.close(); process.exit(0);

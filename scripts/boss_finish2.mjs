import fs from 'node:fs';
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
const keyword = process.argv[2];
const msg = fs.readFileSync(process.argv[3], 'utf8').trim();
const expect = process.argv[4] || '';
let t = (await listPages()).find(p => p.url.includes('/web/geek/chat'));
if (!t) t = (await listPages()).find(p => p.url.includes('/job_detail/')) || (await listPages())[0];
const c = await connectPage(p => p.id === t.id);
if (!t.url.includes('/web/geek/chat')) {
  await c.send('Page.navigate', { url: 'https://www.zhipin.com/web/geek/chat' });
  await sleep(4000);
}
const cands = JSON.parse(await c.evaluate(`JSON.stringify([...document.querySelectorAll('.friend-content')].map((e,i)=>((e.innerText||'').includes(${JSON.stringify(keyword)}) ? i : -1)).filter(i=>i>=0))`));
console.log('CANDIDATES', JSON.stringify(cands));
let picked = -1;
for (const idx of cands) {
  await c.evaluate(`document.querySelectorAll('.friend-content')[${idx}].click()`);
  await sleep(900);
  const top = await c.evaluate(`(document.querySelector('.top-info-content')?.innerText||'').replace(/\\s+/g,' ')`);
  console.log('TRY', idx, top.slice(0,90));
  if (!expect || top.includes(expect)) { picked = idx; break; }
}
if (picked < 0) { console.log('THREAD_NOT_FOUND'); c.close(); process.exit(2); }
await sleep(1200);
await c.evaluate(`(() => { const el = document.querySelector('.chat-input'); if (el) el.focus(); return !!el; })()`);
await c.send('Input.insertText', { text: msg });
await sleep(500);
let btn = '';
for (let i = 0; i < 12; i++) {
  btn = await c.evaluate(`(() => { const b = document.querySelector('.btn-send'); return b ? b.className : 'no-btn'; })()`);
  if (!/disabled/.test(btn)) break;
  await sleep(400);
}
if (/disabled/.test(btn)) { console.log('SEND_DISABLED', btn); c.close(); process.exit(3); }
await c.evaluate(`(() => { const b = document.querySelector('.btn-send'); if (b) b.click(); return !!b; })()`);
await sleep(1500);
const ok = await c.evaluate(`(() => { const rec = document.querySelector('.chat-record'); return rec ? rec.innerText.includes(${JSON.stringify(msg.slice(0, 24))}) : false; })()`);
console.log('MSG_SENT', ok);
c.close(); process.exit(0);

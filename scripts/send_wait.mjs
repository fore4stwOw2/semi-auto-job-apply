import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
const t = (await listPages()).find(p => p.url.includes('/web/geek/chat'));
const c = await connectPage(p => p.id === t.id);
const len = await c.evaluate(`(document.querySelector('.chat-input')?.innerText||'').length`);
console.log('INPUT_LEN', len);
let cls = '';
for (let i = 0; i < 10; i++) {
  await sleep(500);
  cls = await c.evaluate(`(document.querySelector('.btn-send')||{}).className||''`);
  if (!/disabled/.test(cls)) break;
}
console.log('BTN', cls);
if (/disabled/.test(cls)) { console.log('STILL_DISABLED'); c.close(); process.exit(1); }
await c.evaluate(`document.querySelector('.btn-send').click()`);
await sleep(1600);
const tail = await c.evaluate(`(document.querySelector('.chat-record')?.innerText||'').replace(/\\s+/g,' ').slice(-200)`);
console.log('TAIL', tail);
c.close(); process.exit(0);

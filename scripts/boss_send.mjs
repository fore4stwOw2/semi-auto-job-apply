import fs from 'node:fs';
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';

const name = process.argv[2];
const msgFile = process.argv[3];
const msg = fs.readFileSync(msgFile, 'utf8').trim();

const t = (await listPages()).find(p => p.url.includes('/web/geek/chat'));
const c = await connectPage(p => p.id === t.id);

const clicked = await c.evaluate(`(() => { const el = [...document.querySelectorAll('.friend-content')].find(e => (e.innerText||'').includes(${JSON.stringify(name)})); if (el) el.click(); return !!el; })()`);
if (!clicked) { console.log('NO_THREAD', name); process.exit(1); }
await sleep(1500);

// focus the contenteditable input
const focus = await c.evaluate(`(() => { const el = document.querySelector('.chat-input'); if (!el) return 'no-input'; el.focus(); return el.getAttribute('contenteditable'); })()`);
if (focus === 'no-input') { console.log('NO_INPUT'); process.exit(1); }

// type text via CDP so the editor's state updates
await c.send('Input.insertText', { text: msg });
await sleep(600);

const btnState = await c.evaluate(`(() => { const b = document.querySelector('.btn-send'); return b ? b.className : 'no-btn'; })()`);
if (/disabled/.test(btnState)) { console.log('SEND_DISABLED', btnState); process.exit(2); }

await c.evaluate(`(() => { document.querySelector('.btn-send').click(); return true; })()`);
await sleep(1500);

const after = await c.evaluate(`(() => {
  const rec = document.querySelector('.chat-record');
  const txt = rec ? (rec.innerText||'') : '';
  const last = txt.slice(-400).replace(/\\s+/g,' ');
  const has = txt.includes(${JSON.stringify(msg.slice(0, 30))});
  return JSON.stringify({has, last});
})()`);
console.log('SENT', name, after);
c.close(); process.exit(0);

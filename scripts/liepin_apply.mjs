import fs from 'node:fs';
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';

const kw = process.argv[2];
const titleSub = process.argv[3];
const companySub = process.argv[4] || '';
const extraSub = process.argv[5] || '';
const msg = fs.readFileSync(process.argv[6], 'utf8').trim();

const pages = await listPages();
const t = pages.find(p => p.url.includes('liepin.com'));
const c = await connectPage(p => p.id === t.id);

await c.send('Page.navigate', { url: 'https://www.liepin.com/zhaopin/?key=' + encodeURIComponent(kw) });
await sleep(5000);

const picked = await c.evaluate(`(() => {
  const cards = [...document.querySelectorAll('.job-list-item')];
  const card = cards.find(el => {
    const txt = el.innerText || '';
    return txt.includes(${JSON.stringify(titleSub)}) && txt.includes(${JSON.stringify(companySub)}) && txt.includes(${JSON.stringify(extraSub)});
  });
  if (!card) return 'not-found';
  const span = card.querySelector('span[title]') || card;
  span.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }));
  return 'clicked: ' + (span.getAttribute ? (span.getAttribute('title')||'') : '');
})()`);
console.log('PICK', picked);
if (picked === 'not-found') { c.close(); process.exit(2); }
await sleep(1500);
const detail = await c.evaluate(`(document.querySelector('.search-job-detail-card')?.innerText || '').replace(/\\s+/g,' ').slice(0,200)`);
console.log('DETAIL', detail);
if (!detail.includes(titleSub.slice(0,4))) { console.log('DETAIL_MISMATCH'); }

// open chat
let opened = await c.evaluate(`(() => {
  const btn = [...document.querySelectorAll('.search-job-detail-card button')].find(e => {
    const t = (e.innerText || '').trim();
    return (t === '聊一聊' || t === '继续聊') && e.getBoundingClientRect().width > 0;
  });
  if (!btn) return 'no-chat-btn';
  btn.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }));
  return 'chat-clicked: ' + btn.innerText.trim();
})()`);
console.log('CHAT', opened);
await sleep(2800);

const typed = await c.evaluate(`(() => {
  const ta = document.querySelector('.ant-im-modal textarea.ant-im-input');
  if (!ta) return 'no-textarea';
  const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set;
  setter.call(ta, ${JSON.stringify(msg)});
  ta.dispatchEvent(new Event('input', { bubbles: true }));
  return 'typed';
})()`);
console.log('TYPE', typed);
if (typed === 'no-textarea') { c.close(); process.exit(3); }
await sleep(600);
const sent = await c.evaluate(`(() => {
  const modal = document.querySelector('.ant-im-modal');
  if (!modal) return 'no-modal';
  const btn = [...modal.querySelectorAll('button')].find(e => (e.innerText || '').trim() === '发送');
  if (!btn) return 'no-btn';
  btn.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }));
  return 'sent';
})()`);
console.log('SEND', sent);
await sleep(1500);
const tail = await c.evaluate(`(document.querySelector('.ant-im-modal')?.innerText || '').replace(/\\s+/g,' ').slice(-300)`);
console.log('TAIL', tail);
c.close(); process.exit(0);

import fs from 'node:fs';
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
const msg = fs.readFileSync(process.argv[2], 'utf8').trim();
const pages = await listPages();
const c = await connectPage(p => p.id === pages.find(x=>x.url.includes('liepin.com')).id);
let r = await c.evaluate(`(() => {
  const ta = [...document.querySelectorAll('textarea')].find(e => e.getBoundingClientRect().width > 0 && (e.placeholder||'').includes('请输入文字'));
  if (!ta) return 'no-ta';
  const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set;
  setter.call(ta, ${JSON.stringify(msg)});
  ta.dispatchEvent(new Event('input', { bubbles: true }));
  return 'typed ' + ta.value.length;
})()`);
console.log(r);
await sleep(600);
r = await c.evaluate(`(() => {
  const btns = [...document.querySelectorAll('button')].filter(e => e.getBoundingClientRect().width > 0 && (e.innerText||'').trim() === '发送');
  if (!btns.length) return 'no-btn';
  const b = btns[btns.length - 1];
  b.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }));
  return 'clicked';
})()`);
console.log(r);
await sleep(1800);
const tail = await c.evaluate(`document.body.innerText.replace(/\\s+/g,' ').slice(-350)`);
console.log('TAIL', tail);
c.close(); process.exit(0);

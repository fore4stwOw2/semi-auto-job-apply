import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
const pages = await listPages();
const t = pages.find(p => p.url.includes('liepin.com'));
const c = await connectPage(p => p.id === t.id);
const msg = process.argv[2];
const r0 = await c.evaluate(`(() => {
  const ta = document.querySelector('.ant-im-modal textarea.ant-im-input');
  if (!ta) return 'no-ta';
  const setter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set;
  setter.call(ta, ${JSON.stringify(msg)});
  ta.dispatchEvent(new Event('input', { bubbles: true }));
  return 'typed';
})()`);
console.log(r0);
await sleep(600);
const r = await c.evaluate(`(() => {
  const modal = document.querySelector('.ant-im-modal');
  const btn = [...modal.querySelectorAll('button')].find(e => (e.innerText || '').trim() === '发送');
  if (!btn) return 'no-btn';
  btn.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }));
  return 'clicked-send';
})()`);
console.log(r);
await sleep(1500);
const tail = await c.evaluate(`(document.querySelector('.ant-im-modal')?.innerText || '').replace(/\\s+/g, ' ').slice(-300)`);
console.log('TAIL:', tail);
c.close(); process.exit(0);

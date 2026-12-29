# liepin_fill1.mjs（已停用）

~~~~javascript
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
const pages = await listPages();
const t = pages.find(p => p.url.includes('c.liepin.com/resume/create'));
const c = await connectPage(p => p.id === t.id);
const r = await c.evaluate(`(() => {
  const inp = [...document.querySelectorAll('input')].find(e => e.type === 'text' && e.placeholder === '请填写');
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  setter.call(inp, '<YOUR_NAME>');
  inp.dispatchEvent(new Event('input', { bubbles: true }));
  const male = [...document.querySelectorAll('label')].find(e => (e.innerText||'').trim() === '男');
  if (male) male.click();
  return JSON.stringify({
    nameVal: [...document.querySelectorAll('input')].find(e => e.placeholder === '请填写').value,
    checked: [...document.querySelectorAll('input[type=radio]')].filter(e => e.checked).map(e => e.value)
  });
})()`);
console.log(r);
await sleep(500);
c.close(); process.exit(0);

~~~~

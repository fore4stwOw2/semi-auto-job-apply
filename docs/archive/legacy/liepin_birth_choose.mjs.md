# liepin_birth_choose.mjs（已停用）

~~~~javascript
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
const pages = await listPages();
const t = pages.find(p => p.url.includes('c.liepin.com/resume/create'));
const c = await connectPage(p => p.id === t.id);
const info = await c.evaluate(`(() => {
  const dd = document.querySelector('.ant-c-picker-dropdown');
  const btns = [...dd.querySelectorAll('button,.ant-c-picker-footer *')].map(e=>(e.innerText||'').trim()).filter(Boolean).slice(0,10);
  return JSON.stringify({txt: dd ? (dd.innerText||'').replace(/\\s+/g,' ').slice(0,200) : null, btns});
})()`);
console.log('DD', info);
// click the 1月 cell
const clickRes = await c.evaluate(`(() => {
  const cells = [...document.querySelectorAll('.ant-c-picker-dropdown *')].filter(e => (e.innerText||'').trim() === '1月' && e.children.length === 0 && e.getBoundingClientRect().width > 0);
  if (!cells.length) return 'no-cell';
  cells[0].click();
  return 'clicked-' + cells.length;
})()`);
console.log(clickRes);
await sleep(500);
// if footer confirm button present, click it
const conf = await c.evaluate(`(() => {
  const dd = document.querySelector('.ant-c-picker-dropdown');
  if (!dd) return 'dd-gone';
  const ok = [...dd.querySelectorAll('button, .ant-c-picker-ok button, a, span')].find(e => /确 定|确定|ok/i.test((e.innerText||'').trim()));
  if (ok) { ok.click(); return 'clicked-ok'; }
  return 'no-ok';
})()`);
console.log('conf:', conf);
await sleep(500);
const vals = await c.evaluate(`JSON.stringify([...document.querySelectorAll('input')].filter(e=>e.placeholder==='请选择'||e.type==='text').map(e=>e.value))`);
console.log('inputs now:', vals);
c.close(); process.exit(0);

~~~~

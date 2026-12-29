# liepin_enddate_pick.mjs（已停用）

~~~~javascript
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
const pages = await listPages();
const t = pages.find(p => p.url.includes('c.liepin.com/resume/create'));
const c = await connectPage(p => p.id === t.id);
let r = await c.evaluate(`(() => {
  const dd = [...document.querySelectorAll('.ant-c-picker-dropdown')].filter(e => e.getBoundingClientRect().width > 0).pop();
  if (!dd) return 'no-dd';
  const cell = [...dd.querySelectorAll('.ant-c-picker-cell-inner')].find(e => (e.innerText||'').trim() === '12月');
  if (!cell) return 'no-12月';
  cell.click(); return 'clicked-12月';
})()`);
console.log(r);
await sleep(700);
console.log('text inputs:', await c.evaluate(`JSON.stringify([...document.querySelectorAll('input')].filter(e=>e.type==='text').map(e=>e.value))`));
r = await c.evaluate(`(() => { const b=[...document.querySelectorAll('button')].find(e=>(e.innerText||'').trim()==='下一步' && e.getBoundingClientRect().width>0); if(!b) return 'no-btn'; b.click(); return 'clicked-next'; })()`);
console.log(r);
await sleep(2500);
console.log(await c.evaluate(`JSON.stringify({url:location.href, title:document.title.slice(0,40), body:document.body.innerText.replace(/\\s+/g,' ').slice(0,900)})`));
c.close(); process.exit(0);

~~~~

# liepin_salary_pick.mjs（已停用）

~~~~javascript
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
const pages = await listPages();
const t = pages.find(p => p.url.includes('c.liepin.com/resume/create'));
const c = await connectPage(p => p.id === t.id);
let r = await c.evaluate(`(() => {
  const dd = [...document.querySelectorAll('.ant-c-select-dropdown')].filter(e => { const b=e.getBoundingClientRect(); return b.width>0 && b.height>0; }).pop();
  if (!dd) return 'no-dd';
  const opt = [...dd.querySelectorAll('[class*=select-item], [role=option], li, div')].find(e => (e.innerText||'').trim() === '7k' && e.getBoundingClientRect().width>0);
  if (!opt) return 'no-opt';
  opt.click(); return 'clicked 7k ' + opt.tagName + '.' + String(opt.className).slice(0,40);
})()`);
console.log(r);
await sleep(700);
console.log('after:', await c.evaluate(`document.body.innerText.replace(/\\s+/g,' ').slice(0,250)`));
// click next
r = await c.evaluate(`(() => { const b=[...document.querySelectorAll('button')].find(e=>(e.innerText||'').trim()==='下一步' && e.getBoundingClientRect().width>0); if(!b) return 'no-btn'; b.click(); return 'clicked-next'; })()`);
console.log(r);
await sleep(2500);
console.log(await c.evaluate(`JSON.stringify({url:location.href, title:document.title.slice(0,40), body:document.body.innerText.replace(/\\s+/g,' ').slice(0,900)})`));
c.close(); process.exit(0);

~~~~

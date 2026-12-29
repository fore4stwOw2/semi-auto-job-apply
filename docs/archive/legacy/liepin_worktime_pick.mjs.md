# liepin_worktime_pick.mjs（已停用）

~~~~javascript
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
const pages = await listPages();
const t = pages.find(p => p.url.includes('c.liepin.com/resume/create'));
const c = await connectPage(p => p.id === t.id);
const info = await c.evaluate(`(() => {
  const els = [...document.querySelectorAll('*')].filter(e => { const b=e.getBoundingClientRect(); return b.width>0 && b.height>0 && (e.innerText||'').trim() === '6月' && e.children.length===0; });
  return JSON.stringify(els.slice(0,5).map(e => ({tag:e.tagName, cls:String(e.className).slice(0,50)})));
})()`);
console.log('6月 els:', info);
const r = await c.evaluate(`(() => {
  const els = [...document.querySelectorAll('*')].filter(e => { const b=e.getBoundingClientRect(); return b.width>0 && b.height>0 && (e.innerText||'').trim() === '6月' && e.children.length===0; });
  if (!els.length) return 'none';
  els[0].click(); return 'clicked '+els[0].tagName+'.'+String(els[0].className).slice(0,30);
})()`);
console.log(r);
await sleep(800);
const v = await c.evaluate(`JSON.stringify([...document.querySelectorAll('input')].filter(e=>e.type==='text').map(e=>e.value))`);
console.log('text inputs:', v);
c.close(); process.exit(0);

~~~~

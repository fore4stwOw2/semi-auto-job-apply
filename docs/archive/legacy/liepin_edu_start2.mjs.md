# liepin_edu_start2.mjs（已停用）

~~~~javascript
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
const pages = await listPages();
const t = pages.find(p => p.url.includes('c.liepin.com/resume/create'));
const c = await connectPage(p => p.id === t.id);
let r = await c.evaluate(`(() => {
  const ps=[...document.querySelectorAll('.ant-c-picker-panel')].filter(e=>e.getBoundingClientRect().width>0).sort((a,b)=>a.getBoundingClientRect().x-b.getBoundingClientRect().x);
  const out = ps.map(p=>({x:Math.round(p.getBoundingClientRect().x), txt:(p.innerText||'').replace(/\\s+/g,' ').slice(0,100)}));
  const left = ps[0];
  if (!left) return JSON.stringify({out, action:'no-panel'});
  const cell=[...left.querySelectorAll('*')].filter(e=>{const b=e.getBoundingClientRect(); return b.width>0&&b.height>0&&(e.innerText||'').trim()==='2020'&&e.children.length===0;});
  if (cell.length) { cell[0].click(); return JSON.stringify({out, action:'clicked-2020'}); }
  return JSON.stringify({out, action:'no-2020-cell'});
})()`);
console.log(r.slice(0,1000));
await sleep(600);
r = await c.evaluate(`(() => {
  const ps=[...document.querySelectorAll('.ant-c-picker-panel')].filter(e=>e.getBoundingClientRect().width>0).sort((a,b)=>a.getBoundingClientRect().x-b.getBoundingClientRect().x);
  const out=ps.map(p=>(p.innerText||'').replace(/\\s+/g,' ').slice(0,100));
  const left=ps[0]; if(!left) return JSON.stringify({out, action:'no-panel'});
  const cell=[...left.querySelectorAll('*')].filter(e=>{const b=e.getBoundingClientRect(); return b.width>0&&b.height>0&&(e.innerText||'').trim()==='7月'&&e.children.length===0;});
  if(cell.length){cell[0].click(); return JSON.stringify({out, action:'clicked-7月'});}
  return JSON.stringify({out, action:'no-7月-cell'});
})()`);
console.log(r.slice(0,800));
await sleep(600);
console.log('values:', await c.evaluate(`JSON.stringify([...document.querySelectorAll('input')].filter(e=>e.type==='text').map(e=>({ph:e.placeholder,val:e.value})))`));
console.log('panels after:', await c.evaluate(`JSON.stringify([...document.querySelectorAll('.ant-c-picker-panel')].filter(e=>e.getBoundingClientRect().width>0).map(e=>(e.innerText||'').replace(/\\s+/g,' ').slice(0,100)))`));
c.close(); process.exit(0);

~~~~

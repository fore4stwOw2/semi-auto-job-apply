# liepin_salary_expect_probe.mjs（已停用）

~~~~javascript
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
const pages = await listPages();
const t = pages.find(p => p.url.includes('c.liepin.com/resume/create'));
const c = await connectPage(p => p.id === t.id);
// click first salary select via mouse at approx center of its input
const rect = JSON.parse(await c.evaluate(`(() => { const inp=[...document.querySelectorAll('input[type=search]')].find(e=>Math.round(e.getBoundingClientRect().y)===465 && Math.round(e.getBoundingClientRect().x)===309); const b=inp.getBoundingClientRect(); return JSON.stringify({x:b.x+b.width/2,y:b.y+b.height/2,w:b.width,h:b.height}); })()`));
console.log('rect', rect);
await c.send('Input.dispatchMouseEvent',{type:'mouseMoved',x:rect.x,y:rect.y});
await sleep(120);
await c.send('Input.dispatchMouseEvent',{type:'mousePressed',x:rect.x,y:rect.y,button:'left',clickCount:1});
await sleep(70);
await c.send('Input.dispatchMouseEvent',{type:'mouseReleased',x:rect.x,y:rect.y,button:'left',clickCount:1});
await sleep(900);
const r = await c.evaluate(`(() => {
  const dds=[...document.querySelectorAll('.ant-c-select-dropdown')].filter(e=>e.getBoundingClientRect().width>0);
  return JSON.stringify(dds.map(e=>({txt:(e.innerText||'').replace(/\\s+/g,' ').slice(0,400), items:[...e.querySelectorAll('[class*=select-item], [role=option]')].map(x=>(x.innerText||'').trim()).filter(Boolean).slice(0,30)})));
})()`);
console.log(r.slice(0,1500));
console.log('body tail:', await c.evaluate(`document.body.innerText.replace(/\\s+/g,' ').slice(0,400)`));
c.close(); process.exit(0);

~~~~

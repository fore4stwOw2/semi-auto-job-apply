# liepin_edu_panels2.mjs（已停用）

~~~~javascript
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
const pages = await listPages();
const t = pages.find(p => p.url.includes('c.liepin.com/resume/create'));
const c = await connectPage(p => p.id === t.id);
// click 入学 input with mouse
const rect = await c.evaluate(`(() => { const inp=[...document.querySelectorAll('input')].find(e=>(e.placeholder||'')==='入学时间'); const b=inp.getBoundingClientRect(); return JSON.stringify({x:b.x+b.width/2,y:b.y+b.height/2}); })()`);
const p = JSON.parse(rect);
await c.send('Input.dispatchMouseEvent',{type:'mouseMoved',x:p.x,y:p.y});
await sleep(120);
await c.send('Input.dispatchMouseEvent',{type:'mousePressed',x:p.x,y:p.y,button:'left',clickCount:1});
await sleep(70);
await c.send('Input.dispatchMouseEvent',{type:'mouseReleased',x:p.x,y:p.y,button:'left',clickCount:1});
await sleep(800);
const r = await c.evaluate(`(() => {
  const ps=[...document.querySelectorAll('.ant-c-picker-panel')].filter(e=>e.getBoundingClientRect().width>0).map(e=>({x:Math.round(e.getBoundingClientRect().x), txt:(e.innerText||'').replace(/\\s+/g,' ').slice(0,180), btns:[...e.querySelectorAll('button')].map(b=>({cls:String(b.className).slice(0,50), t:(b.innerText||'').trim().slice(0,10)}))}));
  return JSON.stringify(ps);
})()`);
console.log(r.slice(0,1500));
console.log(await c.evaluate(`JSON.stringify([...document.querySelectorAll('input')].filter(e=>e.type==='text').map(e=>({ph:e.placeholder,val:e.value})))`));
c.close(); process.exit(0);

~~~~

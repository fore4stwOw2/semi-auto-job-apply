# liepin_edu_reset.mjs（已停用）

~~~~javascript
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
const pages = await listPages();
const t = pages.find(p => p.url.includes('c.liepin.com/resume/create'));
const c = await connectPage(p => p.id === t.id);
// click heading to close
await c.evaluate(`(() => { const h=[...document.querySelectorAll('div,span,h1,h2,h3')].find(e=>(e.innerText||'').trim()==='你毕业的学校'); if(h) h.click(); document.activeElement && document.activeElement.blur(); return true; })()`);
await sleep(500);
console.log('panels visible after close:', await c.evaluate(`document.querySelectorAll('.ant-c-picker-panel').length`));
// click 入学 input
const rect = await c.evaluate(`(() => { const inp=[...document.querySelectorAll('input')].find(e=>(e.placeholder||'')==='入学时间'); const b=inp.getBoundingClientRect(); inp.focus(); inp.click(); return JSON.stringify({x:b.x+b.width/2,y:b.y+b.height/2}); })()`);
const p = JSON.parse(rect);
await c.send('Input.dispatchMouseEvent',{type:'mouseMoved',x:p.x,y:p.y});
await sleep(120);
await c.send('Input.dispatchMouseEvent',{type:'mousePressed',x:p.x,y:p.y,button:'left',clickCount:1});
await sleep(70);
await c.send('Input.dispatchMouseEvent',{type:'mouseReleased',x:p.x,y:p.y,button:'left',clickCount:1});
await sleep(700);
const pv = await c.evaluate(`JSON.stringify([...document.querySelectorAll('.ant-c-picker-panel')].filter(e=>e.getBoundingClientRect().width>0).map(e=>(e.innerText||'').replace(/\\s+/g,' ').slice(0,150)))`);
console.log('panel after click 入学:', pv);
console.log('active:', await c.evaluate(`document.activeElement ? (document.activeElement.placeholder || document.activeElement.tagName) : null`));
c.close(); process.exit(0);

~~~~

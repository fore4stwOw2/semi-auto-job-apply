# liepin_edu_fresh.mjs（已停用）

~~~~javascript
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
import { required } from './lib/ledger.mjs';

const schoolName = required(process.env.JOB_SCHOOL, 'JOB_SCHOOL');
const majorName = required(process.env.JOB_MAJOR, 'JOB_MAJOR');
const pages = await listPages();
const t = pages.find(p => p.url.startsWith('https://c.liepin.com/resume/create'));
const c = await connectPage(p => p.id === t.id);
// refill school & major (cleared by reload)
const r0 = await c.evaluate(`(() => {
  const setter=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set;
  const ins=[...document.querySelectorAll('input[type=search]')].filter(e=>e.getBoundingClientRect().width>200);
  const school=ins.find(e=>Math.round(e.getBoundingClientRect().y)<320);
  const major=ins.find(e=>Math.round(e.getBoundingClientRect().y)>320 && Math.round(e.getBoundingClientRect().x)>600);
  if(school){setter.call(school,${JSON.stringify(schoolName)});school.dispatchEvent(new Event('input',{bubbles:true}));}
  if(major){setter.call(major,${JSON.stringify(majorName)});major.dispatchEvent(new Event('input',{bubbles:true}));}
  return JSON.stringify({school:school?school.value:null, major:major?major.value:null});
})()`);
console.log('refill:', r0);
await sleep(500);
// click 入学 input
const rect = await c.evaluate(`(() => { const inp=[...document.querySelectorAll('input')].find(e=>(e.placeholder||'')==='入学时间'); const b=inp.getBoundingClientRect(); return JSON.stringify({x:b.x+b.width/2,y:b.y+b.height/2}); })()`);
const p = JSON.parse(rect);
await c.send('Input.dispatchMouseEvent',{type:'mouseMoved',x:p.x,y:p.y});
await sleep(120);
await c.send('Input.dispatchMouseEvent',{type:'mousePressed',x:p.x,y:p.y,button:'left',clickCount:1});
await sleep(70);
await c.send('Input.dispatchMouseEvent',{type:'mouseReleased',x:p.x,y:p.y,button:'left',clickCount:1});
await sleep(800);
const r = await c.evaluate(`(() => {
  const ps=[...document.querySelectorAll('.ant-c-picker-panel')].filter(e=>e.getBoundingClientRect().width>0).sort((a,b)=>a.getBoundingClientRect().x-b.getBoundingClientRect().x).map(e=>({x:Math.round(e.getBoundingClientRect().x), w:Math.round(e.getBoundingClientRect().width), txt:(e.innerText||'').replace(/\\s+/g,' ').slice(0,140)}));
  return JSON.stringify(ps);
})()`);
console.log('panels:', r.slice(0,1200));
c.close(); process.exit(0);

~~~~

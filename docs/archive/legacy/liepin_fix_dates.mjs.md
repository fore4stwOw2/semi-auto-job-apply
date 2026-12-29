# liepin_fix_dates.mjs（已停用）

~~~~javascript
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
const pages = await listPages();
const t = pages.find(p => p.url.includes('c.liepin.com/resume/create'));
const c = await connectPage(p => p.id === t.id);

// 1) click 入职时间 field
async function clickInputByPlaceholder(ph) {
  const rect = await c.evaluate(`(() => {
    const inp = [...document.querySelectorAll('input')].find(e => (e.placeholder||'').includes(${JSON.stringify(ph)}));
    if (!inp) return 'no-input';
    const b = inp.getBoundingClientRect();
    return JSON.stringify({x: b.x + b.width/2, y: b.y + b.height/2});
  })()`);
  console.log('rect ' + ph + ':', rect);
  if (rect === 'no-input') return false;
  const p = JSON.parse(rect);
  await c.send('Input.dispatchMouseEvent',{type:'mouseMoved',x:p.x,y:p.y});
  await sleep(120);
  await c.send('Input.dispatchMouseEvent',{type:'mousePressed',x:p.x,y:p.y,button:'left',clickCount:1});
  await sleep(70);
  await c.send('Input.dispatchMouseEvent',{type:'mouseReleased',x:p.x,y:p.y,button:'left',clickCount:1});
  await sleep(800);
  return true;
}

await clickInputByPlaceholder('入职时间');
// dump pickers
let info = await c.evaluate(`(() => { const dds=[...document.querySelectorAll('.ant-c-picker-dropdown')].filter(e=>e.getBoundingClientRect().width>0); return JSON.stringify(dds.map(d=>({txt:(d.innerText||'').replace(/\\s+/g,' ').slice(0,200), hdr:(d.querySelector('.ant-c-picker-header-view')?.innerText||'').trim()}))); })()`);
console.log('picker:', info.slice(0,600));
// click 6月 in the visible picker
let r = await c.evaluate(`(() => {
  const dds=[...document.querySelectorAll('.ant-c-picker-dropdown')].filter(e=>e.getBoundingClientRect().width>0);
  const d = dds[dds.length-1]; if (!d) return 'no-picker';
  const cell=[...d.querySelectorAll('.ant-c-picker-cell-inner')].find(e=>(e.innerText||'').trim()==='6月');
  if (!cell) return 'no-6月';
  cell.click(); return 'clicked-6月';
})()`);
console.log(r);
await sleep(600);
console.log('after:', await c.evaluate(`JSON.stringify([...document.querySelectorAll('input')].filter(e=>e.type==='text').map(e=>({ph:e.placeholder,val:e.value})))`));
c.close(); process.exit(0);

~~~~

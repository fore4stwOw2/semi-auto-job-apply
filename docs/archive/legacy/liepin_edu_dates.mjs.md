# liepin_edu_dates.mjs（已停用）

~~~~javascript
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
const pages = await listPages();
const t = pages.find(p => p.url.includes('c.liepin.com/resume/create'));
const c = await connectPage(p => p.id === t.id);

async function clickField(ph) {
  const rect = await c.evaluate(`(() => { const inp=[...document.querySelectorAll('input')].find(e=>(e.placeholder||'').includes(${JSON.stringify(ph)})); if(!inp) return 'no'; const b=inp.getBoundingClientRect(); return JSON.stringify({x:b.x+b.width/2,y:b.y+b.height/2}); })()`);
  if (rect === 'no') { console.log('no field', ph); return false; }
  const p = JSON.parse(rect);
  await c.send('Input.dispatchMouseEvent',{type:'mouseMoved',x:p.x,y:p.y});
  await sleep(150);
  await c.send('Input.dispatchMouseEvent',{type:'mousePressed',x:p.x,y:p.y,button:'left',clickCount:1});
  await sleep(75);
  await c.send('Input.dispatchMouseEvent',{type:'mouseReleased',x:p.x,y:p.y,button:'left',clickCount:1});
  await sleep(700);
  return true;
}

async function pickYearMonth(year, monthLabel) {
  // click year button to open year view
  await c.evaluate(`(() => { const b=document.querySelector('.ant-c-picker-year-btn'); if(b) b.click(); return !!b; })()`);
  await sleep(500);
  let r = await c.evaluate(`(() => { const dd=[...document.querySelectorAll('.ant-c-picker-dropdown')].filter(e=>e.getBoundingClientRect().width>0).pop(); if(!dd) return 'no-dd'; const cell=[...dd.querySelectorAll('.ant-c-picker-cell-inner')].find(e=>(e.innerText||'').trim()===${JSON.stringify(String(year))}); if(!cell) return 'no-year'; cell.click(); return 'year-ok'; })()`);
  console.log('pick year', year, r);
  await sleep(500);
  r = await c.evaluate(`(() => { const dd=[...document.querySelectorAll('.ant-c-picker-dropdown')].filter(e=>e.getBoundingClientRect().width>0).pop(); if(!dd) return 'no-dd'; const cell=[...dd.querySelectorAll('.ant-c-picker-cell-inner')].find(e=>(e.innerText||'').trim()===${JSON.stringify(monthLabel)}); if(!cell) return 'no-month'; cell.click(); return 'month-ok'; })()`);
  console.log('pick month', monthLabel, r);
  await sleep(400);
}

await clickField('入学时间');
await pickYearMonth(2020, '7月');
await clickField('毕业时间');
await pickYearMonth(2024, '7月');
console.log('dates:', await c.evaluate(`JSON.stringify([...document.querySelectorAll('input')].filter(e=>e.type==='text').map(e=>({ph:e.placeholder,val:e.value})))`));
c.close(); process.exit(0);

~~~~

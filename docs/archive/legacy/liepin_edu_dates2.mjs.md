# liepin_edu_dates2.mjs（已停用）

~~~~javascript
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
const pages = await listPages();
const t = pages.find(p => p.url.includes('c.liepin.com/resume/create'));
const c = await connectPage(p => p.id === t.id);

async function pickYearMonth(year, monthLabel) {
  let r = await c.evaluate(`(() => {
    const panels=[...document.querySelectorAll('.ant-c-picker-panel')].filter(e=>e.getBoundingClientRect().width>0);
    const p = panels[panels.length-1]; if(!p) return 'no-panel';
    const t=(p.innerText||'').replace(/\\s+/g,' ').slice(0,200);
    // if year view: click year
    const yc=[...p.querySelectorAll('*')].filter(e=>{const b=e.getBoundingClientRect(); return b.width>0&&b.height>0&&(e.innerText||'').trim()===${JSON.stringify(String(year))}&&e.children.length===0;});
    if (yc.length) { yc[0].click(); return 'clicked-year '+t.slice(0,40); }
    const mc=[...p.querySelectorAll('*')].filter(e=>{const b=e.getBoundingClientRect(); return b.width>0&&b.height>0&&(e.innerText||'').trim()===${JSON.stringify(monthLabel)}&&e.children.length===0;});
    if (mc.length) { mc[0].click(); return 'clicked-month '+t.slice(0,40); }
    return 'no-cell | '+t;
  })()`);
  console.log('step:', r);
  await sleep(600);
  // after year click, do month click
  r = await c.evaluate(`(() => {
    const panels=[...document.querySelectorAll('.ant-c-picker-panel')].filter(e=>e.getBoundingClientRect().width>0);
    const p = panels[panels.length-1]; if(!p) return 'no-panel2';
    const mc=[...p.querySelectorAll('*')].filter(e=>{const b=e.getBoundingClientRect(); return b.width>0&&b.height>0&&(e.innerText||'').trim()===${JSON.stringify(monthLabel)}&&e.children.length===0;});
    if (mc.length) { mc[0].click(); return 'clicked-month ' + (p.innerText||'').replace(/\\s+/g,' ').slice(0,60); }
    return 'no-month | ' + (p.innerText||'').replace(/\\s+/g,' ').slice(0,80);
  })()`);
  console.log('step2:', r);
  await sleep(400);
}

async function clickField(ph) {
  const rect = await c.evaluate(`(() => { const inp=[...document.querySelectorAll('input')].find(e=>(e.placeholder||'').includes(${JSON.stringify(ph)})); if(!inp) return 'no'; inp.focus(); inp.click(); const b=inp.getBoundingClientRect(); return JSON.stringify({x:b.x+b.width/2,y:b.y+b.height/2}); })()`);
  if (rect === 'no') { console.log('no field', ph); return; }
  const p = JSON.parse(rect);
  await c.send('Input.dispatchMouseEvent',{type:'mouseMoved',x:p.x,y:p.y});
  await sleep(120);
  await c.send('Input.dispatchMouseEvent',{type:'mousePressed',x:p.x,y:p.y,button:'left',clickCount:1});
  await sleep(70);
  await c.send('Input.dispatchMouseEvent',{type:'mouseReleased',x:p.x,y:p.y,button:'left',clickCount:1});
  await sleep(700);
  console.log('active:', await c.evaluate(`(() => { const a=document.activeElement; return a && a.placeholder ? a.placeholder : a ? a.tagName : null; })()`));
}

// 1) 入学时间 -> 2020年07月
await clickField('入学时间');
await pickYearMonth(2020, '7月');
console.log('after start:', await c.evaluate(`JSON.stringify([...document.querySelectorAll('input')].filter(e=>e.type==='text').map(e=>({ph:e.placeholder,val:e.value})))`));

// 2) 毕业时间 -> 2024年07月
await clickField('毕业时间');
await pickYearMonth(2024, '7月');
console.log('after end:', await c.evaluate(`JSON.stringify([...document.querySelectorAll('input')].filter(e=>e.type==='text').map(e=>({ph:e.placeholder,val:e.value})))`));
c.close(); process.exit(0);

~~~~

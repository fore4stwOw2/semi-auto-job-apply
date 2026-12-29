# zhilian_block.mjs（已停用）

~~~~javascript
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
const pages = await listPages();
const t = pages.find(p => p.url.includes('zhaopin.com'));
const c = await connectPage(p => p.id === t.id);
let r = await c.evaluate(`(() => { const el=[...document.querySelectorAll('a,button,span,div')].filter(e=>{const b=e.getBoundingClientRect(); return b.width>0&&(e.innerText||'').trim()==='去添加';}); if(!el.length) return 'no-btn'; el[el.length-1].click(); return 'clicked 去添加'; })()`);
console.log(r);
await sleep(1000);
r = await c.evaluate(`(() => { const inp=[...document.querySelectorAll('input')].find(e=>(e.placeholder||'').includes('搜索你要屏蔽的企业')); if(!inp) return 'no-inp'; inp.focus(); const setter=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set; setter.call(inp,'<YOUR_COMPANY>'); inp.dispatchEvent(new Event('input',{bubbles:true})); return 'typed'; })()`);
console.log(r);
await sleep(1500);
// inspect dialog state
r = await c.evaluate(`(() => {
  const modal=[...document.querySelectorAll('.a-modal, .a-modal__content')].filter(e=>e.getBoundingClientRect().width>0 && (e.innerText||'').includes('添加屏蔽企业'))[0];
  if(!modal) return 'no-modal';
  const cbs=[...modal.querySelectorAll('input[type=checkbox]')].map(e=>({checked:e.checked, cls:String(e.className).slice(0,40)}));
  const html=modal.outerHTML.slice(0,900);
  return JSON.stringify({cbs, html});
})()`);
console.log('dialog:', r.slice(0,1200));
// click the 全选 checkbox via its label/text
r = await c.evaluate(`(() => { const modal=[...document.querySelectorAll('.a-modal, .a-modal__content')].filter(e=>e.getBoundingClientRect().width>0 && (e.innerText||'').includes('添加屏蔽企业'))[0]; if(!modal) return 'no-modal'; const all=[...modal.querySelectorAll('*')].find(e=>{const b=e.getBoundingClientRect(); return b.width>0 && (e.innerText||'').trim()==='全选' && e.children.length===0;}); if(all) all.click(); return all? 'clicked 全选' : 'no-quanxuan'; })()`);
console.log(r);
await sleep(500);
r = await c.evaluate(`(() => { const modal=[...document.querySelectorAll('.a-modal, .a-modal__content')].filter(e=>e.getBoundingClientRect().width>0 && (e.innerText||'').includes('添加屏蔽企业'))[0]; if(!modal) return 'no-modal'; return JSON.stringify({cbs:[...modal.querySelectorAll('input[type=checkbox]')].map(e=>e.checked), txt:(modal.innerText||'').replace(/\\s+/g,' ').slice(0,200)}); })()`);
console.log(r.slice(0,500));
// click 屏蔽
r = await c.evaluate(`(() => { const modal=[...document.querySelectorAll('.a-modal, .a-modal__content')].filter(e=>e.getBoundingClientRect().width>0 && (e.innerText||'').includes('添加屏蔽企业'))[0]; if(!modal) return 'no-modal'; const btn=[...modal.querySelectorAll('button,a,span')].find(e=>(e.innerText||'').trim()==='屏 蔽'||(e.innerText||'').trim()==='屏蔽'); if(!btn) return 'no-btn'; btn.click(); return 'clicked 屏蔽'; })()`);
console.log(r);
await sleep(2000);
console.log('body after:', (await c.evaluate(`document.body.innerText.replace(/\\s+/g,' ')`)).slice(250, 520));
c.close(); process.exit(0);

~~~~

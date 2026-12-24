import fs from 'node:fs';
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
const kw = process.argv[2];
const titleSub = process.argv[3];
const companySub = process.argv[4] || '';
const msg = fs.readFileSync(process.argv[5], 'utf8').trim();
const pages = await listPages();
const t = pages.find(p => p.id.startsWith('1845A212'));
const c = await connectPage(p => p.id === t.id);
// go to jobs page
await c.send('Page.navigate', { url: 'https://www.zhaopin.com/jobs/' });
await sleep(4000);
await c.evaluate(`(() => { const inp=document.querySelector('.query-sug__input'); if(!inp) return 'no'; inp.focus(); const setter=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set; setter.call(inp, ${JSON.stringify(kw)}); inp.dispatchEvent(new Event('input',{bubbles:true})); document.querySelector('.query-sug__button').click(); return 'go'; })()`);
await sleep(4500);
let shot = await c.send('Page.captureScreenshot', {format:'png'});
fs.writeFileSync('zhilian_tmp.png', Buffer.from(shot.data,'base64'));
await sleep(800);
let picked = await c.evaluate(`(() => {
  const cards = [...document.querySelectorAll('.job-card')];
  const card = cards.find(card => {
    const tn = card.querySelector('.vue-clamp__text');
    const title = tn ? (tn.getAttribute('aria-label') || tn.textContent || '') : '';
    const txt = card.innerText || '';
    return title.includes(${JSON.stringify(titleSub)}) && txt.includes(${JSON.stringify(companySub)});
  });
  if (!card) return 'not-found';
  card.click();
  return 'selected: ' + (card.querySelector('.vue-clamp__text')?.getAttribute('aria-label') || '');
})()`);
console.log('PICK', picked);
if (picked === 'not-found') { c.close(); process.exit(2); }
await sleep(1200);
const sum = await c.evaluate(`(() => { const s=document.querySelector('.job-detail-summary'); return s ? (s.innerText||'').replace(/\\s+/g,' ').slice(0,160) : 'no-summary'; })()`);
console.log('SELECTED', sum);
await c.evaluate(`(() => { const b=document.querySelector('.job-detail-summary__apply'); if(b) b.click(); return !!b; })()`);
await sleep(2000);
const cont = await c.evaluate(`(() => { const m=document.querySelector('.deliver-greeting-modal'); if(!m) return 'no-modal'; const btns=[...m.querySelectorAll('button')].filter(e=>(e.innerText||'').trim()==='继续沟通'); if(!btns.length) return 'no-cont'; btns[0].dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,view:window})); return 'clicked-cont'; })()`);
console.log('CONT', cont);
await sleep(2500);
const typed = await c.evaluate(`(() => { const ta=[...document.querySelectorAll('textarea')].find(e=>e.getBoundingClientRect().width>0); if(!ta) return 'no-ta'; const setter=Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype,'value').set; setter.call(ta, ${JSON.stringify(msg)}); ta.dispatchEvent(new Event('input',{bubbles:true})); return 'typed '+ta.value.length; })()`);
console.log('TYPE', typed);
await sleep(700);
const sent = await c.evaluate(`(() => { const btns=[...document.querySelectorAll('button')].filter(e=>e.getBoundingClientRect().width>0 && (e.innerText||'').trim()==='发送'); if(!btns.length) return 'no-btn'; btns[btns.length-1].dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,view:window})); return 'clicked-send'; })()`);
console.log('SEND', sent);
await sleep(1500);
console.log('TAIL', (await c.evaluate(`document.body.innerText.replace(/\\s+/g,' ')`)).slice(-260));
c.close(); process.exit(0);

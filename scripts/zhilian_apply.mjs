import fs from 'node:fs';
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
const kw = process.argv[2];
const titleSub = process.argv[3];
const companySub = process.argv[4] || '';
const pages = await listPages();
const t = pages.find(p => p.id.startsWith('1845A212'));
const c = await connectPage(p => p.id === t.id);
await c.evaluate(`(() => { const inp=document.querySelector('.query-sug__input'); if(!inp) return 'no'; inp.focus(); const setter=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set; setter.call(inp, ${JSON.stringify(kw)}); inp.dispatchEvent(new Event('input',{bubbles:true})); document.querySelector('.query-sug__button').click(); return 'go'; })()`);
await sleep(4500);
// force render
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
const sum = await c.evaluate(`(() => { const s=document.querySelector('.job-detail-summary'); return s ? (s.innerText||'').replace(/\\s+/g,' ').slice(0,200) : 'no-summary'; })()`);
console.log('SELECTED', sum);
const app = await c.evaluate(`(() => {
  const btn = document.querySelector('.job-detail-summary__apply');
  if (!btn) return 'no-apply';
  btn.click();
  return 'clicked-apply';
})()`);
console.log('APPLY', app);
await sleep(2500);
console.log('AFTER:', await c.evaluate(`document.body.innerText.replace(/\\s+/g,' ').slice(-400)`));
const modal = await c.evaluate(`JSON.stringify([...document.querySelectorAll('[class*=dialog], [class*=modal], [class*=popup]')].filter(e=>{const b=e.getBoundingClientRect(); return b.width>0&&b.height>0&&(e.innerText||'').length<500;}).map(e=>({cls:String(e.className).slice(0,50), txt:(e.innerText||'').replace(/\\s+/g,' ').slice(0,180)})))`);
console.log('MODAL', modal.slice(0,800));
shot = await c.send('Page.captureScreenshot', {format:'png'});
fs.writeFileSync('zhilian_after_apply.png', Buffer.from(shot.data,'base64'));
c.close(); process.exit(0);

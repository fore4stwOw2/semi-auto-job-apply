import fs from 'node:fs';
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
const kw = process.argv[2];
const pages = await listPages();
const t = pages.find(p => p.id.startsWith('1845A212'));
const c = await connectPage(p => p.id === t.id);
await c.evaluate(`(() => { const inp=document.querySelector('.query-sug__input'); if(!inp) return 'no'; inp.focus(); const setter=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set; setter.call(inp, ${JSON.stringify(kw)}); inp.dispatchEvent(new Event('input',{bubbles:true})); document.querySelector('.query-sug__button').click(); return 'go'; })()`);
await sleep(4500);
// force paint so vue-clamp titles render
const shot = await c.send('Page.captureScreenshot', {format:'png'});
fs.writeFileSync('zhilian_tmp.png', Buffer.from(shot.data, 'base64'));
await sleep(800);
const raw = await c.evaluate(`(() => {
  const cards = [...document.querySelectorAll('.job-card')];
  const out = cards.slice(0, 40).map(card => {
    const tn = card.querySelector('.vue-clamp__text');
    const title = tn ? (tn.getAttribute('aria-label') || tn.textContent || '').trim() : '';
    const sal = (card.querySelector('.job-card__salary')?.innerText || '').trim();
    const txt = (card.innerText || '').replace(/\\s+/g, ' ').trim();
    return { title, sal, txt: txt.slice(0, 200) };
  });
  return JSON.stringify({ n: cards.length, out });
})()`);
console.log('QQQ ' + kw);
console.log(raw);
c.close(); process.exit(0);

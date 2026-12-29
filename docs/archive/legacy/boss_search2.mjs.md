# boss_search2.mjs（已停用）

~~~~javascript
import { listPages, connectPage, sleep, closeTarget } from './cdp_helpers.mjs';

const q = process.argv[2] || '';
const city = process.argv[3] || '101280600';
const mode = process.argv[4] || 'search';

const t = (await listPages()).find(p => p.url.includes('privacy-set')) || (await listPages()).find(p => p.url.includes('/web/geek/job'));
if (!t) { console.log('NO_WORK_TAB'); process.exit(1); }
const c = await connectPage(p => p.id === t.id);

const url = q ? ('https://www.zhipin.com/web/geek/job?query=' + encodeURIComponent(q) + '&city=' + city) : (process.argv[2] || '');
await c.send('Page.navigate', { url });
await sleep(6500);

if (mode === 'dump') {
  const raw = await c.evaluate(`(() => {
    const card = document.querySelector('li.job-card-wrapper, .job-card-box, li[class*=job-card]');
    return JSON.stringify({title: document.title.slice(0,60), len: document.body.innerText.length, cls: card ? card.className : null, txt: card ? card.innerText : null, html: card ? card.outerHTML.slice(0, 1500) : null});
  })()`);
  console.log(raw); c.close(); process.exit(0);
}

const raw = await c.evaluate(`(() => {
  const cards = [...document.querySelectorAll('li.job-card-wrapper, .job-card-box')];
  const out = cards.slice(0, 15).map(el => {
    const a = el.querySelector('a[href*="/job_detail/"]');
    const txt = (el.innerText || '').replace(/\\n+/g, ' | ').replace(/\\s+/g, ' ').trim();
    return {txt: txt.slice(0, 240), href: a ? a.getAttribute('href') : null};
  });
  return JSON.stringify({n: cards.length, out, title: document.title.slice(0,60), body: document.body.innerText.replace(/\\s+/g,' ').slice(0,160)});
})()`);
console.log(raw);
c.close(); process.exit(0);

~~~~

import { listPages, connectPage, sleep } from './cdp_helpers.mjs';

const q = process.argv[2];
const city = process.argv[3] || '101280600';

const pages = await listPages();
const t = pages.find(p => p.url.includes('/web/geek/job')) || pages.find(p => !p.url.includes('/web/geek/chat')) || pages[0];
if (!t) { console.log('NO_WORK_TAB'); process.exit(1); }
const c = await connectPage(p => p.id === t.id);

const url = 'https://www.zhipin.com/web/geek/job?query=' + encodeURIComponent(q) + '&city=' + city;
await c.send('Page.navigate', { url });
await sleep(6000);

const raw = await c.evaluate(`(() => {
  const cards = [...document.querySelectorAll('li.job-card-box, li.job-card-wrapper')];
  const out = cards.slice(0, 15).map(el => {
    const a = el.querySelector('a.job-name, a[href*="/job_detail/"]');
    const sal = el.querySelector('.job-salary');
    const tags = [...el.querySelectorAll('.tag-list li')].map(x => (x.innerText||'').trim()).join('/');
    const comp = el.querySelector('.boss-info, .company-name, .boss-name');
    const li = (el.innerText||'').split('\\n').map(x=>x.trim()).filter(Boolean);
    return {name: a ? (a.innerText||'').trim() : (li[0]||''), href: a ? a.getAttribute('href') : null, sal: sal ? (sal.innerText||'').trim() : '', tags, comp: comp ? (comp.innerText||'').replace(/\\s+/g,' ').trim().slice(0,40) : ''};
  });
  return JSON.stringify({n: cards.length, out});
})()`);
console.log('QQQ ' + q + ' @' + city);
console.log(raw);
c.close(); process.exit(0);

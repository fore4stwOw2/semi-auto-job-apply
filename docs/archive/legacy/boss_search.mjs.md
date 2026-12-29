# boss_search.mjs（已停用）

~~~~javascript
import { newTab, connectPage, sleep, closeTarget } from './cdp_helpers.mjs';

const q = process.argv[2];
const city = process.argv[3] || '101280600';
const url = 'https://www.zhipin.com/web/geek/job?query=' + encodeURIComponent(q) + '&city=' + city;
const t = await newTab(url);
await sleep(7000);
try {
  const c = await connectPage(p => p.id === t.id);
  const raw = await c.evaluate(`(() => {
    const out = [];
    const cards = [...document.querySelectorAll('li.job-card-wrapper, .job-card-box, li[class*=job-card]')];
    for (const el of cards.slice(0, 12)) {
      const a = el.querySelector('a[href*="/job_detail/"]');
      const t = (el.querySelector('.job-name')?.innerText || el.innerText.split('\\n')[0] || '').trim();
      const comp = (el.querySelector('.company-name')?.innerText || '').trim();
      const sal = (el.querySelector('.salary')?.innerText || '').trim();
      const tags = [...el.querySelectorAll('.tag-list li, .job-info .tag-list span')].map(x=>x.innerText.trim()).slice(0,5).join('/');
      out.push({t, comp, sal, tags, href: a ? a.getAttribute('href') : null});
    }
    const bodyLen = document.body.innerText.length;
    const snippet = document.body.innerText.replace(/\\s+/g,' ').slice(0,300);
    return JSON.stringify({n: cards.length, out, sniplen: bodyLen, snippet});
  })()`);
  console.log(raw);
  c.close();
} catch (e) { console.log('ERR', String(e).slice(0,300)); }
await closeTarget(t.id);
process.exit(0);

~~~~

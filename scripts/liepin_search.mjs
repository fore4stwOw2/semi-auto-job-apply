import { listPages, connectPage, sleep } from './cdp_helpers.mjs';

const kw = process.argv[2];
const pages = await listPages();
const t = pages.find(p => p.url.includes('liepin.com'));
const c = await connectPage(p => p.id === t.id);
await c.send('Page.navigate', { url: 'https://www.liepin.com/zhaopin/?key=' + encodeURIComponent(kw) });
await sleep(5000);
const raw = await c.evaluate(`(() => {
  const cards = [...document.querySelectorAll('.job-list-item')];
  const out = [];
  for (const el of cards) {
    const titleEl = el.querySelector('span[title]');
    if (!titleEl) continue;
    const ext = el.querySelector('[data-tlg-ext]');
    let jobId = null;
    try { jobId = JSON.parse(decodeURIComponent(ext.getAttribute('data-tlg-ext'))).jobId; } catch (e) {}
    const txt = (el.innerText || '').replace(/\\s+/g, ' ').trim();
    out.push({ title: titleEl.getAttribute('title'), txt: txt.slice(0, 160), jobId });
  }
  return JSON.stringify({ n: cards.length, out });
})()`);
console.log('QQQ ' + kw);
console.log(raw);
c.close(); process.exit(0);

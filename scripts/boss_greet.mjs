import { listPages, connectPage, sleep } from './cdp_helpers.mjs';

const t = (await listPages()).find(p => p.url.includes('/job_detail/'));
if (!t) { console.log('NO_JOB_TAB'); process.exit(1); }
const c = await connectPage(p => p.id === t.id);

// find visible element whose exact text is 立即沟通
const clicked = await c.evaluate(`(() => {
  const els = [...document.querySelectorAll('a, button, div, span')].filter(e => {
    const r = e.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && (e.innerText || '').trim() === '立即沟通';
  });
  // prefer the clickable ancestor/anchor
  let el = els[0];
  if (!el) return 'NOT_FOUND';
  const a = el.closest('a, button') || el;
  a.click();
  return 'CLICKED:' + a.tagName + ':' + String(a.className).slice(0, 60);
})()`);
console.log('click=>', clicked);
await sleep(4000);
const after = await c.evaluate(`JSON.stringify({url: location.href, title: document.title.slice(0,80), body: document.body.innerText.replace(/\\s+/g,' ').slice(-900)})`);
console.log(after);
c.close(); process.exit(0);

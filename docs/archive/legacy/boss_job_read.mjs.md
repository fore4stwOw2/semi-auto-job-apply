# boss_job_read.mjs（已停用）

~~~~javascript
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';

const href = process.argv[2];
const t = (await listPages()).find(p => p.url.includes('privacy-set')) || (await listPages()).find(p => p.url.includes('/web/geek/'));
const c = await connectPage(p => p.id === t.id);
const url = href.startsWith('http') ? href : 'https://www.zhipin.com' + href;
await c.send('Page.navigate', { url });
await sleep(6000);

const raw = await c.evaluate(`(() => {
  const body = document.body.innerText.replace(/\\n{2,}/g, '\\n').replace(/[ \\t]+/g, ' ');
  const btns = [...document.querySelectorAll('a, button, div[role=button], .btn, [class*=btn]')].filter(e => { const r = e.getBoundingClientRect(); return r.width>0 && r.height>0; }).map(e => (e.innerText||'').trim().replace(/\\s+/g,' ')).filter(x => x && x.length < 20);
  const uniq = [...new Set(btns)].slice(0, 30);
  return JSON.stringify({url: location.href, title: document.title.slice(0,80), btns: uniq, body: body.slice(0, 5000)});
})()`);
console.log(raw);
c.close(); process.exit(0);

~~~~

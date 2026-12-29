# nav_job.mjs（已停用）

~~~~javascript
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
const href = process.argv[2];
const pages = await listPages();
const t = pages.find(p => p.url.includes('/web/geek/chat')) || pages.find(p => p.url.includes('/job_detail/')) || pages[0];
const c = await connectPage(p => p.id === t.id);
await c.send('Page.navigate', { url: 'https://www.zhipin.com' + href });
await sleep(Number(process.argv[3] || 6000));
const title = await c.evaluate('document.title.slice(0,70)');
console.log('NAV', title);
c.close(); process.exit(0);

~~~~

# boss_gochat.mjs（已停用）

~~~~javascript
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
const t = (await listPages()).find(p => p.url.includes('/job_detail/'));
if (t) {
  const c = await connectPage(p => p.id === t.id);
  await c.send('Page.navigate', { url: 'https://www.zhipin.com/web/geek/chat' });
  await sleep(4000);
  c.close();
}
process.exit(0);

~~~~

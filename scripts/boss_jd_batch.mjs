import { listPages, connectPage, sleep } from './cdp_helpers.mjs';

const hrefs = process.argv.slice(2);
const t = (await listPages()).find(p => p.url.includes('/web/geek/job')) || (await listPages()).find(p => p.url.includes('job_detail') || p.url.includes('/web/geek/'));
const c = await connectPage(p => p.id === t.id);

for (const h of hrefs) {
  await c.send('Page.navigate', { url: 'https://www.zhipin.com' + h });
  await sleep(4200);
  try {
    const raw = await c.evaluate(`(() => {
      const body = document.body.innerText.replace(/\\n{2,}/g,'\\n').replace(/[ \\t]+/g,' ');
      const i = body.indexOf('职位描述');
      let jd = i >= 0 ? body.slice(i, i + 1100) : body.slice(0, 600);
      const head = body.slice(body.indexOf('招聘中') >= 0 ? body.indexOf('招聘中') : 0, 260).replace(/\\n/g, ' | ');
      return JSON.stringify({h: location.href.slice(-40), head, jd});
    })()`);
    const d = JSON.parse(raw);
    console.log('\n===== ' + h + '\n' + d.head.slice(0,200) + '\n' + d.jd.slice(0, 900));
  } catch (e) { console.log('ERR', h, String(e).slice(0,120)); }
}
c.close(); process.exit(0);

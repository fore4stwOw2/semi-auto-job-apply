import { listPages, connectPage, sleep } from './cdp_helpers.mjs';

const hrefs = process.argv.slice(2);
const t = (await listPages()).find(p => p.url.includes('/web/geek/jobs')) || (await listPages()).find(p => !p.url.includes('/web/geek/chat')) || (await listPages())[0];
const c = await connectPage(p => p.id === t.id);

for (const h of hrefs) {
  await c.send('Page.navigate', { url: 'https://www.zhipin.com' + h });
  await sleep(4500);
  try {
    const raw = await c.evaluate(`(() => {
      const body = document.body.innerText.replace(/\\n{2,}/g,'\\n').replace(/[ \\t]+/g,' ');
      const i = body.indexOf('职位描述');
      const jd = i >= 0 ? body.slice(i, i + 650) : body.slice(0, 650);
      const head = body.slice(0, 200).replace(/\\n/g, ' | ');
      return JSON.stringify({head: head.replace(/\\s+/g,' ').slice(0,180), jd: jd.replace(/\\s+/g,' ').slice(0, 620)});
    })()`);
    const d = JSON.parse(raw);
    console.log('=== ' + h + '\nHEAD ' + d.head + '\nJD ' + d.jd + '\n');
  } catch (e) { console.log('ERR ' + h + ' ' + String(e).slice(0,120)); }
}
c.close(); process.exit(0);

# probe_pages.mjs（已停用）

~~~~javascript
import { listPages, connectPage, newTab, sleep, closeTarget } from './cdp_helpers.mjs';

const urls = process.argv.slice(2);
for (const url of urls) {
  let t;
  try {
    t = await newTab(url);
  } catch (e) { console.log('NEWTAB-ERR', url, String(e)); continue; }
  await sleep(6000);
  try {
    const c = await connectPage(p => p.id === t.id);
    const raw = await c.evaluate(`JSON.stringify({title: document.title, url: location.href, text: (document.body.innerText||'').replace(/\\s+/g,' ').slice(0, 700)})`);
    console.log('\n=== ' + url + ' ===');
    console.log(raw);
    c.close();
  } catch (e) { console.log('PROBE-ERR', url, String(e).slice(0,200)); }
  await closeTarget(t.id);
}
process.exit(0);

~~~~

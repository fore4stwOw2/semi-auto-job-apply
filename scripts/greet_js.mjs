import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
const host = process.argv[2];
const t = (await listPages()).find(p => p.url.includes(host));
if (!t) { console.log('NO_TAB'); process.exit(1); }
const c = await connectPage(p => p.id === t.id);
const res = await c.evaluate(`(function(){ const a = [...document.querySelectorAll('a.btn-startchat')].find(e => e.getBoundingClientRect().width>0); if(!a) return 'no-a'; a.click(); return 'clicked:' + (a.getAttribute('ka')||''); })()`);
console.log('CLICK', res);
await sleep(3500);
const st = await c.evaluate(`JSON.stringify({sent: document.body.innerText.includes('已发送'), tail: document.body.innerText.replace(/\\s+/g,' ').slice(-260)})`);
console.log(st.slice(0, 500));
c.close(); process.exit(0);

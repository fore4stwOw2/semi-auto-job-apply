# liepin_city5.mjs（已停用）

~~~~javascript
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
const pages = await listPages();
const t = pages.find(p => p.url.includes('c.liepin.com/resume/create'));
const c = await connectPage(p => p.id === t.id);
await sleep(1200);
let dd = await c.evaluate(`(() => { const d = document.querySelector('.ant-c-select-dropdown'); return d ? (d.innerText||'').replace(/\\s+/g,' ').slice(0,300) : 'no-dd'; })()`);
console.log('after wait:', dd);
// focus search input and insert text
await c.evaluate(`(() => { const s = document.querySelector('.antd-lp-city input[type=search]'); if (s) s.focus(); return !!s; })()`);
await c.send('Input.insertText', { text: '深圳' });
await sleep(1500);
dd = await c.evaluate(`(() => { const d = [...document.querySelectorAll('.ant-c-select-dropdown')].find(e => e.getBoundingClientRect().width>0); return d ? (d.innerText||'').replace(/\\s+/g,' ').slice(0,400) : 'no-dd'; })()`);
console.log('after typing:', dd);
const shot = await c.send('Page.captureScreenshot', {format:'png'});
require('fs').writeFileSync('shot_liepin_city5.png', Buffer.from(shot.data,'base64'));
c.close(); process.exit(0);

~~~~

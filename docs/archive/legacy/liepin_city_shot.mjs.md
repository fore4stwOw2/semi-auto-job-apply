# liepin_city_shot.mjs（已停用）

~~~~javascript
import fs from 'node:fs';
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
const pages = await listPages();
const t = pages.find(p => p.url.includes('c.liepin.com/resume/create'));
const c = await connectPage(p => p.id === t.id);
const shot = await c.send('Page.captureScreenshot', {format:'png'});
fs.writeFileSync('shot_liepin_city5.png', Buffer.from(shot.data, 'base64'));
const r = await c.evaluate(`(() => { const d = document.querySelector('.ant-c-select-dropdown'); const s = document.querySelector('.antd-lp-city input[type=search]'); return JSON.stringify({dd: d ? d.outerHTML.slice(0,800) : null, searchVal: s ? s.value : null, active: document.activeElement ? document.activeElement.tagName + '.' + String(document.activeElement.className).slice(0,40) : null}); })()`);
console.log(r.slice(0,1200));
c.close(); process.exit(0);

~~~~

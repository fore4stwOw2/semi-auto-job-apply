# liepin_birth_probe.mjs（已停用）

~~~~javascript
import fs from 'node:fs';
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
const pages = await listPages();
const t = pages.find(p => p.url.includes('c.liepin.com/resume/create'));
const c = await connectPage(p => p.id === t.id);
const r = await c.evaluate(`(() => {
  const inp = [...document.querySelectorAll('input')].filter(e => e.type === 'text' && e.placeholder === '请选择')[0];
  inp.focus(); inp.click();
  return JSON.stringify({x: Math.round(inp.getBoundingClientRect().x), y: Math.round(inp.getBoundingClientRect().y), w: Math.round(inp.getBoundingClientRect().width)});
})()`);
console.log('clicked', r);
await sleep(1200);
const pop = await c.evaluate(`(() => {
  const panels = [...document.querySelectorAll('[class*=picker], [class*=dropdown], [class*=popup], [class*=popover], [class*=panel]')].filter(e => { const b = e.getBoundingClientRect(); return b.width > 0 && b.height > 0; });
  return JSON.stringify(panels.slice(-5).map(e => ({cls: String(e.className).slice(0,60), txt: (e.innerText||'').replace(/\\s+/g,' ').slice(0,300)})));
})()`);
console.log('pop', pop.slice(0,1200));
const shot = await c.send('Page.captureScreenshot', {format:'png'});
fs.writeFileSync('shot_liepin_birth.png', Buffer.from(shot.data, 'base64'));
c.close(); process.exit(0);

~~~~

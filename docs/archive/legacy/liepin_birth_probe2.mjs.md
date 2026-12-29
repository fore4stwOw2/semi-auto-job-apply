# liepin_birth_probe2.mjs（已停用）

~~~~javascript
import fs from 'node:fs';
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
const pages = await listPages();
const t = pages.find(p => p.url.includes('c.liepin.com/resume/create'));
const c = await connectPage(p => p.id === t.id);
const r = await c.evaluate(`(() => {
  const cands = [...document.querySelectorAll('div,span,button,li,td')].filter(e => { const b = e.getBoundingClientRect(); return b.width>0 && b.height>0 && b.height < 600 && (e.innerText||'').length>10 && /年|月|200|202/.test(e.innerText||'') && (e.innerText||'').length<800; });
  const uniq = new Map(); for (const e of cands) { const k=(e.innerText||'').slice(0,200); if(!uniq.has(k)) uniq.set(k, e.tagName+'.'+String(e.className).slice(0,60)); }
  return JSON.stringify([...uniq.entries()].slice(-25));
})()`);
console.log(r.slice(0,2500));
const shot = await c.send('Page.captureScreenshot', {format:'png'});
fs.writeFileSync('shot_liepin_birth2.png', Buffer.from(shot.data, 'base64'));
c.close(); process.exit(0);

~~~~

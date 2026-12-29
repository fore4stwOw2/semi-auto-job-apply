# liepin_city3.mjs（已停用）

~~~~javascript
import fs from 'node:fs';
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
const pages = await listPages();
const t = pages.find(p => p.url.includes('c.liepin.com/resume/create'));
const c = await connectPage(p => p.id === t.id);
await c.send('Input.dispatchKeyEvent', {type:'keyDown', key:'Escape', code:'Escape', windowsVirtualKeyCode:27});
await c.send('Input.dispatchKeyEvent', {type:'keyUp', key:'Escape', code:'Escape', windowsVirtualKeyCode:27});
await sleep(400);
const info = await c.evaluate(`(() => {
  // find block containing 当前城市 label
  const labels = [...document.querySelectorAll('div,label,span')].filter(e => (e.innerText||'').trim() === '当前城市');
  if (!labels.length) return 'no-label';
  let box = labels[labels.length-1].parentElement;
  while (box && !(box.innerText||'').includes('广东·东莞')) box = box.parentElement;
  if (!box) return 'no-box';
  const ins = [...box.querySelectorAll('input')].map(e => { const b = e.getBoundingClientRect(); return {type:e.type, x:Math.round(b.x), y:Math.round(b.y), w:Math.round(b.width), h:Math.round(b.height), ph:e.placeholder||'', val:e.value||''}; });
  const html = box.outerHTML.slice(0, 1200);
  return JSON.stringify({ins, html});
})()`);
console.log(info.slice(0, 2500));
c.close(); process.exit(0);

~~~~

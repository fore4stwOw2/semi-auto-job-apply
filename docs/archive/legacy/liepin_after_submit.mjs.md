# liepin_after_submit.mjs（已停用）

~~~~javascript
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
const pages = await listPages();
const t = pages.find(p => p.url.includes('c.liepin.com/resume/create'));
const c = await connectPage(p => p.id === t.id);
const r = await c.evaluate(`(() => {
  const vel = [...document.querySelectorAll('div,button,a,span')].filter(e => { const b=e.getBoundingClientRect(); return b.width>0 && b.height>0 && ((e.innerText||'').includes('扫码') || (e.innerText||'').includes('下载猎聘') || (e.innerText||'').includes('扫码下载')) && (e.innerText||'').length < 200; });
  const btns = [...document.querySelectorAll('button,a')].filter(e=>e.getBoundingClientRect().width>0).map(e=>(e.innerText||'').trim()).filter(x=>x && x.length<20).slice(-20);
  return JSON.stringify({url:location.href, vel: vel.slice(-3).map(e=>({cls:String(e.className).slice(0,50), txt:(e.innerText||'').replace(/\\s+/g,' ').slice(0,80)})), btns});
})()`);
console.log(r.slice(0,1500));
c.close(); process.exit(0);

~~~~

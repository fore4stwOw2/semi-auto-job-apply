# liepin_city_probe3.mjs（已停用）

~~~~javascript
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
const pages = await listPages();
const t = pages.find(p => p.url.includes('c.liepin.com/resume/create'));
const c = await connectPage(p => p.id === t.id);
const r = await c.evaluate(`(() => {
  const modals = [...document.querySelectorAll('[class*=modal]')].filter(e => { const b = e.getBoundingClientRect(); return b.width > 0 && b.height > 0 && (e.innerText||'').includes('请选择城市'); });
  const m = modals[modals.length - 1];
  if (!m) return 'no-modal';
  const btns = [...m.querySelectorAll('button, [class*=btn], span[class*=tag]')].filter(e => e.getBoundingClientRect().width>0).map(e => (e.innerText||'').trim()).filter(Boolean).slice(0,30);
  const shenzhen = [...m.querySelectorAll('*')].filter(e => (e.innerText||'').trim()==='深圳' && e.children.length===0).map(e => ({tag: e.tagName, cls: String(e.className).slice(0,60), parentCls: String(e.parentElement.className).slice(0,60)}));
  return JSON.stringify({txt: (m.innerText||'').replace(/\\s+/g,' ').slice(-250), btns, shenzhen});
})()`);
console.log(r.slice(0,2000));
c.close(); process.exit(0);

~~~~

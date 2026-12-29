# probe_actions.mjs（已停用）

~~~~javascript
import { listPages, connectPage, newTab, sleep, closeTarget } from './cdp_helpers.mjs';
const url = process.argv[2];
const t = await newTab(url);
await sleep(6000);
try {
  const c = await connectPage(p => p.id === t.id);
  const raw = await c.evaluate(`(() => {
    const vis = el => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width>0 && r.height>0 && s.visibility!=='hidden' && s.display!=='none'; };
    const btns = [...document.querySelectorAll('button, a, [role=button], .btn, [class*=btn]')].filter(vis).map(e => (e.innerText||'').trim().replace(/\\s+/g,' ')).filter(x=>x && x.length<30);
    const uniq = [...new Set(btns)].slice(0, 60);
    const login = (document.body.innerText||'').includes('登录/注册');
    const cookies = document.cookie.length;
    return JSON.stringify({login, cookies, btns: uniq, url: location.href});
  })()`);
  console.log(raw);
  c.close();
} catch (e) { console.log('ERR', String(e).slice(0,300)); }
await closeTarget(t.id);
process.exit(0);

~~~~

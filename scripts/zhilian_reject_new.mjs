import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
const nameKey = process.argv[2];
const pages = await listPages();
const c = await connectPage(p => p.id === pages.find(x=>x.id.startsWith('1845A212')).id);
await c.send('Page.navigate', { url: 'https://i.zhaopin.com/im' });
await sleep(4000);
// click 新招呼 tab then session by name
await c.evaluate(`(() => { const el=[...document.querySelectorAll('div,span,li,button,a')].find(e => (e.innerText||'').trim().startsWith('新招呼')); if (el) el.click(); return !!el; })()`);
await sleep(800);
const clicked = await c.evaluate(`(() => { const el=[...document.querySelectorAll('.im-session-item')].find(e => (e.innerText||'').includes(${JSON.stringify(nameKey)})); if (!el) return 'no-session'; el.click(); return 'session-clicked'; })()`);
console.log('SESSION', clicked);
await sleep(1200);
const btns = await c.evaluate(`JSON.stringify([...document.querySelectorAll('button')].filter(e => e.getBoundingClientRect().width > 0 && (e.innerText||'').trim() === '拒绝').map(e => ({cls: String(e.className).slice(0,60), x: Math.round(e.getBoundingClientRect().x), y: Math.round(e.getBoundingClientRect().y)})))`);
console.log('REJECT_BTNS', btns);
const r = await c.evaluate(`(() => { const btn=[...document.querySelectorAll('button')].find(e => e.getBoundingClientRect().width > 0 && (e.innerText||'').trim() === '拒绝'); if (!btn) return 'no-btn'; btn.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window })); return 'rejected-clicked'; })()`);
console.log('REJECT', r);
await sleep(1500);
console.log('TAIL', (await c.evaluate('document.body.innerText.replace(/\\s+/g," ")')).slice(-400));
c.close(); process.exit(0);

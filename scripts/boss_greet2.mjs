import { listPages, connectPage, sleep } from './cdp_helpers.mjs';

const t = (await listPages()).find(p => p.url.includes('/job_detail/'));
const c = await connectPage(p => p.id === t.id);

const rectRaw = await c.evaluate(`(() => {
  const el = [...document.querySelectorAll('div, a, button, span')].find(e => {
    const r = e.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && (e.innerText || '').trim() === '立即沟通';
  });
  if (!el) return 'null';
  const r = el.getBoundingClientRect();
  return JSON.stringify({x: r.x + r.width/2, y: r.y + r.height/2, w: r.width, h: r.height, cls: String(el.className).slice(0,60)});
})()`);
console.log('rect:', rectRaw);
if (rectRaw === 'null') { process.exit(1); }
const r = JSON.parse(rectRaw);
const base = { x: r.x, y: r.y, button: 'left', clickCount: 1 };
await c.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: r.x, y: r.y });
await sleep(200);
await c.send('Input.dispatchMouseEvent', { ...base, type: 'mousePressed' });
await sleep(80);
await c.send('Input.dispatchMouseEvent', { ...base, type: 'mouseReleased' });
await sleep(3000);
const after = await c.evaluate(`JSON.stringify({url: location.href, title: document.title.slice(0,60), hasInput: !!document.querySelector('.chat-input'), tail: document.body.innerText.replace(/\\s+/g,' ').slice(-300)})`);
console.log(after);
c.close(); process.exit(0);

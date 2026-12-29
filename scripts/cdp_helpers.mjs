// Minimal raw-CDP helpers for the automation Chrome on :9333.
// Do NOT use Playwright connectOverCDP on job sites here: both Liepin and BOSS blank the tab after ~1-2s under it.
import fs from 'node:fs';

export const CDP_BASE = 'http://127.0.0.1:9333';
export const sleep = ms => new Promise(r => setTimeout(r, ms));

export async function listPages() {
  const r = await fetch(CDP_BASE + '/json/list', { signal: AbortSignal.timeout(5000) });
  return (await r.json()).filter(t => t.type === 'page');
}

export async function newTab(url) {
  const r = await fetch(CDP_BASE + '/json/new?' + encodeURIComponent(url), { method: 'PUT' });
  return await r.json();
}

export async function closeTarget(id) {
  await fetch(CDP_BASE + '/json/close/' + id).catch(() => {});
}

export async function connectPage(match) {
  const pages = await listPages();
  const t = typeof match === 'function' ? pages.find(match) : pages.find(p => p.url.includes(match));
  if (!t) throw new Error('no matching page; pages=' + pages.map(p => p.url).join(', '));
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  let seq = 0;
  const pending = new Map();
  ws.onmessage = ev => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  };
  ws.onclose = () => {
    for (const callback of pending.values()) callback({ error: 'CDP disconnected' });
    pending.clear();
  };
  await new Promise((res, rej) => {
    const timer = setTimeout(() => { ws.close(); rej(Error('CDP connect timeout')); }, 8000);
    ws.onopen = () => { clearTimeout(timer); res(); };
    ws.onerror = () => { clearTimeout(timer); rej(Error('CDP connect failed')); };
  });
  const send = (method, params = {}) => new Promise((res, rej) => {
    const id = ++seq;
    if (ws.readyState !== WebSocket.OPEN) return rej(Error('CDP disconnected'));
    const timer = setTimeout(() => {
      pending.delete(id);
      rej(Error(method + ' timeout'));
    }, 20000);
    pending.set(id, m => {
      clearTimeout(timer);
      if (m.error) rej(new Error(method + ': ' + JSON.stringify(m.error)));
      else res(m.result);
    });
    ws.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error('JS exception: ' + JSON.stringify(r.exceptionDetails).slice(0, 400));
    return r.result && r.result.value;
  };
  const screenshot = async (file) => {
    const r = await send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(file, Buffer.from(r.data, 'base64'));
    return file;
  };
  return { target: t, send, evaluate, screenshot, close: () => ws.close() };
}

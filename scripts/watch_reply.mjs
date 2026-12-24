// Watch the BOSS chat page for a recruiter reply (发简历 button unlocks after both sides reply).
// Exits 0 and prints REPLY_DETECTED when unlocked; exits 2 on timeout.
import fs from 'node:fs';
import { listPages, connectPage, newTab, sleep } from './cdp_helpers.mjs';

const INTERVAL = 30_000;
const MAX_MS = 45 * 60_000;
const start = Date.now();
let cycle = 0;

async function readState(reload) {
  let t = (await listPages()).find(p => p.url.includes('/web/geek/chat'));
  if (!t) {
    await newTab('https://www.zhipin.com/web/geek/chat');
    await sleep(3500);
    reload = true;
  }
  const c = await connectPage(p => p.url.includes('/web/geek/chat'));
  try {
    if (reload) {
      await c.send('Page.navigate', { url: 'https://www.zhipin.com/web/geek/chat' });
      await sleep(3000);
    }
    const hasPanel = await c.evaluate(`document.body.innerText.includes('发简历')`);
    if (!hasPanel) {
      await c.evaluate(`(() => { const el=[...document.querySelectorAll('.friend-content')].find(e=>(e.innerText||'').includes('<HR_NAME>')); if(el) el.click(); return !!el; })()`);
      await sleep(1500);
    }
    const raw = await c.evaluate(`(() => {
      const rb = [...document.querySelectorAll('.toolbar-btn')].find(e => (e.innerText || '').trim() === '发简历');
      const body = document.body.innerText.replace(/\\s+/g, ' ');
      return JSON.stringify({
        resumeEnabled: rb ? !/unable/.test(String(rb.className || '')) : false,
        resumeCls: rb ? String(rb.className || '') : null,
        tail: body.slice(-900)
      });
    })()`);
    return JSON.parse(raw);
  } finally {
    c.close();
  }
}

while (Date.now() - start < MAX_MS) {
  cycle++;
  try {
    const st = await readState(cycle === 1 || cycle % 5 === 0);
    console.log(`[${new Date().toISOString()}] cycle=${cycle} resumeEnabled=${st.resumeEnabled}`);
    fs.writeFileSync('watch-last.json', JSON.stringify({ cycle, at: new Date().toISOString(), ...st }, null, 2));
    if (st.resumeEnabled) {
      console.log('REPLY_DETECTED ' + JSON.stringify(st).slice(0, 1000));
      process.exit(0);
    }
  } catch (e) {
    console.log(`[${new Date().toISOString()}] cycle=${cycle} ERR ${String(e).slice(0, 200)}`);
  }
  await sleep(INTERVAL);
}
console.log('WATCH_TIMEOUT');
process.exit(2);

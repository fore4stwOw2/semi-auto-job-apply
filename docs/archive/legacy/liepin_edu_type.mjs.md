# liepin_edu_type.mjs（已停用）

~~~~javascript
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
const pages = await listPages();
const t = pages.find(p => p.url.includes('c.liepin.com/resume/create'));
const c = await connectPage(p => p.id === t.id);
// click 入学 input
const rect = await c.evaluate(`(() => { const inp=[...document.querySelectorAll('input')].find(e=>(e.placeholder||'')==='入学时间'); const b=inp.getBoundingClientRect(); return JSON.stringify({x:b.x+b.width/2,y:b.y+b.height/2}); })()`);
const p = JSON.parse(rect);
await c.send('Input.dispatchMouseEvent',{type:'mouseMoved',x:p.x,y:p.y});
await sleep(120);
await c.send('Input.dispatchMouseEvent',{type:'mousePressed',x:p.x,y:p.y,button:'left',clickCount:1});
await sleep(70);
await c.send('Input.dispatchMouseEvent',{type:'mouseReleased',x:p.x,y:p.y,button:'left',clickCount:1});
await sleep(400);
await c.send('Input.insertText', { text: '2020-07' });
await sleep(400);
console.log('typed val:', await c.evaluate(`(() => { const inp=[...document.querySelectorAll('input')].find(e=>(e.placeholder||'')==='入学时间'); return inp ? inp.value : 'no'; })()`));
await c.send('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});
await c.send('Input.dispatchKeyEvent',{type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});
await sleep(800);
console.log('after enter:', await c.evaluate(`JSON.stringify([...document.querySelectorAll('input')].filter(e=>e.type==='text').map(e=>({ph:e.placeholder,val:e.value})))`));
c.close(); process.exit(0);

~~~~

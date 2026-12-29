# liepin_pos_check.mjs（已停用）

~~~~javascript
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
const pages = await listPages();
const t = pages.find(p => p.url.includes('c.liepin.com/resume/create'));
const c = await connectPage(p => p.id === t.id);
const r = await c.evaluate(`(() => {
  const inputs = [...document.querySelectorAll('input')].map((e,i)=>({i,type:e.type,val:e.value,ph:e.placeholder||'',x:Math.round(e.getBoundingClientRect().x),y:Math.round(e.getBoundingClientRect().y),w:Math.round(e.getBoundingClientRect().width)}));
  const labels = ['公司名称','所属行业','职位名称','职位类别','在职时间','月薪'].map(k => { const lab=[...document.querySelectorAll('label,div,span')].find(e=>(e.innerText||'').trim()===k); const box=lab? lab.closest('.ant-c-form-item-row, [class*=form-item]') : null; return {k, v: box? (box.innerText||'').replace(/\\s+/g,' ').slice(0,100):null}; });
  return JSON.stringify({inputs, labels});
})()`);
console.log(r.slice(0,3000));
c.close(); process.exit(0);

~~~~

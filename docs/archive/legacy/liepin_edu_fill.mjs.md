# liepin_edu_fill.mjs（已停用）

~~~~javascript
import { listPages, connectPage, sleep } from './cdp_helpers.mjs';
import { required } from './lib/ledger.mjs';

const schoolName = required(process.env.JOB_SCHOOL, 'JOB_SCHOOL');
const majorName = required(process.env.JOB_MAJOR, 'JOB_MAJOR');
const pages = await listPages();
const t = pages.find(p => p.url.startsWith('https://c.liepin.com/resume/create'));
const c = await connectPage(p => p.id === t.id);
const r = await c.evaluate(`(() => {
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  const ins = [...document.querySelectorAll('input[type=search]')].filter(e => e.getBoundingClientRect().width > 200);
  // ins[0] = 学校名称 (y=274), ins[1] = select 学历 (y=369) or 专业 (y=369)
  const school = ins.find(e => Math.round(e.getBoundingClientRect().y) < 320);
  const major = ins.find(e => Math.round(e.getBoundingClientRect().y) > 320 && Math.round(e.getBoundingClientRect().x) > 600);
  if (school) { setter.call(school,${JSON.stringify(schoolName)}); school.dispatchEvent(new Event('input',{bubbles:true})); }
  if (major) { setter.call(major,${JSON.stringify(majorName)}); major.dispatchEvent(new Event('input',{bubbles:true})); }
  return JSON.stringify({school: school ? school.value : null, major: major ? major.value : null});
})()`);
console.log(r);
await sleep(800);
console.log(await c.evaluate(`JSON.stringify([...document.querySelectorAll('.ant-c-select-dropdown')].filter(e=>e.getBoundingClientRect().width>0).map(e=>(e.innerText||'').replace(/\\s+/g,' ').slice(0,200)))`));
c.close(); process.exit(0);

~~~~

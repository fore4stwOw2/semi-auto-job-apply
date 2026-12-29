const $ = selector => document.querySelector(selector);
const platforms = { boss: 'BOSS 直聘', liepin: '猎聘', zhilian: '智联招聘' };
const stages = { opened: '已打开', delivered: '已投递', intro: '已介绍', read: '已读', replied: '已回复',
  resume_requested: '索要简历', interview: '面试', rejected: '婉拒', offer: '录用', followup: '已跟进', sent: '已发送' };
const categories = { question: '提问', resume_requested: '索要简历', interview: '面试', rejected: '婉拒', review: '其他回复', ignore: '忽略' };
const verdicts = { recommend: '推荐', review: '待复核', skip: '跳过', pending: '未评分' };
const pages = { jobs: '岗位库', records: '投递记录', messages: '收件箱', reports: '转化分析' };
const filters = { keyword: '', platform: '', status: '' };
const dialog = $('#dialog');
let data;
let selected;
let noticeTimer;
let reportRequest = 0;

function el(tag, value, className) {
  const node = document.createElement(tag);
  if (value != null) node.textContent = value;
  if (className) node.className = className;
  return node;
}
function group(...children) {
  const node = el('div');
  node.append(...children);
  return node;
}
function button(text, fn, className) {
  const node = el('button', text, className);
  node.type = 'button';
  node.onclick = () => execute(fn, node);
  return node;
}
function select(name, options, value, change) {
  const node = el('select');
  node.setAttribute('aria-label', name);
  for (const [key, label] of Object.entries(options)) node.add(new Option(label, key));
  node.value = value;
  node.onchange = () => execute(() => change?.(node.value));
  return node;
}
function notify(text) {
  clearTimeout(noticeTimer);
  $('#status').textContent = text;
  noticeTimer = setTimeout(() => { $('#status').textContent = ''; }, 4500);
}
async function execute(fn, trigger) {
  if (trigger) trigger.disabled = true;
  $('#error').textContent = '';
  try { await fn(); }
  catch (error) {
    if (dialog.open) $('#error').textContent = error.message;
    else notify(error.message);
  } finally {
    if (trigger) trigger.disabled = false;
  }
}
async function api(action, fields = {}) {
  const response = await fetch('/api', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, ...fields }),
  });
  const value = await response.json();
  if (!response.ok) throw Error(value.error);
  return value;
}
async function update(action, fields, feedback) {
  data = await api(action, fields);
  if (dialog.open) dialog.close();
  render();
  if (feedback) notify(feedback);
}
function modal(title, ...nodes) {
  $('#dialog-title').textContent = title;
  $('#content').replaceChildren(...nodes);
  $('#error').textContent = '';
  dialog.showModal();
}
const page = () => Object.hasOwn(pages, location.hash.slice(1)) ? location.hash.slice(1) : 'jobs';
const percent = value => (100 * value).toFixed(1) + '%';
const date = value => new Date(value).toLocaleString('zh-CN', { dateStyle: 'short', timeStyle: 'short' });
const confirmed = job => job.events.filter(event => !event.needs_confirmation);
const candidate = job => !job.events.some(event => event.kind !== 'intro');
const jobName = job => job?.title || '待核对岗位';

function render() {
  const section = page();
  document.title = pages[section] + ' · 求职工作台';
  $('#title').textContent = pages[section];
  $('#health').textContent = data.demo ? '演示账本' : '本地账本';
  $('#badge').textContent = data.messages.length + data.conflicts.length || '';
  for (const link of document.querySelectorAll('nav a')) {
    if (link.hash === '#' + section) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  const actions = $('#actions');
  actions.replaceChildren(button('刷新', () => update('state', {}, '已更新本地记录')));
  if (section === 'jobs') actions.append(button('导入岗位', importJobs), button('重新评分', () => update('score', {}, '已按求职偏好评分'), 'primary'));
  const total = Object.values(data.report).reduce((n, row) => n + row.delivered, 0);
  const metrics = [
    ['候选岗位', data.jobs.filter(candidate).length, 'jobs', ''],
    ['推荐岗位', data.jobs.filter(job => candidate(job) && job.verdict === 'recommend').length, 'jobs', 'recommend'],
    ['已投递', total, 'records', 'delivered'], ['待跟进', data.followups.length, 'records', 'due'],
  ];
  $('#stats').replaceChildren(...metrics.map(([label, value, dest, status], i) => {
    const control = button('', () => {
      reset();
      filters.status = status;
      if (dest === section) render();
      else location.hash = dest;
    }, 'metric tone' + i);
    const icon = el('span', ['▤', '✦', '↗', '◷'][i], 'metric-icon');
    icon.setAttribute('aria-hidden', 'true');
    control.append(icon, group(el('span', label), el('strong', value)));
    return control;
  }));
  $('#view').replaceChildren();
  if (section === 'messages') renderMessages();
  else if (section === 'reports') renderReport();
  else renderJobs(section === 'records');
}
function reset() {
  selected = null;
  Object.assign(filters, { keyword: '', platform: '', status: '' });
}
function renderJobs(records) {
  const box = $('#view');
  const input = el('input');
  input.type = 'search';
  input.placeholder = '搜索职位、公司或城市';
  input.setAttribute('aria-label', input.placeholder);
  input.value = filters.keyword;
  input.oninput = () => { filters.keyword = input.value; draw(); };
  const source = select('招聘平台', { '': '全部平台', ...platforms }, filters.platform, value => { filters.platform = value; draw(); });
  const choices = records ? { due: '待跟进', ...stages } : verdicts;
  const status = select('筛选状态', { '': '全部状态', ...choices }, filters.status, value => { filters.status = value; draw(); });
  const tools = group(input, source, status);
  tools.className = 'filters';
  const list = el('div', null, 'list');
  const detail = el('article');
  const count = el('h2');
  const panel = group(count, list);
  panel.className = 'panel';
  const split = group(panel, detail);
  split.className = 'split';
  if (!records && !Object.keys(data.profile.directions).length) {
    box.append(button('设置求职方向和关键词，开始匹配岗位 →', preferences, 'banner'));
  }
  box.append(tools, split);
  function draw() {
    const rows = data.jobs.filter(job => {
      if (records === candidate(job) || (filters.platform && job.platform !== filters.platform)) return false;
      if (![job.title, job.company, job.city].some(value => (value || '').toLowerCase().includes(filters.keyword.toLowerCase()))) return false;
      if (!filters.status) return true;
      if (!records) return (job.verdict || 'pending') === filters.status;
      if (filters.status === 'due') return data.followups.includes(job.id);
      return confirmed(job).some(event => event.kind === filters.status);
    });
    count.textContent = (records ? '历史记录' : '候选清单') + ' · ' + rows.length;
    detail.hidden = !rows.length;
    if (!rows.length) {
      list.replaceChildren(el('p', data.jobs.length ? '没有符合条件的岗位' : '导入 JSON 岗位数组，开始筛选。', 'empty'));
      if (filters.keyword || filters.platform || filters.status) list.append(button('清空筛选', () => { reset(); render(); }));
      return;
    }
    if (!rows.some(job => job.id === selected)) selected = rows[0].id;
    list.replaceChildren(...rows.map(job => {
      const current = job.id === selected;
      const choose = button('', () => {
        selected = job.id;
        draw();
        const active = list.querySelector('[aria-pressed=true]');
        active.focus({ preventScroll: true });
        if (matchMedia('(max-width: 760px)').matches) detail.scrollIntoView({ block: 'start' });
      }, 'job');
      choose.setAttribute('aria-pressed', current);
      const mark = el('span', (job.company || jobName(job)).slice(0, 1), 'mark tone' + (job.id % 5));
      mark.setAttribute('aria-hidden', 'true');
      const description = group(el('strong', jobName(job)), el('small', [job.company, job.city].filter(Boolean).join(' · ') || platforms[job.platform]));
      const verdict = records ? (data.followups.includes(job.id) ? '待跟进' : stages[confirmed(job).at(-1)?.kind] || '待核对') : verdicts[job.verdict || 'pending'];
      const right = group(el('span', job.salary || '薪资待确认', 'pay'), el('small', verdict, job.verdict));
      choose.append(mark, description, right);
      if (current) showJob(detail, job, records);
      return choose;
    }));
  }
  draw();
}

function showJob(detail, job, records) {
  const info = group(el('h2', jobName(job)), el('p', [job.company, job.city, platforms[job.platform]].filter(Boolean).join('  ·  ')));
  const summary = group(info, el('strong', job.salary || '薪资待确认', 'pay'));
  summary.className = 'summary';
  detail.replaceChildren(summary);
  const result = job.assessment;
  if (result && !records) {
    const reasons = [...result.reasons, ...result.gaps];
    const match = group(el('strong', result.score + ' 分'), el('span', verdicts[result.verdict], result.verdict), el('span', result.direction));
    match.className = 'score';
    const keywords = group(...result.fit.map(word => el('span', word, 'tag')));
    keywords.className = 'tags';
    detail.append(match, keywords);
    if (reasons.length) detail.append(el('p', reasons.join(' · '), 'reason'));
  }
  if (records) {
    detail.append(el('h3', '投递进度'));
    for (const event of job.events) detail.append(el('p', date(event.at) + '　' + stages[event.kind] + (event.needs_confirmation ? ' · 待确认' : '')));
  }
  detail.append(el('h3', '岗位描述'), el('p', job.jd || '尚未录入完整岗位描述', 'description'));
  detail.append(el('h3', records ? '已记录简历' : '建议简历'), el('p', records ? job.resume_version || '未记录' : result?.suggested_resume || '未配置'));
  detail.append(button(records ? '预览回复' : '预览投递', () => compose(job, records), 'primary'));
}

function compose(job, reply) {
  const input = el('textarea');
  input.rows = 5;
  input.id = 'message';
  const label = el('label', reply ? '回复正文' : '岗位介绍语');
  label.htmlFor = input.id;
  const result = el('div');
  input.oninput = () => result.replaceChildren();
  const run = button('检查并预览', async () => {
    const message = input.value.trim();
    const plan = await api('preview', { id: job.id, operation: reply ? 'send' : 'apply', message });
    if (message !== input.value.trim()) return;
    result.replaceChildren(el('h3', plan.blocked ? '操作受阻' : '本地检查通过'),
      el('p', plan.blocked || plan.liveCheck), el('p', plan.steps.join(' → ')),
      el('p', '建议简历 · ' + (plan.resume.suggested || '未配置')), el('p', '已记录 · ' + (plan.resume.recorded || '无')),
      el('p', plan.message, 'description'));
  }, 'primary');
  modal('操作预览', el('p', [platforms[job.platform], job.company, job.title, job.job_key].join(' · ')), label, input,
    el('small', '只在本机预览，不会投递、发送消息或附加简历。'), run, result);
  input.focus();
}

function renderMessages() {
  const view = $('#view');
  if (!data.messages.length && !data.conflicts.length) view.append(el('p', '暂无待处理消息', 'empty'));
  const reasons = {
    duplicate_history: '历史岗位重复', unbound_message: '消息未绑定', preview_without_id: '预览缺少标识',
    possible_reply: '疑似回复', session_job_mismatch: '会话与岗位不符', message_job_conflict: '消息与岗位冲突',
    ambiguous_message_fingerprint: '介绍语匹配多个岗位',
  };
  for (const item of data.conflicts) {
    const card = el('article', null, 'message');
    const finish = button('完成复核', () => update('resolve-review', { id: item.id, kind: item.kind }, '已完成复核'), 'primary');
    const check = () => modal('核对复核项', el('p', item.body),
      el('p', '请先核对平台会话。完成后将关闭这条复核记录，岗位绑定需通过 bind 命令处理。'), finish);
    card.append(el('small', platforms[item.platform] + ' · ' + (reasons[item.kind] || item.kind)),
      el('h2', [item.company, jobName(item)].filter(Boolean).join(' · ')), el('p', item.body, 'description'), button('核对记录', check));
    view.append(card);
  }
  for (const item of data.messages) {
    const job = data.jobs.find(job => job.id === item.job);
    const card = el('article', null, 'message');
    const options = item.direction === 'out' ? { read: '已读' } : categories;
    const choice = select('消息 ' + item.id + ' 分类', options, item.direction === 'out' ? 'read' : item.category);
    const identity = { id: item.id, previous: item.category, pending: item.needs_confirmation, done: item.done };
    const controls = group(choice, button('确认分类', () => update('review', { ...identity, category: choice.value }, '已更新分类')));
    controls.className = 'controls';
    if (!item.needs_confirmation && !item.done) controls.append(button('标记已处理', () => update('done', identity, '已处理'), 'primary'));
    card.append(el('small', [platforms[item.platform], date(item.at), item.needs_confirmation ? '待核对分类' : '待处理'].join(' · ')),
      el('h2', [job?.company, jobName(job)].filter(Boolean).join(' · ')), el('p', item.body, 'description'), controls);
    view.append(card);
  }
}

function renderReport() {
  const dimension = select('统计维度', { platform: '招聘平台', direction: '求职方向', keyword: '关键词', resume_version: '简历版本' }, 'platform', refresh);
  const days = select('时间范围', { '': '全部时间', 7: '近 7 天', 30: '近 30 天' }, '', refresh);
  const wrapper = el('div', null, 'table-wrapper');
  wrapper.tabIndex = 0;
  wrapper.setAttribute('role', 'region');
  wrapper.setAttribute('aria-label', '投递转化统计');
  const controls = group(dimension, days);
  controls.className = 'controls';
  $('#view').append(controls, wrapper);
  async function refresh() {
    const seq = ++reportRequest;
    const result = await api('report', { dimension: dimension.value, days: days.value || undefined });
    if (reportRequest === seq) draw(result);
  }
  function draw(result) {
    const table = el('table');
    table.append(el('caption', '按首次确认投递日期统计，回复率和面试率以已投递岗位数为分母。'));
    const header = table.createTHead().insertRow();
    const labels = [dimension.selectedOptions[0].text, '投递', '已读', '回复', '索要简历', '面试', '回复率', '面试率'];
    for (const label of labels) {
      const th = el('th', label);
      th.scope = 'col';
      header.append(th);
    }
    const body = table.createTBody();
    for (const [key, item] of Object.entries(result)) {
      const row = body.insertRow();
      const name = el('th', dimension.value === 'platform' ? platforms[key] : key);
      name.scope = 'row';
      row.append(name);
      const values = [item.delivered, item.read, item.replied, item.resume_requested, item.interview, percent(item.replyRate), percent(item.interviewRate)];
      values.forEach((value, i) => {
        const cell = row.insertCell();
        cell.dataset.label = labels[i + 1];
        cell.textContent = value;
      });
    }
    wrapper.replaceChildren(body.rows.length ? table : el('p', '当前时间范围内没有已确认投递', 'empty'));
  }
  draw(data.report);
}

function importJobs() {
  const form = el('form');
  const fields = el('div', null, 'fields');
  const labels = { platform: '平台', job_key: '平台岗位 ID', title: '职位名称', company: '公司', city: '城市', salary: '薪资', jd: '岗位描述' };
  for (const [key, name] of Object.entries(labels)) {
    const label = el('label', name);
    const field = key === 'platform' ? select(name, platforms, 'boss') : el(key === 'jd' ? 'textarea' : 'input');
    field.name = key;
    label.htmlFor = field.id = 'new-' + key;
    field.required = ['title', 'company', 'job_key'].includes(key);
    if (key === 'jd') field.rows = 3;
    if (key === 'job_key') field.pattern = '[A-Za-z0-9_\\-]+';
    if (key === 'jd') form.append(label, field);
    else fields.append(group(label, field));
  }
  form.prepend(fields);
  const save = el('button', '保存岗位', 'primary');
  save.type = 'submit';
  form.append(save);
  form.onsubmit = event => {
    event.preventDefault();
    execute(async () => {
      const job = Object.fromEntries(new FormData(form));
      reset();
      await update('import', { jobs: [job] }, '已保存岗位，可重新评分');
    }, save);
  };
  const label = el('label', '选择岗位 JSON 文件');
  label.htmlFor = 'file';
  const file = el('input');
  file.id = 'file';
  file.type = 'file';
  file.accept = '.json,application/json';
  const submit = button('导入到本地账本', async () => {
    if (!file.files.length) throw Error('请先选择文件');
    if (file.files[0].size > 2 * 1024 * 1024) throw Error('单次导入上限 2 MB');
    const jobs = JSON.parse(await file.files[0].text());
    reset();
    await update('import', { jobs }, '岗位数据已合并，可重新评分');
  }, 'primary');
  const batch = el('details');
  batch.append(el('summary', '批量导入 JSON'), label, file, el('p', '使用含 platform、job_key 的岗位数组。历史事件请使用 CLI 导入。'), submit);
  modal('导入岗位', el('small', '平台和岗位 ID 相同时，会合并非空字段。'), form, batch);
}

function preferences() {
  modal('求职偏好', $('#preferences').content.cloneNode(true));
  const form = $('#preferences-form');
  const split = value => value.split(/[,，、]/).map(s => s.trim()).filter(Boolean);
  const config = data.profile;
  const version = data.version;
  for (const [key, value] of Object.entries(config)) {
    if (key === 'directions') {
      $('#directions').value = Object.entries(value).map(([dir, words]) => dir + '：' + words.join('，')).join('\n');
    } else document.getElementById(key).value = Array.isArray(value) ? value.join('，') : value ?? '';
  }
  form.onsubmit = event => {
    event.preventDefault();
    execute(async () => {
      const profile = {};
      for (const field of ['cities', 'exclude']) profile[field] = split($('#' + field).value);
      for (const field of ['years', 'threshold', 'minMonthlyK', 'graduationYear']) {
        const input = $('#' + field);
        profile[field] = input.value === '' ? null : input.valueAsNumber;
      }
      profile.freshGraduate = $('#freshGraduate').value ? $('#freshGraduate').value === 'true' : null;
      profile.education = $('#education').value || null;
      profile.directions = Object.create(null);
      for (const line of $('#directions').value.split('\n').filter(line => line.trim())) {
        const index = line.search(/[:：]/);
        const name = line.slice(0, index).trim();
        if (index < 1 || !name || profile.directions[name]) throw Error('请核对方向格式和重复的方向名称');
        profile.directions[name] = split(line.slice(index + 1));
      }
      await update('settings', { version, profile }, '偏好已保存，请重新评分');
    }, event.submitter);
  };
}

$('#settings').onclick = preferences;
$('#health').onclick = () => execute(async () => {
  const result = await api('doctor');
  modal('环境自检', ...result.checks.map(item => {
    const row = group(el('strong', platforms[item.name] || item.name), el('span', item.detail, item.status));
    row.className = 'check';
    return row;
  }));
});
for (const link of document.querySelectorAll('nav a')) link.onclick = () => {
  reset();
  if (link.hash === location.hash && data) render();
};
window.onhashchange = () => {
  if (page() === 'jobs' && !Object.hasOwn(verdicts, filters.status)) reset();
  if (page() === 'records' && Object.hasOwn(verdicts, filters.status)) reset();
  if (data) render();
};
execute(() => update('state'));

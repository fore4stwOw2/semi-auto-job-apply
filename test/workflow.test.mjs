import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openLedger, importRows, record, history, getJob, saveJob, resolveAttempt, setResumeVersion } from '../scripts/lib/ledger.mjs';
import { checkStop, reserve } from '../scripts/lib/guard.mjs';
import { ingest, queue, review, classify, syncSnapshot } from '../scripts/lib/inbox.mjs';
import { report, followups } from '../scripts/lib/report.mjs';
import { demoProfile } from '../scripts/lib/demo.mjs';
import { draft, localRank, rank, validateScores } from '../scripts/lib/matching.mjs';
import { bossUrl } from '../scripts/lib/search.mjs';
import { assess } from '../scripts/lib/matching.mjs';
import { mergeJobKey, findJob } from '../scripts/lib/ledger.mjs';
import { matchesHost, expression } from '../scripts/lib/browser.mjs';
import { panel } from '../scripts/lib/chat.mjs';
import { detail } from '../scripts/lib/apply.mjs';

const defaults = { ...demoProfile, cities: ['深圳', '上海'] };
const sample = { platform: 'boss', job_key: 'job_1', title: '模型评测', jd: '评测集维护', salary: '-K' };
const bound = { ...sample, thread: 't', recruiter: 'r' };
const hour = 3600000;

function setup(t) {
  const dir = mkdtempSync(join(tmpdir(), 'job-test-'));
  const db = openLedger(dir);
  t.after(() => { db.close(); rmSync(dir, { recursive: true, force: true }); });
  return { db, dir };
}

test('import rollback, stable identity and retained history after search', t => {
  const { db } = setup(t);
  assert.throws(() => importRows(db, [sample, { ...sample, platform: 'x' }]));
  assert.equal(db.prepare('SELECT count(*) n FROM applications').get().n, 0);
  const row = { ...bound, events: [{ kind: 'delivered', at: 1000 }] };
  const [id] = importRows(db, [row]);
  assert.deepEqual(importRows(db, [row, sample]), [id, id]);
  assert.equal(history(db, id).length, 1);
  assert.equal(getJob(db, id).thread, 't');
  assert.throws(() => importRows(db, [{ ...bound, job_key: 'other' }]));
  assert.throws(() => importRows(db, [{ ...bound, recruiter: 'other' }]));
  assert.notEqual(saveJob(db, { ...sample, platform: 'liepin' }).id, id);
  assert.throws(() => reserve(db, id, 'delivered'), /重复/);
});

test('separate processes see pending clicks, failed retries respect cooldown and confirmation is final', t => {
  const { db, dir } = setup(t);
  const db2 = openLedger(dir);
  t.after(() => db2.close());
  const [id] = importRows(db, [sample]);
  const now = Date.now();
  const attempt = reserve(db, id, 'delivered', '', now - 61000);
  assert.throws(() => reserve(db2, id, 'delivered'), /待核实/);
  resolveAttempt(db2, attempt, 'failed');
  assert.throws(() => reserve(db, id, 'delivered', '', now - 2000), /60/);
  const retry = reserve(db, id, 'delivered');
  resolveAttempt(db, retry, 'confirmed');
  assert.throws(() => reserve(db2, id, 'delivered'), /重复/);
  assert.throws(() => resolveAttempt(db2, retry, 'failed'));
});

test('preloaded duplicate positions block pending and confirmed attempts across processes', t => {
  const { db, dir } = setup(t);
  const other = openLedger(dir);
  t.after(() => other.close());
  const row = { ...sample, company: '示例公司', city: '深圳' };
  const [a, b, c] = importRows(db, [row, { ...row, job_key: 'copy' }, { ...row, job_key: 'elsewhere', city: '上海' }]);
  const attempt = reserve(db, a, 'delivered', '', Date.now() - 61000);
  assert.throws(() => reserve(other, b, 'delivered'), /重复/);
  resolveAttempt(db, attempt, 'confirmed');
  assert.throws(() => reserve(other, b, 'delivered'), /重复/);
  assert.ok(reserve(other, c, 'delivered'));
});

test('one conflicting session cannot roll back other messages or approve an interview', t => {
  const { db } = setup(t);
  const job = { ...bound, company: '示例公司', events: [{ kind: 'delivered', at: 1 }] };
  importRows(db, [job, { ...job, company: '另一个公司', job_key: 'second', thread: 'other', recruiter: 'other' }]);
  const message = { ...bound, direction: 'in', message_id: 'm', body: '方便安排面试吗？', needs_confirmation: false };
  const bad = { ...message, job_key: 'second', recruiter: 'other', message_id: 'bad' };
  const sync = () => syncSnapshot(db, { sessions: [message, bad] });
  assert.equal(sync().added.length, 1);
  assert.equal(sync().unbound, 1);
  assert.equal(queue(db)[0].needs_confirmation, 1);
  assert.equal(db.prepare('SELECT count(*) n FROM review_queue').get().n, 1);
  assert.equal(report(db).boss.interview, 0);
  review(db, queue(db)[0].id, 'interview');
  sync();
  assert.equal(report(db).boss.interview, 1);
});

test('opening a Liepin composer only counts after a confirmed outbound intro', t => {
  const { db } = setup(t);
  const row = { ...sample, platform: 'liepin' };
  const [id] = importRows(db, [row]);
  resolveAttempt(db, reserve(db, id, 'opened'), 'confirmed');
  assert.deepEqual(report(db), {});
  saveJob(db, { ...row, thread: 't', recruiter: 'r' });
  resolveAttempt(db, reserve(db, id, 'intro', 'hello'), 'confirmed');
  assert.equal(report(db).liepin.delivered, 1);
  assert.throws(() => reserve(db, id, 'sent', 'hello'), /相同消息/);
});

test('STOP persists across calls and expires next local day', t => {
  const { dir } = setup(t);
  const now = new Date(2026, 0, 1, 23).getTime();
  assert.throws(() => checkStop('安全验证', dir, now), /暂停/);
  assert.throws(() => checkStop(null, dir, now), /暂停/);
  checkStop(null, dir, now + 2 * hour);
});

test('inbox distinguishes direction, handles read updates, deduplicates and counts stages once', t => {
  const { db } = setup(t);
  const [id] = importRows(db, [bound]);
  record(db, id, 'delivered', 1);
  assert.equal(setResumeVersion(db, id, '评测版').resume_version, '评测版');
  const outgoing = { ...bound, direction: 'out', body: '不合适', message_id: '1' };
  const incoming = { ...bound, direction: 'in', body: '请发一下简历', message_id: '2' };
  ingest(db, [outgoing]);
  ingest(db, [{ ...outgoing, status: 'read' }, incoming, incoming, { ...incoming, message_id: '3' }]);
  assert.equal(queue(db).length, 2);
  const ownMessage = db.prepare(`SELECT id FROM messages WHERE direction='out'`).get();
  review(db, ownMessage.id, 'read');
  assert.equal(report(db).boss.read, 1);
  assert.equal(followups(db, Date.now()+100*hour).length, 0);
  assert.equal(report(db).boss.resume_requested, 0);
  review(db, 2, 'resume_requested');
  assert.equal(report(db).boss.resume_requested, 1);
  assert.equal(report(db).boss.replyRate, 1);
  assert.equal(report(db).boss.rejected, 0);
  assert.equal(classify('不用发简历了'), 'review');
  assert.throws(() => ingest(db, [{ ...incoming, job_key: 'wrong' }]));
  assert.equal(history(db, id).length, 4);
});

test('followup is due after 48h, one per recruiter, suppressed after any response', t => {
  const { db } = setup(t);
  const [a,b] = importRows(db, [bound, { ...bound, thread: 't2', job_key: 'j2' }]);
  for (const id of [a,b]) {
    record(db, id, 'delivered', 1);
    record(db, id, 'read', 2);
  }
  assert.equal(followups(db, 48 * hour).length, 0);
  assert.equal(followups(db, 48 * hour + 2).length, 1);
  record(db, a, 'replied', 3);
  assert.equal(followups(db)[0].id, b);
  record(db, b, 'followup', 4);
  assert.equal(followups(db).length, 0);
});

test('explainable scoring, label validation and fact-based drafts', t => {
  const { db } = setup(t);
  const [id] = importRows(db, [bound]);
  const [result] = rank(db, { ...defaults, minMonthlyK: 20 });
  assert.equal(result.verdict, 'review');
  assert.ok(result.gaps.includes('薪资待确认'));
  assert.equal(validateScores(db, [{ id, suitable: true }]).missRate, 1);
  saveJob(db, { ...sample, jd: '要求3-5年经验' });
  assert.equal(getJob(db, id).score, null);
  assert.equal(assess({ ...getJob(db, id), jd: '要求3-5年经验' }, defaults).verdict, 'skip');
  const [msg] = ingest(db, [{ ...bound, body: '什么时候到岗？', direction: 'in' }]);
  assert.throws(() => draft(db, defaults, msg.id), /答案/);
  const qa = [{ keywords: ['到岗'], answer: '可以协商。', source: '个人确认', avoid: [] }];
  assert.equal(draft(db, { qa }, msg.id).draft, '您好，可以协商。');
});

test('legacy ledger upgrade preserves gated positions, exact reads and approximate review times across reopen', t => {
  const dir = mkdtempSync(join(tmpdir(), 'job-upgrade-'));
  let db = openLedger(dir);
  t.after(() => { db.close(); rmSync(dir, { recursive: true, force: true }); });
  const [id] = importRows(db, [{ ...bound, events: [{ kind: 'delivered', at: 1 }] }]);
  const legacy = { minYears: 3, education: '硕士', monthlyK: 10, city: '深圳', campusOnly: false };
  db.prepare('UPDATE applications SET requirements=?, assessment=? WHERE id=?')
    .run(JSON.stringify(legacy), JSON.stringify({ requirements: legacy }), id);
  ingest(db, [{ ...bound, direction: 'out', body: '您好', at: 10, message_id: 'old' }]);
  db.prepare('UPDATE messages SET read_at=20 WHERE id=1').run();
  record(db, id, 'read', 20, 'review-read:1');
  record(db, id, 'read', 12, 'message:2');
  db.exec('ALTER TABLE applications DROP COLUMN card_requirements; ALTER TABLE messages DROP COLUMN read_observed_at');
  db.close();
  for (let i = 0; i < 2; i++) {
    db = openLedger(dir);
    assert.deepEqual(history(db, id).map(row => row.precision), ['exact', 'exact', 'inferred']);
    assert.equal(db.prepare('SELECT read_observed_at FROM messages').get().read_observed_at, 20);
    assert.equal(db.prepare('SELECT read_at FROM messages').get().read_at, null);
    assert.deepEqual(followups(db), []);
    const job = saveJob(db, { ...sample, salary: '15-20K', city: '上海', jd: '维护评测集和数据标注' });
    const result = assess(job, defaults);
    assert.deepEqual(result.reasons, ['经验要求 3 年', '学历要求 硕士']);
    assert.equal(result.requirements.monthlyK, 15);
    assert.equal(result.requirements.city, '上海');
    if (i === 0) db.close();
  }
});

test('manual read confirmation is approximate until a timestamp arrives, including after late binding', t => {
  const { db } = setup(t);
  const [id] = importRows(db, [{ ...sample, events: [{ kind: 'delivered', at: 1 }] }]);
  const sent = { ...bound, message_id: 'out', direction: 'out', at: 2, status: '已读', body: '您好' };
  ingest(db, [sent]);
  review(db, 1, 'read');
  saveJob(db, bound);
  ingest(db, [sent]);
  assert.equal(history(db, id).at(-1).precision, 'inferred');
  assert.equal(report(db).boss.read, 1);
  assert.deepEqual(followups(db, Date.now() + 50 * hour), []);
  ingest(db, [{ ...sent, read_at: 100 }]);
  assert.equal(history(db, id).length, 2);
  assert.equal(history(db, id).at(-1).precision, 'exact');
  assert.equal(followups(db, 48 * hour + 100).length, 1);
});

test('report counts only confirmed delivery cohorts and responses after delivery', t => {
  const { db } = setup(t);
  const [id] = importRows(db, [{ ...sample, events: [
    { kind: 'delivered', at: 1, needs_confirmation: true }, { kind: 'replied', at: 2 },
  ] }]);
  assert.deepEqual(report(db), {});
  record(db, id, 'delivered', 3);
  assert.equal(report(db).boss.replyRate, 0);
  assert.equal(report(db).boss.interviewRate, 0);
});

test('JD refresh preserves card and manual requirements without caching derived facts', t => {
  const { db } = setup(t);
  const row = { platform: 'boss', job_key: 'refresh', title: '评测工程师', city: '深圳' };
  const job = saveJob(db, { ...row, card_requirements: { minYears: 3, education: '硕士' } });
  rank(db, defaults);
  saveJob(db, { ...row, jd: '维护评测集和数据标注', salary: '15-20K' });
  assert.deepEqual(rank(db, defaults)[0].reasons, ['经验要求 3 年', '学历要求 硕士']);
  saveJob(db, { ...row, requirements: { minYears: 1, education: '本科' } });
  saveJob(db, { ...row, card_requirements: {}, salary: '20-30K' });
  const [result] = rank(db, defaults);
  assert.equal(result.verdict, 'recommend');
  assert.equal(result.requirements.monthlyK, 20);
  assert.deepEqual(JSON.parse(getJob(db, job.id).requirements), { minYears: 1, education: '本科' });
  const key = { ...row, job_key: 'second', title: '模型评测' };
  saveJob(db, { ...key, jd: '3年以上经验，负责数据标注' });
  rank(db, defaults);
  const refreshed = saveJob(db, { ...key, jd: '负责数据标注' });
  assert.equal(assess(refreshed, defaults).requirements.minYears, null);
});

test('experience ranges, negation, missing city and overlapping keywords', () => {
  const job = { title: '模型评测', city: '深圳', jd: '负责数据标注' };
  assert.equal(assess({ ...job, jd: '无需3年以上经验，负责数据标注' }, defaults).verdict, 'recommend');
  assert.equal(assess({ ...job, jd: '需3-5年，负责数据标注' }, defaults).verdict, 'skip');
  assert.equal(assess({ ...job, city: null }, defaults).verdict, 'review');
  const single = assess({ ...job, title: '评测集维护', jd: '建设评测集' }, defaults);
  assert.deepEqual(single.fit, ['评测集']);
  assert.equal(single.verdict, 'review');
});

test('late binding links old replies and review corrects only that message', t => {
  const { db } = setup(t);
  const [id] = importRows(db, [sample]);
  record(db, id, 'delivered', 1);
  const [msg] = ingest(db, [{ ...bound, direction: 'in', body: '不合适吗？' }]);
  assert.equal(report(db).boss.replied, 0);
  assert.equal(getJob(db, id).thread, null);
  importRows(db, [bound]);
  assert.equal(report(db).boss.rejected, 0);
  review(db, msg.id, 'rejected');
  assert.equal(report(db).boss.rejected, 1);
  review(db, msg.id, 'question');
  assert.equal(report(db).boss.rejected, 0);
  assert.equal(report(db).boss.replied, 1);
  review(db, msg.id, 'ignore');
  assert.equal(report(db).boss.replied, 0);
  assert.equal(report(db).boss.delivered, 1);
});

test('local model excludes hard skips, validates output and leaves earlier scores intact on errors', async t => {
  const { db } = setup(t);
  const [id] = importRows(db, [sample, { ...sample, job_key: 'other', jd: '仅限应届' }]);
  const profile = { ...defaults, experience: '模拟项目' };
  let calls = 0;
  const request = async (url, options) => {
    assert.equal(url, 'http://127.0.0.1:11434/api/generate');
    assert.equal(options.redirect, 'error');
    calls++;
    const data = { score: calls === 1 ? 85 : 110, direction: '评测', fit_points: ['匹配'], gaps: [] };
    return { ok: true, json: async () => ({ response: JSON.stringify(data) }) };
  };
  await localRank(db, profile, 'test', request);
  assert.equal(calls, 1);
  await assert.rejects(localRank(db, profile, 'test', request), /分数/);
  assert.equal(getJob(db, id).score, 85);
});

test('send rechecks recruiter, exact content, direction and receipt status', () => {
  let clicks = 0;
  const header = { dataset: { threadId: 't', recruiterId: 'r', jobId: 'job_1' }, querySelector: () => null, innerText: '模型评测 示例公司' };
  const button = { innerText: '发送', matches: () => false, click: () => clicks++ };
  const input = { value: '完整介绍' };
  const log = { dataset: {} };
  const root = { dataset: {} };
  const rows = [];
  const helpers = {
    one(selector) {
      if (selector.includes('header')) return header;
      if (selector.includes('record')) return log;
      if (selector.includes('textarea')) return input;
    },
    all(selector) {
      if (selector.includes('message-id')) return rows;
      if (selector.includes('btn-send')) return [button];
      return [root];
    },
    text: node => node?.innerText || '',
    identity: node => node.dataset.jobId,
  };
  const invoke = step => panel({ platform: 'boss', step, job: bound, message: '完整介绍' }, helpers);
  assert.equal(invoke('ready'), true);
  header.dataset.recruiterId = 'other';
  assert.throws(() => invoke('send'), /不一致/);
  assert.equal(clicks, 0);
  header.dataset.recruiterId = 'r';
  assert.equal(invoke('send'), true);
  assert.equal(clicks, 1);
  const message = { dataset: { status: 'sent' }, innerText: '完整介绍', querySelector: () => null,
    parentElement: { closest: () => null }, matches: selector => selector.includes('item-friend') };
  rows.push(message);
  assert.equal(invoke('receipt'), false);
  message.matches = selector => selector.includes('item-myself');
  message.dataset.status = 'sending';
  assert.equal(invoke('receipt'), false);
  message.dataset.status = 'sent';
  message.innerText += '其他内容';
  assert.equal(invoke('receipt'), false);
  message.innerText = input.value;
  assert.equal(invoke('receipt'), true);
  assert.throws(() => invoke('send'), /相同消息/);
  assert.equal(clicks, 1);
});

test('browser tasks serialize without dependencies and use exact hosts and job paths', () => {
  assert.equal(matchesHost('https://zhipin.com.example.com', 'zhipin.com'), false);
  assert.throws(() => bossUrl('//example.com/job_detail/a.html'));
  assert.equal(bossUrl('/job_detail/a-b.html?ref=x').key, 'a-b');
  for (const task of [panel, detail]) {
    const run = new Function('document', 'location', 'return ' + expression('boss', task, {}));
    assert.equal(run({ body: { innerText: '安全验证' } }, {}).stop, '安全验证');
  }
});

test('BOSS detail recognizes the startchat status span as delivery receipt', () => {
  const previous = { document: globalThis.document, location: globalThis.location };
  globalThis.document = {};
  globalThis.location = { pathname: '/job_detail/job_1.html' };
  try {
    const helpers = {
      all(selector) {
        if (selector.startsWith('.job-banner')) return [{ innerText: '模型评测 示例公司' }];
        if (selector.includes('.status.success')) return [{ innerText: '已发送' }];
        return [];
      },
      one: () => null,
      text: node => node?.innerText || '',
      identity: () => 'job_1',
    };
    assert.equal(detail({ platform: 'boss', key: 'job_1', title: '模型评测', company: '示例公司', step: 'receipt' }, helpers), true);
  } finally {
    globalThis.document = previous.document;
    globalThis.location = previous.location;
  }
});

test('history aliases merge atomically and retain events', t => {
  const { db } = setup(t);
  const [id] = importRows(db, [{ ...bound, job_key: 'history_demo', events: [{ kind: 'delivered', at: 1 }] }]);
  const merged = mergeJobKey(db, 'boss', getJob(db, id), 'real_demo', 'fixture');
  assert.equal(merged.job_key, 'real_demo');
  assert.equal(findJob(db, 'boss', 'history_demo').id, id);
  assert.equal(history(db, id).length, 1);
  assert.throws(() => mergeJobKey(db, 'boss', merged, 'other'));
});

test('classification requires human confirmation for high impact and handles negation', () => {
  assert.equal(classify('先别发简历，我们安排面试'), 'interview');
  assert.equal(classify('不是不合适，想安排电话沟通'), 'interview');
  assert.equal(classify('简历没有通过筛选'), 'rejected');
  assert.equal(classify('不用发简历了'), 'review');
});

test('JD gates handle negation and avoid one-word recommendations', () => {
  const profile = { ...defaults, years: 1, minMonthlyK: 10 };
  const base = { city: '深圳', salary: '15-20K' };
  const matrix = { ...profile, threshold: 40 };
  assert.equal(assess({ ...base, title: '模型评测', jd: '模型评测与评测集建设', salary: '8-9K' }, matrix).verdict, 'skip');
  assert.equal(assess({ ...base, title: '模型评测', jd: '模型评测与评测集建设', salary: '10-15K' }, matrix).verdict, 'recommend');
  assert.equal(assess({ ...base, title: '模型评测', jd: '模型评测与评测集建设', salary: '薪资面议' }, matrix).verdict, 'review');
  assert.equal(assess({ ...base, title: 'AI售前', jd: '2027届毕业生，API 产品经理' }, profile).verdict, 'skip');
  assert.equal(assess({ ...base, title: 'AI售前', jd: '本岗位非外包驻场，接受社会招聘' }, profile).verdict, 'review');
  assert.equal(assess({ ...base, title: 'API 产品经理', jd: '负责 API 产品需求' }, profile).verdict, 'review');
  assert.equal(assess({ ...base, title: 'AI售前', jd: '外包，需驻场' }, profile).verdict, 'skip');
});

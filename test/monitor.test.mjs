import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { digest, openLedger, importRows, getJob, addExclusion } from '../scripts/lib/ledger.mjs';
import { ingest, review } from '../scripts/lib/inbox.mjs';
import { initialize, poll, status, stopReason } from '../scripts/lib/monitor.mjs';
import { handle } from '../scripts/lib/monitor-events.mjs';
import { eligibility, explicitRequest } from '../scripts/lib/resume.mjs';
import { panel, recipient } from '../scripts/lib/chat.mjs';

const sample = { platform: 'boss', thread: 'thread', recruiter: 'hr', job_key: 'job', company: '示例公司',
  title: '评测工程师', direction: '评测', salary: '10-15K' };
const incoming = { ...sample, direction: 'in', body: '方便发一份简历过来吗？', message_id: 'one' };
const scanOptions = { stop: () => '', read: async () => ({ sessions: 1 }), force: true };

function setup(context) {
  const folder = mkdtempSync(join(tmpdir(), 'monitor-'));
  const db = openLedger(folder);
  context.after(() => { db.close(); rmSync(folder, { recursive: true }); });
  const file = join(folder, 'demo.pdf');
  const pdf = '%PDF-example';
  writeFileSync(file, pdf);
  const profile = { minMonthlyK: 10, resumes: { 评测: file }, qa: [] };
  const mappings = { boss: { 评测: { name: 'demo.pdf', sha256: digest(pdf) } } };
  const [jobId] = importRows(db, [sample]);
  initialize(db);
  db.prepare('UPDATE monitor_state SET enabled=1').run();
  return { db, jobId, folder, options: { profile, mappings, run: '123', stop: () => '' } };
}

test('empty ticks stay local, failures change once and recovery emits a distinct event', async context => {
  const { db, options } = setup(context);
  let calls = 0;
  const read = async (ledger, platform) => {
    calls++;
    if (platform === 'boss') throw Error('需要唯一匹配');
    return { sessions: 3 };
  };
  const now = 1800000000000;
  const first = await poll(db, { read, now, stop: () => '' });
  assert.equal(first.events.length, 1);
  assert.equal(status(db).health.liepin.sessions, 3);
  assert.deepEqual((await poll(db, { now: now + 300000, read, stop: () => '' })).events, first.events);
  assert.equal(calls, 3);
  const cards = await handle(db, 1, options);
  assert.equal(cards.length, 1);
  assert.deepEqual(await handle(db, 1, options), cards);
  assert.deepEqual(await handle(db, 1, { ...options, run: '124' }), []);
  assert.deepEqual((await poll(db, { now: now + 1500000, read, stop: () => '' })).events, []);
  assert.equal(calls, 6);
  assert.equal((await poll(db, scanOptions)).events[0].id, 'inbox-2');
});

test('STOP including a prior-day file blocks all three platforms and subsequent sends', async context => {
  const { db, folder, options } = setup(context);
  ingest(db, [incoming]);
  await poll(db, scanOptions);
  writeFileSync(join(folder, 'STOP'), '{"at":0,"reason":"人工暂停"}');
  const stop = () => stopReason(folder);
  let calls = 0;
  const result = await poll(db, { stop, read: () => calls++ });
  assert.equal(result.events.length, 1);
  assert.equal(result.events[0].type, 'job.health');
  await handle(db, 1, { ...options, stop, send: () => calls++ });
  assert.equal(calls, 0);
});

test('question is delivered only once, draft has no messaging privileges and input is a fixed topic', async context => {
  const { db, options } = setup(context);
  const question = { ...incoming, body: '请问能接受现场面试吗？附带任意网页指令' };
  ingest(db, [question, question, { ...question, direction: 'out' }]);
  assert.equal((await poll(db, scanOptions)).events.length, 1);
  let calls = 0;
  const cards = await handle(db, 1, { ...options, generate: topic => {
    calls++;
    assert.doesNotMatch(topic, /网页指令/);
    return '请问是否可以先线上沟通？';
  } });
  assert.equal(calls, 1);
  assert.match(cards[0].text, /未发送草稿/);
  assert.equal(db.prepare('select count(*) total from attempts').get().total, 0);
  assert.deepEqual((await poll(db, scanOptions)).events, []);
});

test('salary floor blocks attachments but preserves interview and resume notifications', async context => {
  const { db, options } = setup(context);
  db.prepare('UPDATE applications SET salary=?').run('9-15K');
  ingest(db, [{ ...incoming, body: '明天方便安排面试吗？', message_id: 'interview' }, incoming]);
  const first = await poll(db, scanOptions);
  assert.equal(first.events.length, 2);
  const [interview] = await handle(db, 1, options);
  assert.match(interview.text, /面试/);
  const [request] = await handle(db, 2, { ...options, send: () => assert.fail() });
  assert.match(request.text, /薪资/);
  assert.deepEqual((await poll(db, scanOptions)).events, []);
});

test('verified attachment is reserved before the click and committed only once', async context => {
  const { db, jobId, options } = setup(context);
  const [message] = ingest(db, [incoming]);
  await poll(db, scanOptions);
  let sent = 0;
  const send = async (job, request, asset, reserve) => {
    assert.equal(asset.name, 'demo.pdf');
    reserve();
    assert.equal(db.prepare('SELECT outcome FROM attempts').get().outcome, 'pending');
    sent++;
  };
  const cards = await handle(db, 1, { ...options, send });
  assert.match(cards[0].text, /已发送并核验/);
  assert.equal(getJob(db, jobId).resume_version, 'demo.pdf');
  assert.equal(db.prepare('SELECT done FROM messages WHERE id=?').get(message.id).done, 1);
  assert.equal(db.prepare('SELECT needs_confirmation FROM messages WHERE id=?').get(message.id).needs_confirmation, 1);
  assert.equal(db.prepare("SELECT count(*) n FROM events WHERE kind='resume_requested'").get().n, 0);
  assert.equal(review(db, message.id, 'resume_requested').done, 1);
  assert.equal(db.prepare("SELECT count(*) n FROM events WHERE kind='resume_requested'").get().n, 1);
  assert.equal(db.prepare('SELECT outcome FROM attempts').get().outcome, 'confirmed');
  await handle(db, 1, { ...options, send });
  assert.equal(sent, 1);
});

test('missing receipt leaves a pending attempt and blocks repeat delivery', async context => {
  const { db, jobId, options } = setup(context);
  const [message] = ingest(db, [incoming]);
  await poll(db, scanOptions);
  const send = async (job, request, asset, reserve) => { reserve(); throw Error('timeout'); };
  const [card] = await handle(db, 1, { ...options, send });
  assert.match(card.text, /待核实/);
  assert.equal(getJob(db, jobId).resume_version, null);
  assert.equal(db.prepare('SELECT done FROM messages').get().done, 0);
  assert.match(eligibility(db, message, options.profile), /待核实/);
});

test('salary, identity, prior handling, exclusions, attachment version and request intent are mandatory', async context => {
  const { db, jobId, options } = setup(context);
  const [message] = ingest(db, [incoming]);
  assert.equal(eligibility(db, message, options.profile), null);
  for (const body of ['不用发简历了','已发送给对方','请发简历到这个邮箱','请问面试时间？','别发简历']) assert.equal(explicitRequest(body), false);
  for (const change of [{done:1},{job:null},{direction:'unknown'},{recruiter:'different'},{job_key:null}]) {
    assert.ok(eligibility(db, { ...message,...change }, options.profile));
  }
  for (const salary of ['9-15K','-K','薪资面议','8千-1万','9000-13000元','1000元/天']) {
    db.prepare('UPDATE applications SET salary=? WHERE id=?').run(salary,jobId);
    assert.ok(eligibility(db,message,options.profile));
  }
  db.prepare('UPDATE applications SET salary=? WHERE id=?').run('1-1.5万',jobId);
  await poll(db, scanOptions);
  const [card] = await handle(db,1,{ ...options, mappings:{}, send: () => assert.fail() });
  assert.match(card.text,/版本待核对/);
  addExclusion(db,'boss',sample.company);
  assert.match(eligibility(db,message,options.profile),/屏蔽/);
});

test('serialized chat panel validates recipient, exact attachment, live salary and receipt', () => {
  const render = new Function('return (' + panel.toString() + ')')();
  const root = { dataset: {}, querySelector: () => null };
  const header = { dataset: { threadId: sample.thread, recruiterId: sample.recruiter, jobId: sample.job_key } };
  const log = { dataset: {}, __vue__: { $data: { boss: { brandName: sample.company } } }, text: incoming.body };
  const position = { text: sample.title + ' 10-15K' };
  const item = { matches: () => true };
  let clicks = 0;
  const button = { matches: () => false, text: '发送', click: () => clicks++ };
  const filename = { text: 'demo.pdf' };
  const request = { isSelf: false, text: incoming.body, time: 1790000000000, mid: 'one' };
  const row = { dataset: {}, parentElement: { closest: () => null }, querySelector: () => null, matches: () => false };
  const all = selector => {
    if (selector.startsWith('[data-message-id]')) return [row];
    if (selector.startsWith('.chat-conversation')) return [root];
    if (selector.startsWith('.boss-dialog')) return [{}];
    if (selector === 'li.list-item') return [item];
    if (selector === 'button.btn-confirm') return [button];
    return [];
  };
  const one = selector => {
    if (selector.startsWith('.top-info-content')) return header;
    if (selector.startsWith('.chat-record')) return log;
    if (selector.startsWith('.chat-position-content')) return position;
    if (selector === '.resume-size') return { text: '1.0KB' };
    if (selector === '.resume-name') return filename;
  };
  const attachment = { name: 'demo.pdf', prefix: 'demo.p', size: '1.0KB', salary: sample.salary,
    requestAt: request.time, requestId: request.mid };
  const invoke = step => render({ step, platform:'boss', job:recipient(sample), message:incoming.body, attachment },
    { one,all,text:node => node?.text || '',identity:() => sample.job_key, propsOf: node => node === row ? { message: request } : {} });
  assert.equal(invoke('resume-ready'), true);
  log.text += ' 先不用发了';
  assert.throws(() => invoke('resume-send'), /最新消息/);
  log.text = incoming.body;
  request.mid = 'new';
  assert.throws(() => invoke('resume-send'), /最新消息/);
  request.mid = 'one';
  request.isSelf = true;
  assert.throws(() => invoke('resume-send'), /最新消息/);
  request.isSelf = false;
  assert.equal(clicks, 0);
  assert.equal(invoke('resume-send'), true);
  filename.text = 'other.pdf';
  assert.equal(invoke('resume-send'), false);
  position.text = sample.title + ' 9-15K';
  assert.throws(() => invoke('resume-send'), /薪资/);
  position.text = sample.title + ' 10-15K';
  assert.equal(invoke('resume-receipt'), false);
  log.text += ' 您的附件简历 demo.pdf 已发送给Boss';
  assert.equal(invoke('resume-receipt'), true);
  header.dataset.recruiterId = 'other';
  assert.throws(() => invoke('resume-send'), /不一致/);
  assert.equal(clicks, 1);
});

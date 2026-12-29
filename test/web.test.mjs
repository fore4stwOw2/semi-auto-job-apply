import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { workbench } from '../scripts/web/server.mjs';
import { initProfile, readProfile } from '../scripts/lib/profile.mjs';
import { legacyArgs } from '../scripts/lib/legacy.mjs';
import { importRows, openLedger } from '../scripts/lib/ledger.mjs';

async function start(t, options) {
  const server = workbench(options);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const url = 'http://127.0.0.1:' + server.address().port;
  async function call(action, values = {}, origin = url) {
    const result = await fetch(url + '/api', {
      method: 'POST', headers: { origin, 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, ...values }),
    });
    const body = await result.json();
    if (!result.ok) throw Error(body.error);
    return body;
  }
  return { call, url };
}

test('workbench keeps remote actions out of HTTP and supports local inbox review', async t => {
  const { call, url } = await start(t, { demo: true });
  assert.equal((await fetch(url)).status, 200);
  assert.equal((await fetch(url + '/.job-data/profile.json')).status, 404);
  await assert.rejects(call('state', {}, 'https://example.com'), /本地/);
  await assert.rejects(call('send'), /不支持/);
  const before = await call('state');
  assert.ok(before.demo);
  const message = before.messages.find(m => m.category === 'interview');
  const identity = { id: message.id, previous: message.category, pending: message.needs_confirmation, done: message.done };
  await assert.rejects(call('done', identity), /核对/);
  const next = await call('review', { ...identity, category: 'interview' });
  assert.equal(next.report[message.platform].interview, before.report[message.platform].interview + 1);
  await assert.rejects(call('review', { ...identity, category: 'ignore' }), /已更新/);
  await call('done', { ...identity, pending: 0 });
  assert.equal((await call('state')).messages.length, before.messages.length - 1);
  assert.equal((await call('report', { dimension: 'platform', days: 1 })).boss, undefined);
});

test('web settings preserve private fields, import and preview use only local operations', async t => {
  const directory = mkdtempSync(join(tmpdir(), 'web-test-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  initProfile(directory, { experience: '私有经历', extra: 42 });
  const { call } = await start(t, { directory });
  const initial = await call('state');
  assert.equal(initial.profile.experience, undefined);
  const profile = { ...initial.profile, directions: { 财务: ['预算', '审计'] }, experience: '覆盖' };
  await call('settings', { version: initial.version, profile });
  assert.equal(readProfile(directory).experience, '私有经历');
  assert.equal(readProfile(directory).extra, 42);
  await assert.rejects(call('settings', { version: initial.version, profile }), /已变化/);
  const job = { platform: 'boss', job_key: 'demo', title: '预算', company: '示例公司', jd: '负责审计' };
  await call('import', { jobs: [job] });
  const result = await call('score');
  assert.equal(result.jobs[0].verdict, 'recommend');
  const plan = await call('preview', { id: 1, operation: 'apply', message: '您好' });
  assert.equal(plan.blocked, null);
  assert.deepEqual((await call('state')).jobs, result.jobs);
});

test('invalid assessment JSON and malformed fields only affect the corrupted rows', async t => {
  const directory = mkdtempSync(join(tmpdir(), 'web-assessment-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const db = openLedger(directory);
  const valid = { score: 60, verdict: 'recommend', fit: ['评测'], gaps: [], reasons: [] };
  try {
    const update = db.prepare("UPDATE applications SET assessment=?,score=60,verdict='recommend' WHERE id=?");
    for (const [index, raw] of ['{', 'null', '{"fit":1}', JSON.stringify(valid)].entries()) {
      const [id] = importRows(db, [{ platform: 'boss', job_key: 'job_' + index }]);
      update.run(raw, id);
    }
  } finally {
    db.close();
  }
  const { call } = await start(t, { directory });
  const { jobs } = await call('state');
  assert.equal(jobs.length, 4);
  for (const item of jobs.slice(0, 3)) {
    assert.equal(item.assessment, null);
    assert.equal(item.verdict, null);
    assert.equal(item.score, null);
  }
  assert.deepEqual(jobs[3].assessment, valid);
});

test('compatibility entries preserve platform argument order and greeting semantics', () => {
  const args = ['a', 'b', 'c'];
  assert.deepEqual(legacyArgs('boss_finish2', args), ['send-bound', 'boss', 'b', 'a', 'c']);
  assert.deepEqual(legacyArgs('zhilian_apply', args), ['greet', 'zhilian', ...args]);
  assert.deepEqual(legacyArgs('zhilian_apply2', args), ['apply', 'zhilian', ...args]);
  assert.deepEqual(legacyArgs('liepin_apply', args), ['apply', 'liepin', ...args]);
});

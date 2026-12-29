import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { doctor } from '../scripts/lib/doctor.mjs';
import { initProfile, readProfile, saveProfile } from '../scripts/lib/profile.mjs';
import { openLedger } from '../scripts/lib/ledger.mjs';
import { assess } from '../scripts/lib/matching.mjs';

function folder(t) {
  const directory = mkdtempSync(join(tmpdir(), 'jobs-ops-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  return directory;
}

test('doctor is read only and summarizes only exact platform hosts without page details', async t => {
  const directory = folder(t);
  const pages = async () => [
    { url: 'https://www.zhipin.com/secret' }, { url: 'https://zhipin.com.example.com' },
    { url: 'https://c.liepin.com/' }, { url: 'https://i.zhaopin.com/im' },
  ];
  assert.equal((await doctor({ directory, offline: true })).ok, false);
  assert.equal(existsSync(join(directory, 'ledger.db')), false);
  openLedger(directory).close();
  initProfile(directory);
  const result = await doctor({ directory, pages });
  assert.equal(result.ok, true);
  assert.equal(result.checks.slice(-3).every(row => row.status === 'ok'), true);
  assert.doesNotMatch(JSON.stringify(result), /secret/);
  writeFileSync(join(directory, 'profile.json'), '{');
  assert.equal((await doctor({ directory, pages })).ok, false);
});

test('profile template has no candidate history, invalid updates preserve old settings', t => {
  const directory = folder(t);
  initProfile(directory);
  const neutral = readProfile(directory);
  assert.equal(neutral.years, null);
  assert.deepEqual(neutral.cities, []);
  const prior = { directions: { 财务: ['预算', '审计'] }, custom: '保留' };
  writeFileSync(join(directory, 'profile.json'), JSON.stringify(prior));
  initProfile(directory);
  const profile = readProfile(directory);
  assert.equal(profile.custom, '保留');
  assert.equal(assess({ title: '预算', jd: '审计要求 2 年经验' }, profile).verdict, 'review');
  assert.throws(() => saveProfile(directory, { years: -1 }));
  assert.equal(readProfile(directory).custom, '保留');
});

test('dry-run uses the real guard without changing ledger bytes or requiring Chrome', t => {
  const cwd = folder(t);
  cpSync(new URL('../scripts/', import.meta.url), join(cwd, 'scripts'), { recursive: true });
  const run = (...args) => JSON.parse(execFileSync(process.execPath, ['scripts/jobs.mjs', ...args], { cwd, encoding: 'utf8' }));
  run('init');
  const jobs = ['boss', 'liepin', 'zhilian'].map(platform => ({
    platform, job_key: 'demo', keyword: '财务', title: '财务专员', company: '示例公司', resume_version: '通用版',
  }));
  writeFileSync(join(cwd, 'jobs.json'), JSON.stringify(jobs));
  writeFileSync(join(cwd, 'msg'), '您好');
  run('import', 'jobs.json');
  const file = join(cwd, '.job-data/ledger.db');
  const before = readFileSync(file);
  const result = run('apply', 'boss', '/job_detail/demo.html', '示例', 'msg', '--dry-run');
  assert.equal(result.message, '您好');
  assert.equal(result.resume.recorded, '通用版');
  assert.equal(result.blocked, null);
  assert.equal(run('dry-run', 'apply', 'liepin', '财务', '财务专员', '示例', '', 'msg').steps[0], '聊一聊');
  assert.equal(run('apply', 'zhilian', '财务', '财务专员', '示例', 'msg', '--dry-run').target.id, 3);
  assert.equal(run('dry-run', '1', 'msg').dryRun, true);
  assert.match(run('send', '1', 'msg', '--dry-run').blocked, /信息不完整/);
  assert.deepEqual(readFileSync(file), before);
  run('event', '1', 'delivered');
  assert.match(run('dry-run', '1', 'msg').blocked, /重复/);
});

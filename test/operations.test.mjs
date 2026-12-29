import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { doctor } from '../scripts/lib/doctor.mjs';
import { initProfile, readProfile, saveProfile } from '../scripts/lib/profile.mjs';
import { openLedger } from '../scripts/lib/ledger.mjs';
import { assess } from '../scripts/lib/matching.mjs';
import { legacyArgs } from '../scripts/lib/legacy.mjs';

function folder(t) {
  const directory = mkdtempSync(join(tmpdir(), 'jobs-ops-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  return directory;
}

test('every top-level script outside the CLI, monitor and CDP module is a registered compatibility entry', () => {
  const scripts = new URL('../scripts/', import.meta.url);
  for (const name of readdirSync(scripts)) {
    if (!/\.[cm]?js$/.test(name) || ['jobs.mjs', 'monitor.mjs', 'cdp_helpers.mjs'].includes(name)) continue;
    assert.equal(readFileSync(new URL(name, scripts), 'utf8').trim(),
      "import { runLegacy } from './lib/legacy.mjs';\n\nawait runLegacy(import.meta.url);", name);
    assert.ok(legacyArgs(name.slice(0, -4), []).length);
  }
});

// Exercise the real CLI, browser evaluator and ledger with an isolated fake tab.
function offlineCli(t, jobs = []) {
  const cwd = folder(t);
  cpSync(new URL('../scripts/', import.meta.url), join(cwd, 'scripts'), { recursive: true });
  writeFileSync(join(cwd, 'jobs.json'), JSON.stringify(jobs));
  writeFileSync(join(cwd, 'scripts/cdp_helpers.mjs'), `
    export const CDP_BASE = 'offline';
    export const sleep = () => { throw Error('未匹配到预期的模拟页面'); };
    const home = { liepin: 'https://www.liepin.com/', zhilian: 'https://www.zhaopin.com/' };
    let location = new URL(home[process.argv[3]] || 'https://www.zhipin.com/job_detail/example.html');
    export const listPages = () => [{ id: 'tab', url: location.href }];
    let clicked = false;
    let companyReads = 0;
    const visible = innerText => ({ innerText, getClientRects: () => [1] });
    const document = {
      readyState: 'complete', body: { innerText: '' },
      querySelectorAll(selector) {
        if (selector.startsWith('.empty-result')) return [visible('没有结果')];
        if (selector === '.job-banner h1') return [visible('测试职位')];
        if (process.env.COMPANY_BLOCK_ONLY) {
          if (selector === '.sider-company .company-info') return [visible('乙方科技\\n合作客户：甲方科技')];
          if (selector.startsWith('.sider-company')) return [];
        }
        if (selector === '.sider-company .company-info a') {
          companyReads++;
          const company = process.env.TEST_COMPANY || '示例公司';
          return [visible(process.env.CHANGE_COMPANY && companyReads >= 3 ? '示例公司分部' : company)];
        }
        if (selector.startsWith('a.btn-startchat')) return [{ ...visible('立即沟通'), matches: () => false, click: () => { clicked = true; } }];
        if (selector.includes('.status.success') && clicked) return [visible('已发送')];
        return [];
      },
    };
    export function connectPage() {
      return {
        send(method, { url }) { location = new URL(url); return {}; },
        evaluate(source) {
          return new Function('document', 'location', 'getComputedStyle', 'return ' + source)(document, location, () => ({}));
        },
        close() {},
      };
    }
  `);
  return (args, environment = {}) => execFileSync(process.execPath, ['scripts/jobs.mjs', ...args], {
    cwd, encoding: 'utf8', stdio: 'pipe',
    env: { ...process.env, CHANGE_COMPANY: '', COMPANY_BLOCK_ONLY: '', TEST_COMPANY: '', ...environment },
  });
}

test('search stdout is one complete JSON document', t => {
  const cli = offlineCli(t);
  for (const platform of ['boss', 'liepin', 'zhilian']) {
    assert.deepEqual(JSON.parse(cli(['search', platform, '测试职位'])), { n: 0, out: [] });
  }
});

test('BOSS greeting pins the company to the inspected job through the final click', t => {
  const cli = offlineCli(t);
  assert.throws(() => cli(['greet', 'boss', '/job_detail/example.html', '测试职位']), /公司关键词/);
  assert.deepEqual(JSON.parse(cli(['list'])), []);
  assert.throws(() => cli(['greet-current', 'example'], { CHANGE_COMPANY: '1' }), /公司已变化/);
  assert.equal(JSON.parse(cli(['show', '1'])).events.length, 0);
  const clean = offlineCli(t);
  assert.equal(JSON.parse(clean(['greet', 'boss'])).kind, 'delivered');
  assert.equal(JSON.parse(clean(['show', '1'])).company, '示例公司');
});

test('BOSS greeting cannot match a customer name in the company summary', t => {
  const cli = offlineCli(t);
  assert.throws(() => cli(['greet', 'boss', '/job_detail/example.html', '甲方科技'],
    { COMPANY_BLOCK_ONLY: '1' }), /未匹配到预期的模拟页面/);
  assert.deepEqual(JSON.parse(cli(['list'])), []);
});

test('BOSS greeting requires the recorded company even when deduplication treats names as similar', t => {
  const cli = offlineCli(t, [{ platform: 'boss', job_key: 'example', title: '测试职位', company: '示例科技有限公司' }]);
  cli(['import', 'jobs.json']);
  assert.throws(() => cli(['greet-current', 'example'], { TEST_COMPANY: '示例网络有限公司' }), /公司与岗位账本不符/);
  const job = JSON.parse(cli(['show', '1']));
  assert.equal(job.company, '示例科技有限公司');
  assert.deepEqual(job.events, []);
  assert.deepEqual(JSON.parse(cli(['pending'])).attempts, []);
});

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

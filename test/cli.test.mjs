import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';

test('a fresh CLI ledger supports monitoring and unambiguous resume updates', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'job-cli-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  cpSync(new URL('../scripts/', import.meta.url), join(cwd, 'scripts'), { recursive: true });
  function cli(script, ...args) {
    const result = spawnSync(process.execPath, ['scripts/' + script + '.mjs', ...args], { cwd, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    return result.stdout;
  }
  cli('jobs', 'init');
  assert.match(cli('monitor', 'status'), /enabled: false/);
  assert.match(cli('monitor', 'enable'), /enabled: true/);
  assert.match(cli('monitor', 'status'), /enabled: true/);
  assert.match(cli('monitor', 'disable'), /enabled: false/);
  writeFileSync(join(cwd, 'jobs.json'), JSON.stringify([
    { platform: 'boss', job_key: 'a', thread: 't1' },
    { platform: 'boss', job_key: 'b', thread: 't2' },
  ]));
  writeFileSync(join(cwd, 'messages.json'), JSON.stringify([
    { platform: 'boss', thread: 't2', body: '请发简历', direction: 'in' },
  ]));
  cli('jobs', 'import', 'jobs.json');
  cli('jobs', 'inbox', 'import', 'messages.json');
  cli('jobs', 'resume-version', '1', '评测版');
  const versions = () => JSON.parse(cli('jobs', 'list')).map(job => job.resume_version);
  assert.deepEqual(versions(), [null, '评测版']);
  cli('jobs', 'resume-version', '--job', '1', '产品版');
  assert.deepEqual(versions(), ['产品版', '评测版']);
});

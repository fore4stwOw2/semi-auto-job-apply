import { readFileSync } from 'node:fs';
import { initProfile, profilePath, readProfile as profile } from './profile.mjs';
import { doctor } from './doctor.mjs';
import { dryRun } from './preview.mjs';
import { addExclusion, addFingerprint, atomic, dataDir, getJob, history, importRows, mergeJobKey, openLedger, record, required, resolveAttempt, saveJob, setResumeVersion, latestStatus } from './ledger.mjs';
import { apply, readMessage, sendBound } from './apply.mjs';
import { withPage } from './browser.mjs';
import { chatPage, sendMessage } from './chat.mjs';
import { readJD, search } from './search.mjs';
import { ingest, scan, queue, review } from './inbox.mjs';
import { draft, localRank, rank, validateScores } from './matching.mjs';
import { followups, report } from './report.mjs';
import { demo } from './demo.mjs';

const json = path => JSON.parse(readFileSync(required(path, 'JSON 文件路径'), 'utf8'));

async function dispatch(db, [cmd, first, second, third, ...rest]) {
  switch (cmd) {
    case 'init':
      initProfile();
      return { dataDir, profileFile: profilePath(dataDir) };
    case 'list': return db.prepare('SELECT * FROM applications ORDER BY id').all()
      .map(job=>({...job,latest:latestStatus(db,job.id)}));
    case 'show': {
      const job = getJob(db, first);
      return { ...job, events: history(db, job.id) };
    }
    case 'import': return importRows(db, json(first));
    case 'fingerprint': return addFingerprint(db, first, second, readFileSync(required(third, '介绍语文件'), 'utf8'), rest[0] || 'intro');
    case 'resume-version': return atomic(db, () => {
      if (first === '--job') return setResumeVersion(db, second, third);
      const message = db.prepare('SELECT * FROM messages WHERE id=?').get(Number(first));
      if (!message?.job) throw Error('找不到已绑定岗位的消息，请核对消息 ID，按岗位补录请使用 --job');
      const job = getJob(db, message.job);
      if (job.platform !== message.platform || job.thread !== message.thread
          || (message.recruiter && job.recruiter !== message.recruiter)
          || (message.job_key && job.job_key !== message.job_key)) throw Error('消息与岗位绑定不符');
      return setResumeVersion(db, job.id, second);
    });
    case 'merge': {
      const old = getJob(db, first);
      return mergeJobKey(db, old.platform, old, second);
    }
    case 'exclude': {
      addExclusion(db, first, second, third, rest.join(' ') || undefined);
      return { excluded: true };
    }
    case 'review': {
      const row = db.prepare("SELECT * FROM review_queue WHERE id=? AND status='open'").get(Number(first));
      if (!row || !['duplicate_history','possible_reply','unbound_message','preview_without_id','session_job_mismatch','message_job_conflict','ambiguous_message_fingerprint'].includes(row.kind)) throw Error('未找到待复核记录');
      db.prepare("UPDATE review_queue SET status='done' WHERE id=?").run(row.id);
      return { reviewed: row.id, reason: row.kind, source: row.source };
    }
    case 'message-review': return review(db, first, second);
    case 'review-done': {
      const result = db.prepare("UPDATE review_queue SET status='done' WHERE id=? AND status='open'").run(Number(first));
      if (!result.changes) throw Error('未找到复核项');
      return { reviewed: first };
    }
    case 'bind': return atomic(db, () => {
      const job = getJob(db, first);
      if (!job.title || !job.company) throw Error('先核对岗位并补齐公司和职位');
      const active = db.prepare('SELECT * FROM messages WHERE platform=? AND thread=? ORDER BY at DESC').all(job.platform, second);
      if (active.some(row => row.needs_confirmation)) throw Error('该会话包含未审核的重要回复，请先 review');
      const selected = new Set(db.prepare('SELECT job FROM messages WHERE platform=? AND thread=? AND job IS NOT NULL').all(job.platform,second).map(row=>row.job));
      if(selected.size && !selected.has(job.id))throw Error('该会话已绑定其他岗位');
      return saveJob(db, { platform: job.platform, job_key: job.job_key,
        thread: required(second, '会话 ID'), recruiter: required(third, '招聘者 ID') });
    });
    case 'event': {
      const job = getJob(db, first);
      record(db, job.id, second, third, 'manual:' + (third || 'once'));
      return history(db, job.id);
    }
    case 'pending': return {
      attempts: db.prepare("SELECT id,job,kind,at FROM attempts WHERE outcome='pending'").all(),
      review: db.prepare("SELECT * FROM review_queue WHERE status='open'").all(),
      messages: db.prepare('SELECT id,platform,job,category FROM messages WHERE needs_confirmation=1').all(),
    };
    case 'resolve': return resolveAttempt(db, first, second);
    case 'search': {
      const result = await withPage(first, page => search(db, page, first, second, third));
      console.log('QQQ ' + second + (first === 'boss' ? ' @' + (third || '100010000') : ''));
      console.log(JSON.stringify(result));
      return;
    }
    case 'jd': return readJD(db, [first, second, third, ...rest].filter(Boolean));
    case 'apply': return apply(db, first, [second, third, ...rest]);
    case 'greet': return apply(db, first, [second, third, ...rest], true);
    case 'greet-current': return apply(db, 'boss', [], true, required(first, '目标页面'));
    case 'send-draft': return sendBound(db, 'boss', null);
    case 'send': {
      const job = getJob(db, first);
      if (!job.thread || !job.recruiter) throw Error('请先绑定岗位、会话和招聘者');
      const message = readMessage(second);
      return chatPage(job.platform, page => sendMessage(db, page, job, message, 'sent'));
    }
    case 'send-bound':
      if (first === 'boss') required(third, '会话关键词');
      return sendBound(db, first, readMessage(second), third, rest[0]);
    case 'send-text': return sendBound(db, first, required(second, '消息正文'));
    case 'inbox': {
      if (first === 'import') return ingest(db, json(second));
      if (first === 'queue') return queue(db);
      if (!first) return queue(db);
      return scan(db, first);
    }
    case 'done': {
      const result = db.prepare('UPDATE messages SET done=1 WHERE id=? AND needs_confirmation=0').run(Number(first));
      if (!result.changes) throw Error('消息不存在或需要先 review');
      return { done: first };
    }
    case 'score':
      if (first === '--local-model') return localRank(db, profile(), second);
      return rank(db, profile(), first ? json(first) : []);
    case 'validate': return validateScores(db, json(first));
    case 'draft': return draft(db, profile(), first);
    case 'followup': return followups(db);
    case 'report': return report(db, first, second);
    default: throw Error('命令：doctor | demo | init | import | merge | exclude | review-done | list | show | bind | event | pending | resolve | search | jd | apply | send | inbox | review | message-review | done | score | validate | draft | followup | report，参数见 README');
  }
}

export async function run(...args) {
  let db;
  try {
    if (args[0] === 'dry-run' || args.includes('--dry-run')) {
      console.log(JSON.stringify(dryRun(args), null, 2));
      return;
    }
    if (args.some(arg => typeof arg === 'string' && arg.startsWith('--dry'))) throw Error('请使用 --dry-run');
    if (args[0] === 'web') {
      const { start } = await import('../web/server.mjs');
      start(args.slice(1));
      return;
    }
    if (args[0] === 'doctor') {
      const result = await doctor({ offline: args.includes('--offline') });
      console.log(JSON.stringify(result, null, 2));
      if (!result.ok) process.exitCode = 1;
      return;
    }
    if (args[0] === 'demo') {
      console.log(demo());
      return;
    }
    if (!args.length || ['help', '--help', '-h'].includes(args[0])) {
      console.log('node scripts/jobs.mjs <命令>\n本地：init | doctor [--offline] | web [--demo] | demo\n岗位：list | show | import | score | dry-run 岗位ID 消息文件\n进度：inbox | pending | message-review | followup | report\n平台：search | jd | apply | send（参数见 README）');
      return;
    }
    db = openLedger();
    const result = await dispatch(db, args);
    if (result !== undefined) console.log(JSON.stringify(result, null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  } finally {
    db?.close();
  }
}

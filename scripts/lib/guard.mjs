import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { atomic, contactedMatches, dataDir, digest, getJob, historicalMatches, history, isExcluded, latestStatus, resolveAttempt } from './ledger.mjs';

const minute = 60_000;
export function checkStop(reason, directory = dataDir, now = Date.now()) {
  const path = join(directory, 'STOP');
  if (reason) {
    mkdirSync(directory, { recursive: true, mode: 0o700 });
    writeFileSync(path, JSON.stringify({ at: now, reason }), { mode: 0o600 });
  }
  if (!existsSync(path)) return;
  const stop = JSON.parse(readFileSync(path, 'utf8'));
  if (stop.at >= new Date(now).setHours(0, 0, 0, 0)) throw Error('今日已暂停：' + stop.reason);
}

function checkQuota(db, now) {
  const start = new Date(now).setHours(0, 0, 0, 0);
  const rows = db.prepare(`SELECT at FROM attempts WHERE kind IN ('delivered','opened') AND at>=? ORDER BY at`)
    .all(start - minute);
  if (now - rows.at(-1)?.at < minute) throw Error('请至少间隔 60 秒再投递');
  const batches = [];
  for (const { at } of rows) {
    if (at < start) continue;
    if (!batches.length || at - batches.at(-1).last >= 20 * minute) batches.push({ first: at, count: 0 });
    const batch = batches.at(-1);
    batch.last = at;
    batch.count++;
  }
  const current = batches.at(-1);
  if (!current) return;
  if (now - current.last >= 20 * minute) {
    if (batches.length >= 3) throw Error('今日已达 3 批');
  } else if (current.count >= 10 || now - current.first >= 20 * minute) {
    throw Error('本批已结束，请休息 20 分钟');
  }
}

export function checkOperation(db, jobId, kind, text = '', now = Date.now()) {
  const job = getJob(db, jobId);
  const past = history(db, jobId);
  const hash = digest(text.trim());
  if (db.prepare("SELECT 1 FROM attempts WHERE job=? AND outcome='pending'").get(jobId)) {
    throw Error('有待核实操作，请先检查 pending');
  }
  if (kind === 'delivered' || kind === 'opened') {
    if (past.length || job.thread) throw Error('已接触该岗位，跳过重复投递');
    if (isExcluded(db, job.platform, job.company, job.title)) throw Error('已排除的岗位');
    if (job.job_key.startsWith('history_') || historicalMatches(db, job).length) throw Error('疑似历史岗位，需核实 ID');
    const related = contactedMatches(db, job, true);
    if (related.length) {
      throw Error('疑似重复投递，请核实同公司同职位记录：' + related.map(row => row.id).join('、'));
    }
    if ((!job.company || !job.title) && db.prepare(`SELECT 1 FROM applications WHERE platform=? AND job_key GLOB 'history_*'`).get(job.platform)) {
      throw Error('缺少公司或职位，无法排除历史重复');
    }
    checkQuota(db, now);
  } else {
    if (!['intro','sent'].includes(kind) || !job.thread || !job.recruiter || !text.trim()) throw Error('发送信息不完整');
    if (past.some(e => ['rejected','offer'].includes(e.kind))) throw Error('该岗位已结束');
    if (db.prepare("SELECT 1 FROM review_queue WHERE platform=? AND job_key=? AND status='open'").get(job.platform,job.job_key)) throw Error('岗位存在待复核消息');
    if (kind==='intro' && !['delivered','opened'].includes(latestStatus(db,job.id))) throw Error('介绍语只允许在确认招呼后发送');
    if (kind==='sent' && !past.some(e=>['delivered','read','replied','resume_requested','interview','followup'].includes(e.kind))) throw Error('请先确认岗位投递事件');
    if (kind === 'intro' && past.some(e => e.kind === 'intro')) throw Error('已发介绍语');
    if (db.prepare("SELECT 1 FROM attempts WHERE job=? AND fingerprint=? AND outcome='confirmed'").get(jobId, hash)) {
      throw Error('相同消息已经发送');
    }
  }
  return hash;
}

// Commit before clicking. A crash or missing receipt leaves a reviewable pending row.
export function reserve(db, jobId, kind, text = '', now = Date.now()) {
  return atomic(db, () => {
    const hash = checkOperation(db, jobId, kind, text, now);
    return db.prepare('INSERT INTO attempts(job,kind,at,fingerprint) VALUES(?,?,?,?)')
      .run(jobId, kind, now, hash).lastInsertRowid;
  });
}

export async function perform(db, job, kind, text, action) {
  checkStop();
  const id = reserve(db, job.id, kind, text);
  try {
    await action();
    resolveAttempt(db, id, 'confirmed');
  } catch (error) {
    throw Error(`操作 ${id} 待核实，请先检查平台记录。${error.message}`);
  }
}

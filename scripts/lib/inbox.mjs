import { atomic, BindingConflict, checkPlatform, digest, findJob, getJob, historicalMatches, jobsByFingerprint, linkMessage, required, sameCompany, saveJob, timestamp } from './ledger.mjs';
import { chatPage, panel, previews } from './chat.mjs';

const SQLITE_CONSTRAINT_UNIQUE = 2067;

export function classify(body) {
  const parts = body.replace(/\s/g, '').split(/[，,。；;！!\n]|但是|不过|但/).filter(Boolean);
  for (const part of parts.reverse()) {
    if (/不是不|并非不|没有不|并没有拒绝|不合适吗|不匹配吗/.test(part)) continue;
    if (/不太?合适|不匹配|不符合|暂不考虑|未通过|没有通过|婉拒|尚没有合适|未能通过/.test(part)) return 'rejected';
    if (/别|不要|不需要|暂不|不用|无需|取消|无法|不方便|不再|未安排|拒绝|不安排|不能|不发|不面试/.test(part)) continue;
    if (/(?:安排|邀请|约).{0,12}(?:面试|电话|沟通)|面试时间|电话沟通|面试.{0,6}方便/.test(part)) return 'interview';
    if (/(?:发|提供|索要|想要|给我).{0,8}简历|简历.{0,8}(?:发|给)|附件简历请求/.test(part)) return 'resume_requested';
  }
  if (/[?？]|经验|期望|薪资|到岗|学历|在职/.test(body)) return 'question';
  return 'review';
}

function ingestOne(db, row) {
  const platform = checkPlatform(row.platform);
  const thread = required(row.thread, 'thread');
  const body = required(row.body, 'body');
  const at = timestamp(row.at);
  const direction = row.direction || 'unknown';
  if (!['in','out','unknown'].includes(direction)) throw Error('消息方向无效');
  const job = db.prepare('SELECT * FROM applications WHERE platform=? AND thread=?').get(platform, thread);
  if (job && ((row.job_key && row.job_key !== job.job_key) || (row.recruiter && job.recruiter && job.recruiter !== row.recruiter))) {
    throw new BindingConflict('消息与岗位绑定不符');
  }
  const hash = digest(JSON.stringify([direction, row.message_id || null, row.message_id ? null : [body, row.at ?? null]]));
  const category = direction === 'in' ? classify(body) : 'review';
  const highImpact = ['rejected', 'resume_requested', 'interview'].includes(category);
  // A current read badge has no historical time unless the platform supplies one.
  const hasReadBadge = direction === 'out' && ['read','已读'].includes(row.status);
  const readAt = hasReadBadge && row.read_at != null ? timestamp(row.read_at) : null;
  if (readAt != null && readAt < at) throw Error('已读时间早于发送时间');
  const needsConfirmation = !!row.needs_confirmation || direction === 'unknown' || highImpact || hasReadBadge && readAt == null;
  const item = db.prepare(`INSERT INTO messages(platform,thread,job,at,body,direction,category,fingerprint,done,read_at,job_key,recruiter,needs_confirmation)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT DO NOTHING RETURNING *`)
    .get(platform, thread, job?.id ?? null, at, body, direction, category, hash, Number(direction === 'out'),
      readAt, row.job_key || null, row.recruiter || null, Number(needsConfirmation));
  if (!item) {
    // A repeat observation can supply a read timestamp, never approve a classification.
    if (readAt != null) {
      const changed = db.prepare(`UPDATE messages SET read_at=?,needs_confirmation=? WHERE platform=? AND thread=?
        AND fingerprint=? AND read_at IS NULL AND at<=? RETURNING *`)
        .get(readAt, Number(!!row.needs_confirmation), platform, thread, hash, readAt);
      if (changed && job) linkMessage(db, job, changed);
    } else if (hasReadBadge) {
      db.prepare(`UPDATE messages SET needs_confirmation=1 WHERE platform=? AND thread=? AND fingerprint=?
        AND read_at IS NULL AND read_observed_at IS NULL`).run(platform, thread, hash);
    }
    return null;
  }
  if (job) linkMessage(db, job, item);
  return direction === 'out' ? null : item;
}

function reconcilePendingLinks(db) {
  // Only a stable message id can close a conflict automatically. Different threads
  // can have identical preview text and timestamps.
  const pending = db.prepare(`SELECT * FROM review_queue
    WHERE status='open' AND kind='message_job_conflict'`).all();
  for (const item of pending) {
    const id = Number(item.source.split(':').at(-1));
    const message = db.prepare('SELECT * FROM messages WHERE id=? AND platform=?').get(id, item.platform);
    if (!message) continue;
    const job = findJob(db, item.platform, message.job_key);
    if (!job?.thread || job.thread !== message.thread || (message.recruiter && job.recruiter !== message.recruiter)) continue;
    db.prepare('UPDATE messages SET job=?,job_key=? WHERE id=?').run(job.id, job.job_key, id);
    linkMessage(db, job, { ...message, job: job.id, job_key: job.job_key });
    db.prepare("UPDATE review_queue SET status='done' WHERE id=?").run(item.id);
  }
}

export function ingest(db, rows) {
  if (!Array.isArray(rows)) throw Error('需要消息数组');
  return atomic(db, () => rows.map(row => ingestOne(db, row)).filter(Boolean));
}

export function review(db, id, category) {
  if (!['ignore','review','question','resume_requested','interview','rejected','read'].includes(category)) {
    throw Error('无效分类');
  }
  return atomic(db, () => {
    reconcilePendingLinks(db);
    const item = db.prepare('SELECT * FROM messages WHERE id=?').get(Number(id));
    if (!item || item.direction === 'out' && category !== 'read') throw Error('请选择待核对的会话消息');
    if (category === 'read' && item.direction !== 'out') throw Error('read 仅适用于自己的已读消息');
    if (category === 'read') {
      const updated = db.prepare(`UPDATE messages SET read_observed_at=coalesce(read_observed_at,?),
        needs_confirmation=0 WHERE id=? RETURNING *`).get(Date.now(), item.id);
      if (updated.job) linkMessage(db, getJob(db, updated.job), updated);
      return updated;
    }
    const ignore = category === 'ignore';
    const updated = db.prepare('UPDATE messages SET direction=?,category=?,done=?,needs_confirmation=0 WHERE id=? RETURNING *')
      .get(ignore ? 'unknown' : 'in', category, Number(ignore || (item.done && item.category !== 'ignore')), item.id);
    if (item.job) {
      db.prepare('DELETE FROM events WHERE job=? AND source=?').run(item.job, 'message:' + item.id);
      const job = db.prepare('SELECT * FROM applications WHERE id=?').get(item.job);
      linkMessage(db, job, updated);
    }
    return updated;
  });
}

export function syncSnapshot(db, { sessions, active }) {
  if (!active && !sessions.length) throw Error('未识别消息页面，请打开会话或导入消息');
  const rows = [...(active?.messages || [])];
  for (const preview of sessions) {
    if (!preview.body) continue;
    if (!preview.message_id && !preview.at) {
      db.prepare(`INSERT INTO review_queue(platform,kind,job_key,company,title,body,source)
        VALUES(?,?,?,?,?,?,?) ON CONFLICT DO NOTHING`)
        .run(preview.platform,'preview_without_id',preview.job_key || null,preview.company || null,
          preview.title || null,preview.body,digest(JSON.stringify(preview)));
      continue;
    }
    if (preview.thread === active?.thread && rows.some(m =>
      (m.message_id && m.message_id === preview.message_id) || (m.body === preview.body && m.at === preview.at))) continue;
    rows.push(preview);
  }
  return atomic(db, () => {
    reconcilePendingLinks(db);
    const added = [];
    let unbound = 0;
    for (const row of rows) {
      // Roll back partial bindings for one row while keeping the other conversations.
      db.exec('SAVEPOINT snapshot_row');
      try {
        const result = syncRow(db, { ...row });
        if (result) added.push(result);
      } catch (error) {
        db.exec('ROLLBACK TO snapshot_row');
        if (error instanceof SnapshotConflict) {
          enqueueConflict(db, row, error.message);
        } else if (error instanceof BindingConflict || error.errcode === SQLITE_CONSTRAINT_UNIQUE) {
          enqueueConflict(db, row, 'session_job_mismatch');
        } else {
          throw error;
        }
        unbound++;
      } finally {
        db.exec('RELEASE snapshot_row');
      }
    }
    return { added, unbound, sessions: sessions.length };
  });
}

class SnapshotConflict extends Error {}

function enqueueConflict(db, row, kind) {
  const source = digest(JSON.stringify([row.thread, row.recruiter, row.job_key, row.message_id, row.at, row.body]));
  db.prepare(`INSERT OR IGNORE INTO review_queue(platform,kind,job_key,company,title,body,at,source)
    VALUES(?,?,?,?,?,?,?,?)`).run(row.platform, kind, row.job_key || null, row.company || null,
      row.title || null, row.body || '', row.at ?? null, source);
}

function syncRow(db, row) {
  if (!row.thread || !row.recruiter) throw new SnapshotConflict('unbound_message');
  if (!row.body?.trim() || (row.job_key && !/^[\w-]+$/.test(row.job_key))) {
    throw new SnapshotConflict('unbound_message');
  }
  try {
    if (row.at != null) timestamp(row.at);
  } catch {
    throw new SnapshotConflict('unbound_message');
  }
  let job = findJob(db, row.platform, row.job_key);
  if (!job && row.direction === 'out') {
    const matches = jobsByFingerprint(db, row.platform, row.body).filter(candidate =>
      !row.company || !candidate.company || sameCompany(candidate.company, row.company));
    if (matches.length > 1) throw new SnapshotConflict('ambiguous_message_fingerprint');
    job = matches[0];
  }
  if (!job && row.company && row.title) {
    const candidates = historicalMatches(db, row);
    if (candidates.length > 1) throw new SnapshotConflict('duplicate_history');
    if (candidates.length === 1) {
      if (!row.job_key) throw new SnapshotConflict('unbound_message');
      job = saveJob(db, { platform: row.platform, job_key: row.job_key, company: row.company,
        title: row.title, city: row.city }, { preserve: true });
    }
  }
  const bound = db.prepare('SELECT * FROM applications WHERE platform=? AND thread=?').get(row.platform, row.thread);
  if (bound && ((job && bound.id !== job.id) || (!job && row.job_key && row.job_key !== bound.job_key))) {
    throw new SnapshotConflict('session_job_mismatch');
  }
  job ??= bound;
  if (job) {
    if ((job.thread && job.thread !== row.thread) || (job.recruiter && job.recruiter !== row.recruiter)
        || (row.company && job.company && !sameCompany(row.company, job.company))
        || (row.title && job.title && normalizeText(row.title) !== normalizeText(job.title))) {
      throw new SnapshotConflict('session_job_mismatch');
    }
    saveJob(db, { platform: row.platform, job_key: job.job_key, thread: row.thread, recruiter: row.recruiter }, { preserve: true });
    if (row.job_key || !bound) row.job_key = job.job_key;
  }
  return ingestOne(db, row);
}

function normalizeText(value) { return String(value || '').normalize('NFKC').toLowerCase().replace(/[\s·•|()【】\[\]—–-]/g,''); }

export function scan(db, platform, beforeRead, onSnapshot) {
  return chatPage(platform, async page => {
    const active = await page.run(panel, { platform });
    const sessions = await page.run(previews, { platform });
    onSnapshot?.(sessions);
    const result = syncSnapshot(db, { active, sessions });
    return { platform, active: active && { thread: active.thread, recruiter: active.recruiter, job_key: active.job_key,
      count: active.messages.length }, ...result };
  }, beforeRead);
}

export function queue(db) {
  return db.prepare(`SELECT m.id,m.platform,m.thread,m.job,a.title,m.at,m.direction,m.category,m.needs_confirmation,m.body
    FROM messages m LEFT JOIN applications a ON a.platform=m.platform AND a.thread=m.thread
    WHERE m.done=0 ORDER BY m.at DESC,m.id DESC`).all();
}

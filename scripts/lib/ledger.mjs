import { DatabaseSync } from 'node:sqlite';
import { createHash } from 'node:crypto';
import { mkdirSync, chmodSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

export const dataDir = fileURLToPath(new URL('../../.job-data/', import.meta.url));
export const domains = { boss: 'zhipin.com', liepin: 'liepin.com', zhilian: 'zhaopin.com' };
export const digest = value => createHash('sha256').update(value).digest('hex');
export const stages = ['opened', 'delivered', 'intro', 'read', 'replied', 'resume_requested', 'interview', 'rejected', 'offer', 'followup', 'sent'];
export const precisions = ['exact', 'minute', 'date', 'inferred'];

export class BindingConflict extends Error {}

export function required(value, label) {
  if (typeof value !== 'string' || !value.trim()) throw Error('缺少或无效的 ' + label);
  return value.trim();
}

export function checkPlatform(platform) {
  if (!Object.hasOwn(domains, platform)) throw Error('平台应为 boss / liepin / zhilian');
  return platform;
}

export function timestamp(value) {
  if (value == null) return Date.now();
  const ms = typeof value === 'number' ? value : Date.parse(value);
  if (!Number.isSafeInteger(ms) || ms < 0 || ms > Date.now() + 60_000) throw Error('时间无效，请用 ISO 时间或毫秒');
  return ms;
}

export function openLedger(directory = dataDir) {
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const path = join(directory, 'ledger.db');
  const db = new DatabaseSync(path);
  chmodSync(path, 0o600);
  db.exec(`
    PRAGMA busy_timeout = 5000;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS applications (
      id INTEGER PRIMARY KEY, platform TEXT NOT NULL, job_key TEXT NOT NULL,
      title TEXT, company TEXT, city TEXT, salary TEXT, keyword TEXT, jd TEXT,
      thread TEXT, recruiter TEXT, resume_version TEXT, notes TEXT,
      score INTEGER, direction TEXT, verdict TEXT, assessment TEXT, requirements TEXT, card_requirements TEXT,
      UNIQUE(platform,job_key), UNIQUE(platform,thread)
    );
    CREATE TABLE IF NOT EXISTS job_aliases (
      platform TEXT NOT NULL, alias_key TEXT NOT NULL, job INTEGER NOT NULL REFERENCES applications,
      source TEXT NOT NULL, created_at INTEGER NOT NULL, UNIQUE(platform,alias_key)
    );
    CREATE TABLE IF NOT EXISTS exclusions (
      id INTEGER PRIMARY KEY, platform TEXT NOT NULL, company TEXT NOT NULL, title TEXT NOT NULL DEFAULT '',
      reason TEXT NOT NULL, UNIQUE(platform,company,title)
    );
    CREATE TABLE IF NOT EXISTS events (
      id INTEGER PRIMARY KEY, job INTEGER NOT NULL REFERENCES applications, kind TEXT NOT NULL,
      at INTEGER NOT NULL, precision TEXT NOT NULL DEFAULT 'exact', needs_confirmation INTEGER NOT NULL DEFAULT 0,
      source TEXT NOT NULL, UNIQUE(job,kind,source)
    );
    CREATE INDEX IF NOT EXISTS history ON events(job,at);
    CREATE TABLE IF NOT EXISTS attempts (
      id INTEGER PRIMARY KEY, job INTEGER NOT NULL REFERENCES applications, kind TEXT NOT NULL,
      at INTEGER NOT NULL, fingerprint TEXT NOT NULL, outcome TEXT NOT NULL DEFAULT 'pending'
    );
    CREATE UNIQUE INDEX IF NOT EXISTS pending ON attempts(job) WHERE outcome='pending';
    CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY, platform TEXT NOT NULL, thread TEXT NOT NULL, fingerprint TEXT NOT NULL,
      job INTEGER REFERENCES applications, at INTEGER NOT NULL, body TEXT NOT NULL,
      direction TEXT NOT NULL, category TEXT NOT NULL, done INTEGER DEFAULT 0, read_at INTEGER, read_observed_at INTEGER,
      job_key TEXT, recruiter TEXT, needs_confirmation INTEGER NOT NULL DEFAULT 0,
      UNIQUE(platform,thread,fingerprint)
    );
    CREATE TABLE IF NOT EXISTS review_queue (
      id INTEGER PRIMARY KEY, platform TEXT NOT NULL, kind TEXT NOT NULL, job_key TEXT,
      company TEXT, title TEXT, body TEXT NOT NULL, at INTEGER, source TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open', UNIQUE(platform,kind,source)
    );
    CREATE TABLE IF NOT EXISTS message_fingerprints (
      job INTEGER NOT NULL REFERENCES applications, fingerprint TEXT NOT NULL, kind TEXT NOT NULL,
      PRIMARY KEY(job,fingerprint)
    );
  `);
  atomic(db, () => {
    for (const [table, column, type] of [
      ['events','precision',"TEXT NOT NULL DEFAULT 'exact'"],
      ['events','needs_confirmation','INTEGER NOT NULL DEFAULT 0'],
      ['messages','needs_confirmation','INTEGER NOT NULL DEFAULT 0'],
      ['messages','read_observed_at','INTEGER'],
      ['applications','requirements','TEXT'],
      ['applications','card_requirements','TEXT'],
    ]) {
      const columns = db.prepare(`PRAGMA table_info(${table})`).all();
      if (columns.some(c => c.name === column)) continue;
      db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`);
      if (column === 'card_requirements') {
        // Older versions copied the computed assessment into the input column.
        const scored = db.prepare(`SELECT id, requirements, assessment FROM applications
          WHERE json_valid(assessment) AND json_valid(requirements)`).all();
        for (const job of scored) {
          const prior = JSON.parse(job.assessment)?.requirements;
          if (!prior || JSON.stringify(prior) !== job.requirements) continue;
          const { minYears, education, campusOnly } = prior;
          const derived = ['minYears', 'education', 'campusOnly', 'city', 'monthlyK'];
          const retained = Object.fromEntries(Object.entries(prior).filter(([key, value]) =>
            !derived.includes(key) && value != null && value !== false));
          db.prepare('UPDATE applications SET requirements=?, card_requirements=? WHERE id=?')
            .run(JSON.stringify(retained), JSON.stringify({ minYears, education, campusOnly }), job.id);
        }
      }
      if (column === 'read_observed_at') {
        // Older reviews stored the time of confirmation as if supplied by the platform.
        db.exec(`UPDATE events SET precision='inferred' WHERE kind='read' AND source LIKE 'review-read:%';
          UPDATE messages SET read_observed_at=read_at, read_at=NULL WHERE direction='out'
            AND EXISTS (SELECT 1 FROM events WHERE job=messages.job AND source='review-read:'||messages.id)
            AND NOT EXISTS (SELECT 1 FROM events WHERE job=messages.job AND source='message:'||messages.id AND kind='read');`);
      }
    }
  });
  return db;
}

const transactions = new WeakSet();
export function atomic(db, fn) {
  if (transactions.has(db)) return fn();
  db.exec('BEGIN IMMEDIATE');
  transactions.add(db);
  try {
    const value = fn();
    db.exec('COMMIT');
    return value;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  } finally {
    transactions.delete(db);
  }
}

export function getJob(db, id) {
  const job = db.prepare('SELECT * FROM applications WHERE id=?').get(Number(id));
  if (!job) throw Error('找不到岗位，请用 list 查看 ID');
  return job;
}

export function latestStatus(db,id) {
  const rows=db.prepare('SELECT kind FROM events WHERE job=? ORDER BY at DESC,id DESC').all(id);
  return rows.find(row=>row.kind!=='intro')?.kind || rows[0]?.kind || null;
}

function normalize(value) {
  return String(value || '').normalize('NFKC').toLowerCase().replace(/[\s·•|()【】\[\]—–-]/g, '');
}

function companyName(value) {
  return normalize(value).replace(/(?:股份有限|有限责任|网络有限|科技有限|有限)公司$/, '');
}

export function sameCompany(a,b) {
  const left=companyName(a),right=companyName(b);
  if(!left||!right)return false;
  const clipped=value=>value.endsWith('…')||value.endsWith('...') ? value.replace(/[.…]+$/g,'') : null;
  return left===right || (!!clipped(left)&&clipped(left).length>=4&&right.startsWith(clipped(left)))
    || (!!clipped(right)&&clipped(right).length>=4&&left.startsWith(clipped(right)));
}

export function findJob(db, platform, key) {
  if (key == null || key === '') return null;
  return db.prepare(`SELECT a.* FROM applications a WHERE platform=? AND
    (job_key=? OR id=(SELECT job FROM job_aliases WHERE platform=? AND alias_key=?))`)
    .get(platform, key, platform, key);
}

export function historicalMatches(db, row) {
  const candidates = db.prepare("SELECT * FROM applications WHERE platform=? AND job_key GLOB 'history_*'").all(row.platform);
  return candidates.filter(candidate => samePosition(candidate,row));
}

export function contactedMatches(db, row, includePending = false) {
  return db.prepare(`SELECT a.* FROM applications a WHERE a.platform=? AND (
      EXISTS (SELECT 1 FROM events e WHERE e.job=a.id)
      OR (? AND (a.thread IS NOT NULL OR EXISTS (SELECT 1 FROM attempts p WHERE p.job=a.id AND p.outcome='pending')))
    )`).all(row.platform, Number(includePending)).filter(candidate => samePosition(candidate, row));
}

export function samePosition(a, b) {
  const city = value => value?.split(/[·\s-]/)[0];
  return !!a.title && !!a.company && normalize(a.title) === normalize(b.title)
    && sameCompany(a.company,b.company)
    && (!a.city || !b.city || city(a.city) === city(b.city));
}

export function addExclusion(db, platform, company, title = '', reason = '人工标记不投') {
  const values = [checkPlatform(platform), required(company, '公司'), title.trim(), required(reason, '原因')];
  db.prepare('INSERT INTO exclusions(platform,company,title,reason) VALUES(?,?,?,?) ON CONFLICT DO UPDATE SET reason=excluded.reason')
    .run(...values);
}

export function addFingerprint(db, platform, jobKey, message, kind = 'intro') {
  const job = findJob(db,platform,jobKey);
  if (!job || !message.trim()) throw Error('岗位或介绍语无效');
  const fingerprint = digest(message.normalize('NFKC').replace(/\s+/g,' ').trim());
  db.prepare('INSERT OR IGNORE INTO message_fingerprints(job,fingerprint,kind) VALUES(?,?,?)').run(job.id,fingerprint,kind);
  return fingerprint;
}

export function jobsByFingerprint(db, platform, message) {
  const fingerprint = digest(String(message).normalize('NFKC').replace(/\s+/g,' ').trim());
  return db.prepare('SELECT a.* FROM message_fingerprints f JOIN applications a ON a.id=f.job WHERE a.platform=? AND f.fingerprint=?')
    .all(platform,fingerprint);
}

export function setResumeVersion(db, id, version) {
  const job=getJob(db,id);
  db.prepare('UPDATE applications SET resume_version=? WHERE id=?').run(required(version,'简历版本'),job.id);
  return getJob(db,id);
}

export function isExcluded(db, platform, company, title) {
  const rows = db.prepare('SELECT * FROM exclusions WHERE platform=?').all(platform);
  return rows.find(row => companyName(row.company) === companyName(company)
    && (!row.title || normalize(row.title) === normalize(title))) || null;
}
export function mergeJobKey(db, platform, placeholder, realKey, source = 'manual') {
  if (!transactions.has(db)) return atomic(db, () => mergeJobKey(db, platform, placeholder, realKey, source));
  const old = getJob(db, placeholder.id);
  if (old.platform !== platform || !old.job_key.startsWith('history_') || old.job_key !== placeholder.job_key
      || !/^[\w-]+$/.test(required(realKey, '平台 ID')) || realKey.startsWith('history_')) throw Error('历史岗位或目标 ID 无效');
  const real = findJob(db, platform, realKey);
  const id = real?.id ?? old.id;
  if (real) {
    for (const field of ['thread','recruiter','resume_version']) {
      if (old[field] && real[field] && old[field] !== real[field]) throw new BindingConflict('合并字段冲突 ' + field);
    }
    if (db.prepare(`SELECT 1 FROM events x JOIN events y USING(kind,source)
        WHERE x.job=? AND y.job=? AND (x.at<>y.at OR x.precision<>y.precision OR x.needs_confirmation<>y.needs_confirmation)`)
        .get(old.id,id)) throw new BindingConflict('事件冲突');
    db.prepare('UPDATE OR IGNORE events SET job=? WHERE job=?').run(id,old.id);
    db.prepare('DELETE FROM events WHERE job=?').run(old.id);
    for (const table of ['attempts','messages','job_aliases','message_fingerprints']) {
      db.prepare(`UPDATE ${table} SET job=? WHERE job=?`).run(id,old.id);
    }
    db.prepare('DELETE FROM applications WHERE id=?').run(old.id);
  } else {
    db.prepare('UPDATE applications SET job_key=? WHERE id=?').run(realKey,id);
  }
  db.prepare('INSERT INTO job_aliases(platform,alias_key,job,source,created_at) VALUES(?,?,?,?,?)')
    .run(platform,old.job_key,id,source,Date.now());
  for (const table of ['messages','review_queue']) {
    db.prepare(`UPDATE ${table} SET job_key=? WHERE platform=? AND job_key=?`).run(realKey,platform,old.job_key);
  }
  if (real) {
    const combined = { platform, job_key: realKey };
    for (const k of ['title','company','city','salary','keyword','jd','thread','recruiter','resume_version','direction']) {
      combined[k] = old[k] || real[k];
    }
    for (const k of ['card_requirements', 'requirements']) {
      if (old[k]) combined[k] = JSON.stringify({ ...JSON.parse(old[k]), ...JSON.parse(real[k] || '{}') });
    }
    combined.notes = [...new Set([old.notes,real.notes].filter(Boolean))].join('\n');
    const updates = Object.entries(combined).filter(([k,v]) => k !== 'platform' && k !== 'job_key' && v != null);
    if (updates.length) db.prepare(`UPDATE applications SET ${updates.map(([k]) => k + '=?').join(',')} WHERE id=?`)
      .run(...updates.map(([,v]) => v),id);
  }
  return getJob(db,id);
}

export function saveJob(db, row, options = {}) {
  if (!transactions.has(db)) return atomic(db, () => saveJob(db,row,options));
  const platform = checkPlatform(row.platform);
  const key = required(row.job_key, 'job_key');
  if (!/^[\w-]+$/.test(key)) throw Error('job_key 只接受岗位 ID');
  let job = findJob(db,platform,key);
  if (!options.skipMatch && !key.startsWith('history_') && row.title && row.company) {
    const candidates = historicalMatches(db,row);
    if (candidates.length === 1) job = mergeJobKey(db,platform,candidates[0],key,'company-title');
    else if (candidates.length > 1) throw new BindingConflict('多个历史岗位匹配，先人工复核后再保存');
    if (!job) {
      const contacted=contactedMatches(db,row);
      if(contacted.length>1)throw new BindingConflict('多个已投递岗位匹配，先人工复核后再保存');
      if(contacted.length===1){
        const target=contacted[0];
        const alias=db.prepare('SELECT job FROM job_aliases WHERE platform=? AND alias_key=?').get(platform,key);
        if(alias&&alias.job!==target.id)throw new BindingConflict('岗位别名冲突');
        if(!alias)db.prepare('INSERT INTO job_aliases(platform,alias_key,job,source,created_at) VALUES(?,?,?,?,?)')
          .run(platform,key,target.id,'same-company-title',Date.now());
        return target;
      }
    }
  }
  if (!job) {
    const result = db.prepare('INSERT INTO applications(platform,job_key) VALUES(?,?)').run(platform,key);
    job = getJob(db,result.lastInsertRowid);
  }
  const preserveHistory = !!options.preserve && !!db.prepare('SELECT 1 FROM events WHERE job=?').get(job.id);
  const fields = ['title','company','city','salary','keyword','jd','thread','recruiter','resume_version','notes','direction'];
  for (const field of ['requirements', 'card_requirements']) {
    if (row[field] == null) continue;
    if (typeof row[field] !== 'object' || Array.isArray(row[field])) throw Error(field + ' 应为对象');
    const previous = JSON.parse(job[field] || '{}');
    row = { ...row, [field]: JSON.stringify({ ...previous, ...row[field] }) };
    fields.push(field);
  }
  const updates = fields.filter(field => row[field] != null && row[field] !== ''
    && (!preserveHistory || ['thread','recruiter'].includes(field) && !job[field]));
  for (const field of updates) {
    const value = required(row[field], field);
    if (['thread','recruiter'].includes(field) && job[field] && job[field] !== value) {
      throw new BindingConflict('已有会话或招聘者绑定冲突');
    }
  }
  if (updates.length) {
    const sql = updates.map(field => field + '=?').join(',');
    db.prepare(`UPDATE applications SET ${sql} WHERE id=?`).run(...updates.map(k => row[k].trim()), job.id);
    if (updates.some(k => ['title','city','salary','jd','requirements','card_requirements'].includes(k) && row[k].trim() !== job[k])) {
      db.prepare(`UPDATE applications SET score=NULL, verdict=NULL, assessment=NULL WHERE id=?
        AND NOT EXISTS (SELECT 1 FROM events WHERE job=applications.id)`).run(job.id);
    }
  }
  const saved = getJob(db, job.id);
  if (saved.thread) {
    const messages = db.prepare('SELECT * FROM messages WHERE platform=? AND thread=? AND job IS NULL')
      .all(platform, saved.thread);
    for (const message of messages) {
      try {
        linkMessage(db, saved, message);
        db.prepare('UPDATE messages SET job=? WHERE id=?').run(job.id, message.id);
      } catch (error) {
        if (!(error instanceof BindingConflict)) throw error;
        db.prepare('UPDATE messages SET needs_confirmation=1 WHERE id=?').run(message.id);
        db.prepare(`INSERT INTO review_queue(platform,kind,job_key,company,title,body,at,source)
          VALUES(?,?,?,?,?,?,?,?) ON CONFLICT DO NOTHING`)
          .run(platform,'message_job_conflict',saved.job_key,saved.company,saved.title,message.body,message.at,
            'bind-message-conflict:'+message.id);
      }
    }
  }
  return saved;
}

export function linkMessage(db, job, message) {
  if ((message.job_key && message.job_key !== job.job_key) ||
      (message.recruiter && job.recruiter && message.recruiter !== job.recruiter)) {
    throw new BindingConflict('消息与岗位绑定不符');
  }
  const source = 'message:' + message.id;
  if (message.needs_confirmation) return;
  if (message.direction === 'out' && message.read_at != null) {
    db.prepare("DELETE FROM events WHERE job=? AND kind='read' AND source=?").run(job.id, 'review-read:' + message.id);
    record(db, job.id, 'read', message.read_at, source);
  } else if (message.direction === 'out' && message.read_observed_at != null) {
    record(db, job.id, 'read', message.read_observed_at, 'review-read:' + message.id, { precision: 'inferred' });
  }
  if (message.direction !== 'in') return;
  record(db, job.id, 'replied', message.at, source);
  if (['rejected','resume_requested','interview'].includes(message.category)) {
    record(db, job.id, message.category, message.at, source);
  }
}

export function record(db, id, kind, at, source = 'manual', options = {}) {
  if (!stages.includes(kind)) throw Error('无效事件 ' + kind);
  const time = timestamp(at);
  const precision = options.precision ?? (typeof at === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(at) ? 'date' : 'exact');
  if (!precisions.includes(precision)) throw Error('无效时间精度 ' + precision);
  db.prepare(`INSERT INTO events(job,kind,at,precision,needs_confirmation,source) VALUES(?,?,?,?,?,?) ON CONFLICT DO NOTHING`)
    .run(id, kind, time, precision, Number(!!options.needs_confirmation), source);
}

export function importRows(db, rows) {
  if (!Array.isArray(rows)) throw Error('请提供岗位数组');
  return atomic(db, () => rows.map(row => {
    const job = saveJob(db, row);
    for (const event of row.events ?? []) {
      if (event.at == null) throw Error('历史事件需要 at');
      record(db, job.id, event.kind, event.at, 'import:' + timestamp(event.at), event);
    }
    return job.id;
  }));
}

export function history(db, id) {
  return db.prepare('SELECT kind,at,precision,needs_confirmation,source FROM events WHERE job=? ORDER BY at,id').all(id);
}

export function resolveAttempt(db, id, outcome) {
  if (!['confirmed','failed'].includes(outcome)) throw Error('请选择 confirmed / failed');
  return atomic(db, () => {
    const attempt = db.prepare("SELECT * FROM attempts WHERE id=? AND outcome='pending'").get(Number(id));
    if (!attempt) throw Error('没有对应的待核实操作');
    db.prepare('UPDATE attempts SET outcome=? WHERE id=?').run(outcome, attempt.id);
    if (outcome === 'confirmed') {
      record(db, attempt.job, attempt.kind, attempt.at, 'attempt:' + id);
      if (attempt.kind === 'intro' && getJob(db, attempt.job).platform === 'liepin') {
        record(db, attempt.job, 'delivered', attempt.at, 'attempt:' + id);
      }
    }
    return { id: attempt.id, outcome };
  });
}

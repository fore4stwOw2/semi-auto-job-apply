import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { atomic, dataDir, domains } from './ledger.mjs';
import { scan } from './inbox.mjs';

const tick = 5 * 60_000;
export const names = { boss: 'BOSS', liepin: '猎聘', zhilian: '智联', global: '求职监控' };

export function stopReason(directory = dataDir) {
  const path = join(directory, 'STOP');
  if (!existsSync(path)) return '';
  try {
    return String(JSON.parse(readFileSync(path, 'utf8')).reason || '存在 STOP 文件').slice(0, 120);
  } catch {
    return '存在 STOP 文件，请核实暂停原因';
  }
}

export function requireRunning() {
  const reason = stopReason();
  if (reason) throw Error(reason);
}

export function initialize(db) {
  atomic(db, () => {
    db.exec(`
      CREATE TABLE IF NOT EXISTS monitor_state (
        id INTEGER PRIMARY KEY CHECK(id=1), next_at INTEGER, last_at INTEGER,
        message_id INTEGER, review_id INTEGER, health TEXT, enabled INTEGER DEFAULT 0
      );
      CREATE TABLE IF NOT EXISTS monitor_events (
        id INTEGER PRIMARY KEY, kind TEXT, platform TEXT, ref INTEGER, detail TEXT,
        created INTEGER, handled_run TEXT, result TEXT, attempt INTEGER REFERENCES attempts
      );
      INSERT OR IGNORE INTO monitor_state(id,next_at,message_id,review_id,health)
        SELECT 1,0,coalesce((SELECT max(id) FROM messages),0),
          coalesce((SELECT max(id) FROM review_queue),0),'{}';
    `);
  });
}

export function status(db) {
  const state = db.prepare('SELECT * FROM monitor_state WHERE id=1').get();
  return { ...state, health: JSON.parse(state.health),
    pending: db.prepare('SELECT count(*) total FROM monitor_events WHERE result IS NULL').get().total };
}

function enqueue(db, kind, platform, ref, detail, now) {
  db.prepare('INSERT INTO monitor_events(kind,platform,ref,detail,created) VALUES(?,?,?,?,?)')
    .run(kind, platform, ref, detail, now);
}

function collect(db, now, snapshots) {
  const state = status(db);
  const messages = db.prepare('SELECT * FROM messages WHERE id>? ORDER BY id').all(state.message_id);
  const reviews = db.prepare('SELECT * FROM review_queue WHERE id>? ORDER BY id').all(state.review_id);
  for (const message of messages) {
    if (message.done || message.direction === 'out') continue;
    if (/^(?:对方已(?:同意，您的附件简历|查看了您的附件简历)|您的附件简历.{0,100}已发送给|附件简历请求已发送|您已拒绝向对方发送简历)|^[^\n]{1,100}\.pdf$/i.test(message.body)) continue;
    const duplicate = db.prepare(`SELECT 1 FROM messages WHERE platform=? AND thread=? AND id<? AND direction<>'out'
      AND body=? AND abs(at-?)<=60000`).get(message.platform, message.thread, message.id, message.body, message.at);
    if (duplicate) continue;
    const matches = snapshots.filter(row => row.platform === message.platform && row.thread === message.thread
      && row.recruiter === message.recruiter && row.body?.trim() === message.body);
    const snapshot = matches.length === 1 ? matches[0] : {};
    const detail = JSON.stringify({ company: snapshot.company, title: snapshot.title });
    enqueue(db, 'message', message.platform, message.id, detail, now);
  }
  for (const item of reviews) {
    if (item.status !== 'open' || item.kind === 'duplicate_history') continue;
    if (db.prepare('SELECT 1 FROM messages WHERE platform=? AND body=? AND (job_key=? OR at=?)')
      .get(item.platform, item.body, item.job_key, item.at)) continue;
    enqueue(db, 'review', item.platform, item.id, '', now);
  }
  db.prepare('UPDATE monitor_state SET message_id=?,review_id=? WHERE id=1')
    .run(messages.at(-1)?.id ?? state.message_id, reviews.at(-1)?.id ?? state.review_id);
}

function pendingEvents(db, stopped) {
  const rows = db.prepare(`SELECT id,kind,platform FROM monitor_events WHERE result IS NULL
    AND (?=0 OR platform='global') ORDER BY id LIMIT 50`).all(Number(stopped));
  return rows.map(row => ({ id: 'inbox-' + row.id, subject: 'inbox-' + row.id,
    type: 'job.' + row.kind, summary: names[row.platform] + '监控事件' }));
}

export async function poll(db, { now = Date.now(), read = scan, stop = stopReason, force = false } = {}) {
  const state = status(db);
  const health = state.health;
  const stopped = stop();
  if (!force && now < state.next_at && stopped === (health.global?.error || '')) {
    return { summary: '尚未到检查时间', events: pendingEvents(db, !!stopped) };
  }
  const observations = {};
  const snapshots = [];
  if (!stopped) {
    for (const platform of Object.keys(domains)) {
      if (stop()) break;
      try {
        const result = await read(db, platform, requireRunning, rows => snapshots.push(...rows));
        observations[platform] = { sessions: result.sessions, error: '' };
      } catch (error) {
        const missing = error.message.includes('需要唯一匹配');
        const reason = missing ? '请在求职 Chrome 中登录并打开唯一的消息页' :
          /fetch failed|CDP|ECONNREFUSED/.test(error.message) ? '求职 Chrome 连接失败，请检查 9333 端口' :
          '收件箱同步失败，请检查会话页面及绑定';
        observations[platform] = { error: reason };
      }
    }
  }
  const reason = stop();
  observations.global = { error: reason };
  return atomic(db, () => {
    for (const [platform, current] of Object.entries(observations)) {
      if (reason && platform !== 'global') continue;
      const previous = health[platform]?.error || '';
      const changed = previous !== current.error;
      if (changed) enqueue(db, 'health', platform, null, current.error, now);
      const since = changed ? now : health[platform]?.since ?? now;
      health[platform] = { ...current, since, at: now };
    }
    if (!reason) collect(db, now, snapshots);
    const next = Math.floor(now / tick) * tick + 5 * tick;
    db.prepare('UPDATE monitor_state SET last_at=?,next_at=?,health=? WHERE id=1')
      .run(now, next, JSON.stringify(health));
    const summary = reason ? '监控暂停' : Object.entries(observations).filter(([platform]) => platform !== 'global')
      .map(([platform, result]) => names[platform] + (result.error ? '待恢复' : result.sessions + ' 个会话')).join('，');
    return { summary, events: pendingEvents(db, !!reason) };
  });
}

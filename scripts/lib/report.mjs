import { history } from './ledger.mjs';

const funnel = ['delivered','read','replied','resume_requested','interview','rejected','offer'];

export function report(db, dimension = 'platform', days) {
  if (!['platform','direction','resume_version','keyword'].includes(dimension)) throw Error('未知报表维度');
  if (days !== undefined && !(Number(days) > 0)) throw Error('统计天数无效');
  const start = new Date();
  if (days !== undefined) {
    if (!Number.isSafeInteger(Number(days))) throw Error('统计天数需为正整数');
    start.setHours(0,0,0,0);
    start.setDate(start.getDate() - Number(days) + 1);
  }
  const since = days === undefined ? 0 : start.getTime();
  const groups = new Map();
  for (const job of db.prepare('SELECT * FROM applications').all()) {
    const events = history(db, job.id);
    const first = events.find(e => e.kind === 'delivered' && !e.needs_confirmation);
    if (!first || first.at < since) continue;
    const key = job[dimension] || '未标注';
    if (!groups.has(key)) groups.set(key, Object.fromEntries(funnel.map(kind => [kind, 0])));
    const group = groups.get(key);
    const observed = new Set(events.filter(e => e.at >= first.at && !e.needs_confirmation).map(e => e.kind));
    for (const kind of funnel) if (observed.has(kind)) group[kind]++;
    group.replyRate = group.replied / group.delivered;
    group.interviewRate = group.interview / group.delivered;
  }
  return Object.fromEntries(groups);
}

export function followups(db, now = Date.now()) {
  const candidates = db.prepare(`
    SELECT a.id,a.platform,a.thread,a.recruiter,a.company,a.title,max(e.at) last_at
    FROM applications a JOIN events e ON e.job=a.id
    WHERE a.thread IS NOT NULL AND a.recruiter IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM attempts WHERE job=a.id AND outcome='pending')
      AND NOT EXISTS (SELECT 1 FROM messages WHERE platform=a.platform AND thread=a.thread AND done=0)
      AND NOT EXISTS (SELECT 1 FROM messages WHERE platform=a.platform AND thread=a.thread AND needs_confirmation=1)
      AND NOT EXISTS (SELECT 1 FROM events WHERE job=a.id AND needs_confirmation=1)
      AND NOT EXISTS (SELECT 1 FROM review_queue WHERE platform=a.platform AND job_key=a.job_key AND status='open')
      AND NOT EXISTS (SELECT 1 FROM applications b JOIN events f ON f.job=b.id
                      WHERE b.platform=a.platform AND b.recruiter=a.recruiter AND f.kind='followup')
    GROUP BY a.id HAVING sum(kind='read' AND precision='exact' AND needs_confirmation=0)>0 AND sum(kind='delivered' AND precision IN ('exact','minute'))>0
      AND sum(kind IN ('replied','resume_requested','interview','rejected','offer','sent','followup'))=0
      AND max(CASE WHEN kind='read' AND precision='exact' AND needs_confirmation=0 THEN at END)>=max(CASE WHEN kind IN ('delivered','intro','read') THEN at END)
      AND sum(kind IN ('delivered','intro') AND precision IN ('date','inferred'))=0
      AND max(e.at)<=? ORDER BY last_at,a.id`).all(now - 48 * 3600000);
  const seen = new Set();
  return candidates.filter(row => {
    const key = row.platform + ':' + row.recruiter;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, 10);
}

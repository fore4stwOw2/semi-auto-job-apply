import { createServer } from 'node:http';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { atomic, dataDir, digest, getJob, history, importRows, openLedger } from '../lib/ledger.mjs';
import { rank } from '../lib/matching.mjs';
import { initProfile, readProfile, saveProfile } from '../lib/profile.mjs';
import { followups, report } from '../lib/report.mjs';
import { review } from '../lib/inbox.mjs';
import { doctor } from '../lib/doctor.mjs';
import { preview } from '../lib/preview.mjs';
import { seed } from './sample.mjs';

const assets = new Map([
  ['/', ['index.html', 'text/html']], ['/style.css', ['style.css', 'text/css']], ['/app.js', ['app.js', 'text/javascript']],
]);
const settings = ['cities', 'years', 'threshold', 'education', 'minMonthlyK', 'directions', 'exclude', 'graduationYear', 'freshGraduate'];
const subset = (value, keys) => Object.fromEntries(keys.filter(k => Object.hasOwn(value, k)).map(k => [k, value[k]]));

function parseAssessment(raw) {
  if (!raw) return null;
  let result;
  try {
    result = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!Number.isFinite(result?.score) || !['recommend', 'review', 'skip'].includes(result.verdict)) return null;
  for (const key of ['fit', 'gaps', 'reasons']) {
    if (!Array.isArray(result[key]) || !result[key].every(item => typeof item === 'string')) return null;
  }
  return result;
}

function state(db, directory, demo) {
  const jobs = db.prepare(`SELECT id, job_key, platform, company, title, city, salary, jd, direction,
    score, verdict, assessment, resume_version, keyword FROM applications ORDER BY id`).all();
  for (const job of jobs) {
    job.events = history(db, job.id).map(({ kind, at, needs_confirmation }) => ({ kind, at, needs_confirmation }));
    const assessment = parseAssessment(job.assessment);
    if (job.assessment != null && !assessment) {
      job.score = null;
      job.verdict = null;
    }
    job.assessment = assessment;
  }
  const messages = db.prepare(`SELECT id,job,platform,direction,category,body,at,done,needs_confirmation
    FROM messages WHERE done=0 OR needs_confirmation=1 ORDER BY at DESC`).all();
  const conflicts = db.prepare(`SELECT id,platform,kind,company,title,body FROM review_queue
    WHERE status='open' ORDER BY id DESC`).all();
  const profile = readProfile(directory);
  return {
    demo, jobs, messages, conflicts, followups: followups(db).map(row => row.id),
    profile: subset(profile, settings), version: digest(JSON.stringify(profile)),
    report: report(db),
  };
}

function action(db, directory, input) {
  switch (input.action) {
    case 'settings': {
      const current = readProfile(directory);
      if (input.version !== digest(JSON.stringify(current))) throw Error('配置已变化，请刷新后再保存');
      saveProfile(directory, { ...current, ...subset(input.profile, settings) });
      break;
    }
    case 'import': {
      if (!Array.isArray(input.jobs) || !input.jobs.length) throw Error('请导入岗位数组');
      const fields = ['platform', 'job_key', 'company', 'title', 'city', 'salary', 'keyword', 'jd', 'requirements'];
      importRows(db, input.jobs.map(row => subset(row, fields)));
      break;
    }
    case 'score': rank(db, readProfile(directory)); break;
    case 'resolve-review': {
      const result = db.prepare("UPDATE review_queue SET status='done' WHERE id=? AND status='open' AND kind=?")
        .run(input.id, input.kind);
      if (!result.changes) throw Error('该复核项已变化，请刷新');
      break;
    }
    case 'review':
    case 'done': {
      const item = db.prepare('SELECT * FROM messages WHERE id=?').get(input.id);
      if (!item || item.category !== input.previous || item.needs_confirmation !== input.pending || item.done !== input.done) {
        throw Error('该消息已更新，请刷新后再处理');
      }
      if (input.action === 'review') review(db, item.id, input.category);
      else {
        if (item.needs_confirmation) throw Error('请先核对消息分类');
        db.prepare('UPDATE messages SET done=1 WHERE id=?').run(item.id);
      }
      break;
    }
    default: throw Error('不支持该操作');
  }
}

async function parse(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > 2 * 1024 * 1024) throw Error('单次导入上限 2 MB');
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString());
}

export function workbench({ demo = false, directory = dataDir } = {}) {
  if (demo) directory = mkdtempSync(join(tmpdir(), 'jobs-web-'));
  const db = openLedger(directory);
  if (demo) seed(db, directory);
  else initProfile(directory);
  const server = createServer(async (req, res) => {
    const host = '127.0.0.1:' + server.address().port;
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Security-Policy', "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
    res.setHeader('X-Content-Type-Options', 'nosniff');
    function json(value, code = 200) {
      res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(value));
    }
    if (req.headers.host !== host || (req.headers.origin && req.headers.origin !== 'http://' + host)) {
      return json({ error: '仅允许本地工作台访问' }, 403);
    }
    try {
      if (req.method === 'GET' && req.url === '/favicon.ico') {
        res.writeHead(204);
        return res.end();
      }
      if (req.method === 'GET' && assets.has(req.url)) {
        const [file, type] = assets.get(req.url);
        const body = readFileSync(new URL(file, import.meta.url));
        res.writeHead(200, { 'Content-Type': type + '; charset=utf-8' });
        return res.end(body);
      }
      if (req.url !== '/api' || req.method !== 'POST' || req.headers.origin !== 'http://' + host
          || req.headers['content-type'] !== 'application/json') return json({ error: '未知请求' }, 404);
      const input = await parse(req);
      if (input.action === 'doctor') return json(await doctor({ directory, offline: demo }));
      if (input.action === 'preview') {
        return json(preview(db, getJob(db, input.id), input.operation, input.message, directory));
      }
      return json(atomic(db, () => {
        if (input.action === 'report') return report(db, input.dimension, input.days);
        if (input.action !== 'state') action(db, directory, input);
        return state(db, directory, demo);
      }));
    } catch (error) {
      json({ error: error.message }, 400);
    }
  });
  server.once('close', () => {
    db.close();
    if (demo) rmSync(directory, { recursive: true, force: true });
  });
  return server;
}

export function start(args) {
  if (args.some(arg => arg !== '--demo')) throw Error('用法：web [--demo]');
  const server = workbench({ demo: args.includes('--demo') });
  server.listen(0, '127.0.0.1', () => {
    console.log('求职工作台 http://127.0.0.1:' + server.address().port + '   按 Ctrl+C 退出');
  });
  process.once('SIGINT', () => server.close());
  process.once('SIGTERM', () => server.close());
}

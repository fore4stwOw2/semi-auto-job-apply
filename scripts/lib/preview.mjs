import { DatabaseSync } from 'node:sqlite';
import { join } from 'node:path';
import { checkOperation, checkStop } from './guard.mjs';
import { checkPlatform, dataDir, findJob, getJob, required } from './ledger.mjs';
import { readMessage } from './apply.mjs';
import { bossUrl } from './search.mjs';
import { assess } from './matching.mjs';
import { readProfile } from './profile.mjs';

export function preview(db, job, action, message, directory = dataDir) {
  if (!['apply', 'greet', 'send'].includes(action)) throw Error('预览操作应为 apply、greet 或 send');
  const { id, platform, job_key, title, company, city, salary, resume_version } = job;
  const assessment = assess(job, readProfile(directory));
  const greeting = { boss: '立即沟通', liepin: '聊一聊', zhilian: '立即投递' };
  const steps = action === 'send' ? ['核对绑定会话', '发送回复'] : [greeting[platform]];
  if (action === 'apply') steps.push('核对会话', '发送介绍语');
  const kind = action === 'send' ? 'sent' : platform === 'liepin' ? 'opened' : 'delivered';
  let blocked = null;
  try {
    checkStop(null, directory);
    if (!company || !title) throw Error('请补齐公司和岗位名称');
    checkOperation(db, id, kind, message);
    if (action === 'apply') required(message, '介绍语');
  } catch (error) {
    blocked = error.message;
  }
  return {
    dryRun: true, action, target: { id, platform, job_key, title, company, city, salary },
    resume: { recorded: resume_version, suggested: assessment.suggested_resume },
    message, steps, blocked, assessment, liveCheck: '执行时仍需核对平台页面、身份和回执',
  };
}

function resolveTarget(db, action, args) {
  if (action === 'send' || /^\d+$/.test(args[0])) {
    return { job: getJob(db, args[0]), file: args[1] };
  }
  const [platform, query] = args;
  checkPlatform(platform);
  if (platform === 'boss') {
    const [, , companyKeyword, messageFile] = args;
    if (action === 'apply') required(companyKeyword, '公司关键词');
    const { key } = bossUrl(query);
    const job = findJob(db, platform, key);
    if (!job || job.job_key !== key || (companyKeyword && !job.company?.includes(companyKeyword))) throw Error('本地岗位或公司关键词不匹配');
    return { job, file: messageFile };
  }
  const [, , title, company, extra, file] = args;
  required(query, '搜索词');
  required(title, '岗位名称');
  required(company, '公司名称');
  const matches = db.prepare('SELECT * FROM applications WHERE platform=? AND keyword=?').all(platform, query)
    .filter(row => row.title?.includes(title) && row.company?.includes(company)
      && (platform !== 'liepin' || !extra || [row.title, row.company, row.jd, row.salary, row.city].some(field => field?.includes(extra))));
  if (matches.length !== 1) throw Error('本地岗位无法唯一匹配，请用 dry-run 岗位ID 消息文件');
  return { job: matches[0], file: platform === 'liepin' ? file : extra };
}

export function dryRun(args) {
  const command = args[0] === 'dry-run' ? args.slice(1) : args;
  const [first, ...rest] = command.filter(arg => arg !== '--dry-run');
  const byId = /^\d+$/.test(first);
  const action = byId ? 'apply' : first;
  if (!['apply', 'send', 'greet'].includes(action)) throw Error('用法：dry-run [apply|greet|send] 岗位ID [消息文件]');
  const db = new DatabaseSync(join(dataDir, 'ledger.db'), { readOnly: true });
  try {
    db.exec('BEGIN');
    const { job, file } = resolveTarget(db, action, byId ? [first, ...rest] : rest);
    return preview(db, job, action, file && action !== 'greet' ? readMessage(file) : '');
  } finally {
    db.close();
  }
}

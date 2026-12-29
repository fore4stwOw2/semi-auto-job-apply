import { readFileSync } from 'node:fs';
import { atomic, digest, getJob, isExcluded, record, setResumeVersion } from './ledger.mjs';
import { chatPage, panel, previews, recipient } from './chat.mjs';
import { requireRunning } from './monitor.mjs';
import { salaryK } from './matching.mjs';

export function explicitRequest(body) {
  const compact = body.replace(/\s/g, '');
  return /^(?:您好|你好)?[，,！!]*(?:请问|麻烦|辛苦|请|您|你|能否|方便|可以|能|帮忙|给我|是否|想请)*(?:发|发送|提供|给)(?:给我|我|一下|下|来|一份|份|您|你|的|个人|最新|附件|电子版|PDF)*简历(?:过来|给我|看看|一下|吗|么|呢|可以吗|谢谢|[?？。！!~，,])*$/i.test(compact)
    || /^我想要一份[您你]的(?:附件)?简历[，,][您你]是否同意[?？]?$/.test(compact);
}

export function eligibility(db, message, profile) {
  if (!message || message.done || message.direction !== 'in' || message.category !== 'resume_requested'
      || !explicitRequest(message.body)) return '需要核实请求原文';
  if (!message.job) return '岗位尚未绑定';
  const job = getJob(db, message.job);
  if (!job.title || !job.company || /某|\.\.\.|…/.test(job.company) || !job.thread || !job.recruiter
      || job.platform !== message.platform || job.job_key !== message.job_key || job.job_key.startsWith('history_')
      || job.thread !== message.thread || job.recruiter !== message.recruiter) return '岗位或招聘方身份待核对';
  const company = job.company.normalize('NFKC').replace(/\s/g, '').toLowerCase();
  const protectedCompany = db.prepare("SELECT company FROM exclusions WHERE platform=? AND title='' AND reason LIKE '现公司%'")
    .all(job.platform).some(row => company.includes(row.company.normalize('NFKC').replace(/\s/g, '').toLowerCase()));
  if (protectedCompany || isExcluded(db, job.platform, job.company, job.title)) return '已屏蔽公司或岗位';
  const monthly = salaryK(job.salary || '');
  const minimum = Math.max(10, profile.minMonthlyK ?? 10);
  if (!Number.isFinite(minimum) || !Number.isFinite(monthly) || monthly < minimum || monthly > 1000) return '薪资下限待核实或低于要求';
  if (!profile.resumes?.[job.direction] || !Object.hasOwn(profile.resumes, job.direction)) return '简历方向待确认';
  if (job.resume_version || db.prepare("SELECT 1 FROM events WHERE job=? AND kind IN ('rejected','offer')").get(job.id)) return '已记录简历或岗位已结束';
  if (db.prepare("SELECT 1 FROM attempts WHERE outcome='pending'").get()) return '有待核实操作';
  if (db.prepare("SELECT 1 FROM review_queue WHERE platform=? AND status='open' AND (job_key=? OR company=?)")
    .get(job.platform, job.job_key, job.company)) return '岗位存在身份冲突';
  if (db.prepare(`SELECT 1 FROM messages WHERE platform=? AND thread=? AND id<>? AND
    (at>? OR (at=? AND id>?) OR category='rejected' OR (category='resume_requested' AND done=1))`)
    .get(job.platform, job.thread, message.id, message.at, message.at, message.id)) return '会话已有后续消息或处理记录';
  return null;
}

export function attachmentFor(job, profile, mappings) {
  if (job.platform !== 'boss') return null;
  const asset = mappings[job.platform]?.[job.direction];
  if (!asset?.name || !asset.sha256) return null;
  const pdf = readFileSync(profile.resumes[job.direction]);
  if (digest(pdf) !== asset.sha256 || pdf.subarray(0, 5).toString() !== '%PDF-') return null;
  return { name: asset.name, prefix: asset.name.slice(0, 6), salary: job.salary,
    size: (pdf.length / 1024).toFixed(1) + 'KB' };
}

function selectRequest({ thread, recruiter, key, body }, { all, propsOf, text }) {
  const rows = all('.friend-content-warp,.friend-content').filter(node => !node.parentElement.closest('.friend-content-warp,.friend-content'));
  const matches = rows.filter(node => {
    const source = propsOf(node).source;
    return source?.uniqueId === thread && source.encryptBossId === recruiter && source.encryptJobId === key
      && source.lastIsSelf === false && (source.lastText || text(node.querySelector('.last-msg-text'))).trim() === body;
  });
  if (matches.length !== 1) throw Error('未匹配唯一会话');
  if (all('.chat-input[contenteditable=true],textarea').some(node => text(node) || node.value?.trim())) throw Error('当前会话有草稿');
  matches[0].click();
  return true;
}

async function sendAttachment(job, message, attachment, reserve) {
  await chatPage(job.platform, async page => {
    const rows = await page.run(previews, { platform: job.platform });
    const matches = rows.filter(row => row.thread === job.thread && row.recruiter === job.recruiter
      && row.job_key === job.job_key && row.direction === 'in' && row.body.trim() === message.body
      && row.at && Math.abs(row.at - message.at) <= 1000);
    if (matches.length !== 1) throw Error('最新请求不匹配');
    const args = { platform: job.platform, job: recipient(job), message: message.body,
      attachment: { ...attachment, requestAt: message.at, requestId: matches[0].message_id } };
    if (job.platform === 'boss') {
      await page.run(selectRequest, { thread: job.thread, recruiter: job.recruiter, key: job.job_key, body: message.body });
      await page.wait(({ thread }, { one }) => one('.chat-record')?.__vue__?.$data?.boss?.uniqueId === thread,
        { thread: job.thread }, '切换目标会话');
      await page.run(panel, { ...args, step: 'resume-open' });
    }
    await page.wait(panel, { ...args, step: 'resume-select' }, '唯一匹配的附件');
    await page.wait(panel, { ...args, step: 'resume-ready' }, '核对选中附件');
    reserve();
    if (!await page.run(panel, { ...args, step: 'resume-send' })) throw Error('未确认点击');
    await page.wait(panel, { ...args, step: 'resume-receipt' }, '平台附件回执');
  }, requireRunning);
}

export async function processResume(db, event, message, profile, mappings, send = sendAttachment) {
  const blocked = eligibility(db, message, profile);
  if (event.attempt) return '已有附件操作，请核对回执';
  if (blocked) return blocked;
  const job = getJob(db, message.job);
  const attachment = attachmentFor(job, profile, mappings);
  if (!attachment) return '平台附件版本待核对';
  const fingerprint = digest('resume:' + job.platform + ':' + job.thread + ':' + attachment.name);
  if (db.prepare("SELECT 1 FROM attempts WHERE fingerprint=? AND outcome<>'failed'").get(fingerprint)) return '已经尝试发送此附件，请核对历史';
  let attempt;
  try {
    await send(job, message, attachment, () => atomic(db, () => {
      requireRunning();
      if (!db.prepare('SELECT enabled FROM monitor_state WHERE id=1').get().enabled) throw Error('监控已暂停');
      const fresh = db.prepare('SELECT * FROM messages WHERE id=?').get(message.id);
      if (eligibility(db, fresh, profile) || fresh.job !== job.id || fresh.body !== message.body
          || JSON.stringify(getJob(db, job.id)) !== JSON.stringify(job)) throw Error('岗位或请求有变化');
      attempt = db.prepare("INSERT INTO attempts(job,kind,at,fingerprint) VALUES(?,'sent',?,?)")
        .run(job.id, Date.now(), fingerprint).lastInsertRowid;
      const lock = db.prepare('UPDATE monitor_events SET attempt=? WHERE id=? AND attempt IS NULL AND result IS NULL')
        .run(attempt, event.id);
      if (!lock.changes) throw Error('已处理');
    }));
    return atomic(db, () => {
      const updated = db.prepare("UPDATE attempts SET outcome='confirmed' WHERE id=? AND outcome='pending' RETURNING at").get(attempt);
      if (!updated) throw Error('操作待核实');
      setResumeVersion(db, job.id, attachment.name);
      record(db, job.id, 'sent', updated.at, 'attempt:' + attempt);
      // Delivery confirms the attachment only. Classification still needs human review.
      db.prepare('UPDATE messages SET done=1 WHERE id=?').run(message.id);
      return '已发送并核验 ' + attachment.name;
    });
  } catch {
    return attempt ? '操作 ' + attempt + ' 回执待核实，禁止重发' : '会话、薪资或附件未通过页面核验，请人工处理';
  }
}

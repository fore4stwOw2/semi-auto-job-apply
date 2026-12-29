import { execFileSync } from 'node:child_process';
import { draft } from './matching.mjs';
import { names, status, stopReason } from './monitor.mjs';
import { processResume } from './resume.mjs';

const topics = [
  [/现场面试|线下面试|到场面试/, '异地现场面试，询问能否先视频初面'],
  [/面试|电话沟通/, '面试时间与形式，请对方提供可选时段'],
  [/待遇|薪资|年薪|月薪/, '薪酬结构，询问固定工资与绩效构成'],
  [/到岗|入职/, '到岗时间，需先核实工作交接安排'],
  [/外包|驻场/, '外包安排，询问签约主体、项目周期与地点'],
  [/经验|经历|项目|技术栈/, '项目经验，请对方明确希望了解的具体工作环节'],
];

export function suggest(topic, program) {
  if (!program) return '';
  const instruction = '给正在求职的人写一条简短、礼貌的中文澄清问题。只输出建议回复原文，限80字。不可承诺时间、地点、金额或接受条件，不编造任何经历。场景为' + topic;
  try {
    const result = execFileSync(program, ['-p', '--tools', '', '--strict-mcp-config', '--disable-slash-commands',
      '--no-session-persistence', '--output-format', 'json'], {
      input: instruction, encoding: 'utf8', timeout: 45_000, maxBuffer: 512_000, stdio: ['pipe','pipe','ignore'],
    });
    const answer = JSON.parse(result);
    if (!answer.is_error && typeof answer.result === 'string' && answer.result.length <= 120) return answer.result.trim();
  } catch {}
  return '';
}

function short(value, length = 180) {
  return String(value || '').replace(/\s+/g, ' ').trim().slice(0, length);
}

function suggestion(db, profile, message, generate) {
  const topic = topics.find(([pattern]) => pattern.test(message.body))?.[1];
  if (!topic) return '';
  if (!/面试|沟通|待遇|薪酬/.test(topic)) {
    try {
      const answer = draft(db, profile, message.id);
      if (answer.draft && answer.sources.length) return answer.draft;
    } catch {}
  }
  return generate(topic);
}

export async function handle(db, eventId, { run, profile, mappings, generate = () => '', send, stop = stopReason }) {
  const event = db.prepare('SELECT * FROM monitor_events WHERE id=?').get(eventId);
  if (!event) throw Error('找不到监控事件');
  if (event.result) return event.handled_run === run ? JSON.parse(event.result) : [];
  const platform = names[event.platform];
  const notices = [];
  function notify(title, text, fyi = false) {
    notices.push({ key: 'job-' + event.id, title: short(platform + ' ' + title, 150), text: short(text, 1200), fyi });
  }
  if (event.kind === 'health') {
    if (event.detail) notify('监控暂停，' + event.detail, event.detail, true);
    else notify('监控已恢复', '收件箱检查已恢复。', true);
  } else if (event.kind === 'review') {
    const item = db.prepare("SELECT * FROM review_queue WHERE id=? AND status='open'").get(event.ref);
    if (item) notify((item.company || '招聘方待核实') + ' 会话待核对',
      `${item.title || '岗位待核实'}，复核项 #${item.id}。${short(item.body)}。请核对招聘方和岗位，未发送。`);
  } else if (event.kind === 'message') {
    const message = db.prepare(`SELECT m.*,a.company,a.title,a.salary,a.resume_version FROM messages m
      LEFT JOIN applications a ON a.id=m.job WHERE m.id=? AND m.platform=?`).get(event.ref, event.platform);
    if (message && (!message.done || event.attempt)) {
      const preview = JSON.parse(event.detail || '{}');
      const position = [message.company || preview.company || '招聘方待核实',
        message.title || preview.title || '岗位待核实', message.salary || '薪资待核实'].join(' ');
      const detail = `消息 #${message.id}「${short(message.body)}」`;
      if (event.attempt) {
        const attempt = db.prepare('SELECT outcome FROM attempts WHERE id=?').get(event.attempt);
        const confirmed = attempt?.outcome === 'confirmed' && message.resume_version && message.done;
        notify(position, detail + (confirmed ? ' 已发送 ' + message.resume_version : ' 请核对附件操作 #' + event.attempt), !!confirmed);
      } else if (stop() || !status(db).enabled) {
        notify(position, detail + ' 监控暂停，请人工核对。');
      } else {
        if (message.category === 'resume_requested') {
          let outcome;
          try {
            outcome = await processResume(db, event, message, profile, mappings, send);
          } catch {
            outcome = '简历文件或版本核验失败，请人工处理';
          }
          const confirmed = outcome.startsWith('已发送');
          notify(position + (confirmed ? ' 已发简历' : ' 简历待核对'), detail + ' ' + outcome, confirmed);
        } else {
          const rejected = message.category === 'rejected';
          const answer = !rejected && message.direction === 'in' ? suggestion(db, profile, message, generate) : '';
          const action = rejected ? '疑似婉拒，请复核分类。' : '请确认如何回复。';
          notify(position + (rejected ? ' 招聘反馈' : ' 待回复'), detail + ' ' + action + (answer ? ' 未发送草稿「' + answer + '」' : ''), rejected);
        }
      }
    }
  }
  db.prepare('UPDATE monitor_events SET handled_run=?,result=? WHERE id=?').run(run, JSON.stringify(notices), event.id);
  return notices;
}

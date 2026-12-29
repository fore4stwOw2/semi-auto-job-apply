import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { openLedger, dataDir, domains } from './lib/ledger.mjs';
import { chatPage, previews } from './lib/chat.mjs';
import { initialize, names, poll, requireRunning, status, stopReason } from './lib/monitor.mjs';
import { readProfile } from './lib/profile.mjs';
import { handle, suggest } from './lib/monitor-events.mjs';

const [command, program] = process.argv.slice(2);
const readJson = path => JSON.parse(readFileSync(path, 'utf8'));
if (!existsSync(join(dataDir, 'ledger.db'))) throw Error('找不到求职账本');

function output(summary, receipt) {
  console.log(summary + '\n\n```agent-autoloop\n' + JSON.stringify(receipt) + '\n```');
}

async function probe() {
  const checks = [];
  for (const platform of Object.keys(domains)) {
    if (stopReason()) return 'STOP 已暂停检查';
    try {
      const rows = await chatPage(platform, page => page.run(previews, { platform }), requireRunning);
      checks.push(names[platform] + ' ' + rows.length);
    } catch (error) {
      checks.push(names[platform] + (error.message.includes('需要唯一匹配') ? ' 消息页不可用' : ' 读取失败'));
    }
  }
  return checks.join('，');
}

async function main(db) {
  initialize(db);
  if (command === 'enable' || command === 'disable') {
    db.prepare('UPDATE monitor_state SET enabled=?,next_at=0 WHERE id=1').run(Number(command === 'enable'));
  }
  if (['init','status','enable','disable'].includes(command)) {
    const state = status(db);
    const format = value => value ? new Date(value).toLocaleString('zh-CN', { hour12: false }) : '待检查';
    console.log({ enabled: !!state.enabled, last: format(state.last_at), next: format(state.next_at),
      pending: state.pending, health: state.health });
    return;
  }
  const run = process.env.AGENT_AUTOLOOP_RUN;
  if (!run || !process.env.AGENT_AUTOLOOP_CONTEXT) throw Error('需要中台调度上下文');
  const context = readJson(process.env.AGENT_AUTOLOOP_CONTEXT);
  if (!status(db).enabled && command === 'poll') {
    const manual = context.events.some(event => event.type === 'run.manual');
    console.log(manual && command === 'poll' ? '只读预检 ' + await probe() : '没事可做：监控未启用');
    return;
  }
  if (command === 'poll') {
    const { summary, events } = await poll(db);
    if (events.length) output(summary, { events });
    else console.log('没事可做：' + summary);
    return;
  }
  if (command !== 'handle') throw Error('未知监控命令');
  const profile = readProfile(dataDir, true);
  const mappingFile = join(dataDir, 'monitor-attachments.json');
  const mappings = existsSync(mappingFile) ? readJson(mappingFile) : {};
  const notice = [];
  for (const event of context.events) {
    if (event.source !== 'job-inbox' || !/^inbox-\d+$/.test(event.id)) continue;
    const eventId = Number(event.id.slice(6));
    notice.push(...await handle(db, eventId, { run, profile, mappings, generate: topic => suggest(topic, program) }));
  }
  if (notice.length) output('求职回复处理完成', { notice });
  else console.log('没事可做：没有待通知事项');
}

if (command === 'probe') {
  console.log(await probe());
} else {
  const db = openLedger();
  try {
    await main(db);
  } finally {
    db.close();
  }
}

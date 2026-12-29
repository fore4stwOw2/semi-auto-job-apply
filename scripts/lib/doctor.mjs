import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { listPages, CDP_BASE } from '../cdp_helpers.mjs';
import { dataDir, domains } from './ledger.mjs';
import { matchesHost } from './browser.mjs';
import { readProfile } from './profile.mjs';

function databaseStatus(file) {
  if (!existsSync(file)) throw Error('请先运行 node scripts/jobs.mjs init');
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    if (db.prepare('PRAGMA quick_check').get().quick_check !== 'ok') throw Error('账本完整性检查失败');
    for (const table of ['applications', 'events', 'attempts', 'messages', 'review_queue']) {
      db.prepare('SELECT id FROM ' + table + ' LIMIT 0').get();
    }
    return db.prepare("SELECT count(*) total FROM attempts WHERE outcome='pending'").get().total;
  } finally {
    db.close();
  }
}

export async function doctor({ directory = dataDir, pages = listPages, offline = false } = {}) {
  const checks = [];
  const add = (name, status, detail) => checks.push({ name, status, detail });
  add('Node.js', 'ok', process.version);
  try {
    const pending = databaseStatus(join(directory, 'ledger.db'));
    add('SQLite', pending ? 'warning' : 'ok', pending ? pending + ' 项操作待核实，请查看 pending' : '账本可读，完整性检查通过');
  } catch (error) {
    add('SQLite', 'error', error.message);
  }
  try {
    const profile = readProfile(directory, true);
    const configured = Object.keys(profile.directions).length > 0;
    add('profile.json', configured ? 'ok' : 'warning', configured ? '配置格式有效' : '请在求职偏好中添加方向和关键词');
  } catch (error) {
    add('profile.json', 'error', error.message);
  }
  const stopped = existsSync(join(directory, 'STOP'));
  add('STOP', stopped ? 'warning' : 'ok', stopped ? '存在暂停标记，请核对原因' : '未暂停');
  if (!offline) {
    let tabs;
    try {
      tabs = await pages();
      add('Chrome', 'ok', CDP_BASE);
    } catch {
      add('Chrome', 'warning', '请启动调试端口 9333 的 Chrome，本地功能可用');
    }
    for (const [platform, domain] of Object.entries(domains)) {
      const count = tabs?.filter(tab => URL.canParse(tab.url) && matchesHost(tab.url, domain)).length;
      const detail = count === undefined ? '连接后再检查' : count + ' 个标签页，登录状态需人工核实';
      add(platform, count === 1 ? 'ok' : 'warning', detail);
    }
  }
  return { ok: checks.every(item => item.status !== 'error'), checks };
}

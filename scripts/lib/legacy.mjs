import { basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { run } from './cli.mjs';

// Keep the old positional arguments at this boundary. All mutations go through run().
export function legacyArgs(name, args) {
  const [first, second, third] = args;
  switch (name) {
    case 'boss_apply':
    case 'boss_apply2': return ['apply', 'boss', ...args];
    case 'boss_greet':
    case 'boss_greet2': return ['greet', 'boss'];
    case 'boss_finish':
    case 'boss_finish2':
    case 'boss_send': return ['send-bound', 'boss', second, first, third];
    case 'boss_jd_batch':
    case 'boss_jd_batch2': return ['jd', ...args];
    case 'boss_search3': return ['search', 'boss', ...args];
    case 'click_and_toast':
    case 'click_greet_any':
    case 'click_greet_now':
    case 'greet_js': return ['greet-current', first];
    case 'send_wait': return ['send-draft'];
    case 'watch_reply': return ['inbox', 'boss'];
    case 'liepin_apply': return ['apply', 'liepin', ...args];
    case 'liepin_search': return ['search', 'liepin', first];
    case 'liepin_type_send': return ['send-bound', 'liepin', first];
    case 'liepin_send_current': return ['send-text', 'liepin', first];
    case 'zhilian_search': return ['search', 'zhilian', first];
    case 'zhilian_send_msg': return ['send-bound', 'zhilian', first];
    case 'zhilian_apply': return ['greet', 'zhilian', ...args];
    case 'zhilian_apply2': return ['apply', 'zhilian', ...args];
    default: throw Error('未知兼容脚本，请使用 scripts/jobs.mjs --help');
  }
}

export function runLegacy(url) {
  const name = basename(fileURLToPath(url), '.mjs');
  const args = process.argv.slice(2);
  const command = legacyArgs(name, args.filter(value => !value.startsWith('--dry')));
  const flags = args.filter(value => value.startsWith('--dry'));
  return run(...command, ...flags);
}

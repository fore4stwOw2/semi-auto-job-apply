import { connectPage, listPages, sleep } from '../cdp_helpers.mjs';
import { domains, checkPlatform } from './ledger.mjs';
import { checkStop } from './guard.mjs';

export function matchesHost(url, domain) {
  const { protocol, hostname } = new URL(url);
  return protocol === 'https:' && (hostname === domain || hostname.endsWith('.' + domain));
}

// Executed inside the page, including the guard and action in one evaluation.
function guarded(domain, task, args) {
  const visible = el => el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden';
  const all = (selector, root = document) => [...root.querySelectorAll(selector)].filter(visible);
  const one = (selector, root) => {
    const nodes = all(selector, root);
    if (nodes.length > 1) throw Error('页面匹配到多个 ' + selector);
    return nodes[0];
  };
  const text = el => (el?.innerText || el?.textContent || '').trim();
  const warning = document.body?.innerText.match(/安全验证|滑块验证|拖动滑块|短信验证|重新登录|请先登录|登录已失效|今日剩余沟通次数|今日.{0,8}(沟通|投递).{0,6}(上限|用完)|操作过于频繁/);
  if (warning || /\/(login|verify|captcha|security-check)(\/|$)/i.test(location.pathname) || all('iframe[src*="captcha"], .captcha, .geetest_panel').length) {
    return { stop: warning?.[0] || '需要登录或验证' };
  }
  if (!matchesHost(location.href, domain)) throw Error('当前页面域名与平台不符');
  function identity(root) {
    if (!root) return null;
    const id = root.dataset.jobId || root.dataset.jobKey;
    if (id) return id;
    const props = propsOf(root);
    const position = props.jobDetail?.detailedPosition;
    const number = props.job?.number || position?.positionNumber || position?.number || props.session?.jobNumber;
    if (number) return String(number);
    const link = root.querySelector('a[href*="/job_detail/"],a[href*="/jobdetail/"],a[href*="/job/"]');
    const match = link?.pathname.match(/^\/(?:job_detail|jobdetail|job)\/([\w-]+)(?:\.s?html?)?$/);
    if (match) return match[1];
    for (const node of root.querySelectorAll('[data-tlg-ext]')) {
      try {
        const data = JSON.parse(decodeURIComponent(node.dataset.tlgExt));
        if (data.jobId) return String(data.jobId);
      } catch { /* unrelated tracking data */ }
    }
    return null;
  }
  // Only inspect props belonging to this rendered row and its immediate component.
  function propsOf(node) {
    const vue = node?.__vue__?.$props || node?.__vueParentComponent?.props;
    if (vue) return vue;
    const key = Object.keys(node || {}).find(k => k.startsWith('__reactInternalInstance') || k.startsWith('__reactFiber'));
    return node?.[key]?.return?.memoizedProps || {};
  }
  return { value: task(args, { all, one, text, identity, propsOf }) };
}

export function expression(platform, task, args) {
  return `(() => {const matchesHost = ${matchesHost}; return (${guarded})(${JSON.stringify(domains[platform])}, ${task}, ${JSON.stringify(args)})})()`;
}

export async function withPage(platform, action, filter = () => true, beforeRead) {
  checkPlatform(platform);
  beforeRead?.();
  checkStop();
  const tabs = (await listPages()).filter(t => matchesHost(t.url, domains[platform]) && filter(t.url));
  if (tabs.length !== 1) throw Error(platform + ' 需要唯一匹配的已登录标签页，当前 ' + tabs.length);
  const c = await connectPage(p => p.id === tabs[0].id);
  async function run(task, args = {}) {
    beforeRead?.();
    checkStop();
    const result = await c.evaluate(expression(platform, task, args));
    if (result.stop) checkStop(result.stop);
    return result.value;
  }
  async function wait(task, args, label, timeout = 12000) {
    const deadline = Date.now() + timeout;
    do {
      const result = await run(task, args);
      if (result) return result;
      await sleep(300);
    } while (Date.now() < deadline);
    throw Error('等待超时：' + label);
  }
  async function navigate(url) {
    if (!matchesHost(url, domains[platform])) throw Error('目标域名与平台不符');
    await run(() => true);
    const result = await c.send('Page.navigate', { url });
    if (result.errorText) throw Error(result.errorText);
    await wait(({ path, query }) => {
      const params = new URLSearchParams(location.search);
      const matched = location.pathname === path || (path === '/web/geek/job' && location.pathname === '/web/geek/jobs');
      return matched && document.readyState !== 'loading'
        && query.every(([key, value]) => params.get(key) === value);
    }, { path: new URL(url).pathname, query: [...new URL(url).searchParams].filter(([key]) =>
      ['query','city','key','kw'].includes(key)) }, '页面加载');
  }
  try {
    return await action({ run, wait, navigate });
  } finally {
    c.close();
  }
}

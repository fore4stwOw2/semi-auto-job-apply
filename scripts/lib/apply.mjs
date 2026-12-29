import { readFileSync } from 'node:fs';
import { atomic, findJob, getJob, required, saveJob } from './ledger.mjs';
import { withPage } from './browser.mjs';
import { cards, search, bossUrl } from './search.mjs';
import { chatPage, panel, recipient, selectBoss, sendMessage } from './chat.mjs';
import { perform } from './guard.mjs';

export const readMessage = path => required(readFileSync(required(path, '消息文件'), 'utf8'), '消息正文');

export function detail({ platform, key, title, company, step }, { all, one, text, identity }) {
  const boss = platform === 'boss';
  const liepin = platform === 'liepin';
  if (!(boss && step === 'inspect') && (!title?.trim() || !company?.trim())) throw Error('缺少岗位名称或公司');
  if (boss) {
    if (location.pathname !== '/job_detail/' + key + '.html') throw Error('岗位路径变化');
    const currentTitle = text(one('.job-banner h1'));
    const currentCompany = text(one('.sider-company .company-info .company-name') || one('.sider-company .company-info a'));
    if (!currentTitle || !currentCompany) return null;
    if (step === 'inspect') return { title: currentTitle, company: currentCompany };
    if (currentTitle !== title || currentCompany !== company) throw Error('岗位名称或公司已变化');
  }
  const root = boss ? document : one(liepin ? '.search-job-detail-card' : '.job-detail-summary');
  if (!root) return null;
  if (!boss) {
    const summary = text(root);
    if (!summary.includes(title) || !summary.includes(company)) return null;
  }
  const actual = boss ? key : identity(root) || root.__vue__?.$props?.jobDetail?.detailedPosition?.number
    || root.__vueParentComponent?.props?.jobDetail?.detailedPosition?.number;
  if (!actual || actual !== key) return null;
  const selector = boss ? 'a.btn-startchat,button.btn-startchat' : liepin ? 'button' : '.job-detail-summary__apply';
  const label = boss ? /^立即沟通$/ : liepin ? /^聊一聊$/ : /^(立即投递|投递简历)$/;
  const buttons = all(selector, root).filter(b => label.test(text(b)) && !b.matches(':disabled,.disabled,[aria-disabled=true]'));
  const success = boss ? /^(已发送|沟通已发送|招呼已发送)$/ : /投递成功|已投递/;
  const receipt = all('[role=status],.toast,.message-tip,.deliver-greeting-modal,.job-detail-summary__apply,.btn-startchat,.dialog-title,.dialog-con,.message-item .status.success').some(n => success.test(text(n)));
  if (step === 'receipt') return receipt;
  if (receipt) throw Error('页面已有投递回执，请核实');
  if (buttons.length !== 1) return null;
  if (step === 'click') buttons[0].click();
  return true;
}

async function applyOnce(db, page, job, args, message, chatKeyword) {
  const { platform } = job;
  await page.wait(detail, args, '核对岗位 ID、详情与操作按钮');
  await perform(db, job, platform === 'liepin' ? 'opened' : 'delivered', '', async () => {
    if (!await page.run(detail, { ...args, step: 'click' })) throw Error('岗位已变化');
    if (platform === 'liepin') {
      // Opening the composer alone proves no delivery. Confirm after the intro receipt.
      await page.wait(panel, { platform, job: recipient(job), step: 'inspect' }, '猎聘会话');
    } else {
      await page.wait(detail, { ...args, step: 'receipt' }, '投递回执');
    }
  });
  if (!message) return { id: job.id, kind: 'delivered' };
  if (platform === 'boss') {
    await page.navigate('https://www.zhipin.com/web/geek/chat');
    await selectBoss(page, chatKeyword);
  } else if (platform === 'zhilian') {
    await page.wait((_, { all, text }) => {
      const buttons = all('.deliver-greeting-modal button').filter(b => text(b) === '继续沟通');
      if (buttons.length !== 1) return false;
      buttons[0].click();
      return true;
    }, {}, '继续沟通');
  }
  return sendMessage(db, page, job, message, 'intro');
}

export async function apply(db, platform, args, greetOnly = false, currentUrlPart = '') {
  if (platform === 'boss') {
    const [href, company, file] = args;
    const target = greetOnly && !href ? null : bossUrl(href);
    const message = greetOnly ? null : readMessage(file);
    const keyword = greetOnly && company == null ? null : required(company, '公司关键词');
    return withPage(platform, async page => {
      const { key, url } = target || bossUrl(await page.run(() => location.href));
      if (target) await page.navigate(url);
      const info = await page.wait(detail, { platform, key, step: 'inspect' }, '核对公司与岗位');
      if (keyword && !info.company.includes(keyword)) throw Error('公司关键词与岗位详情不符');
      const job = atomic(db, () => {
        const known = findJob(db, platform, key);
        // A fuzzy match can flag a duplicate, but cannot authorize a greeting.
        if (known?.company && known.company !== info.company) throw Error('公司与岗位账本不符');
        if (known?.title && known.title !== info.title) throw Error('职位与岗位账本不符');
        return saveJob(db, { platform, job_key: key, ...info }, { preserve: true });
      });
      return applyOnce(db, page, job, { platform, key, ...info }, message, keyword);
    }, url => target ? !url.includes('/web/geek/chat') : url.includes('/job_detail/') && url.includes(currentUrlPart));
  }
  const [keyword, title, company, extra] = args;
  required(title, '岗位名称');
  required(company, '公司名称');
  const message = greetOnly ? null : readMessage(args[platform === 'liepin' ? 4 : 3]);
  return withPage(platform, async page => {
    const { out } = await search(db, page, platform, keyword);
    const matches = out.filter(item => item.title.includes(title) && item.txt.includes(company)
      && (platform !== 'liepin' || !extra || item.txt.includes(extra)));
    if (matches.length !== 1 || !matches[0].id || matches[0].review || matches[0].contacted) throw Error('需要唯一匹配且含岗位 ID 的卡片');
    const job = getJob(db, matches[0].id);
    const key = job.job_key;
    if (!job.company || !job.title) throw Error('缺少职位或公司，无法核对历史记录');
    await page.run(cards, { platform, select: key });
    return applyOnce(db, page, job, { platform, key, title: job.title, company: job.company }, message);
  });
}

export function sendBound(db, platform, message, keyword, expect) {
  return chatPage(platform, async page => {
    if (keyword) await selectBoss(page, keyword, expect);
    const state = await page.wait(panel, { platform }, '当前会话');
    const job = db.prepare('SELECT * FROM applications WHERE platform=? AND thread=? AND recruiter=?')
      .get(platform, state.thread || '', state.recruiter || '');
    if (!job) throw Error('请先核对当前会话并用 bind 绑定招聘者');
    const prefilled = message === null;
    if (prefilled) message = await page.run(panel, { platform, job: recipient(job), step: 'draft' });
    return sendMessage(db, page, job, message, 'sent', prefilled);
  });
}

import { matchesHost, withPage } from './browser.mjs';
import { atomic, historicalMatches, isExcluded, required, saveJob } from './ledger.mjs';

export function bossUrl(href) {
  const url = new URL(required(href, '岗位路径'), 'https://www.zhipin.com');
  const key = url.pathname.match(/^\/job_detail\/([\w-]+)\.html$/)?.[1];
  if (!matchesHost(url.href, 'zhipin.com') || !key) throw Error('BOSS 岗位路径无效');
  return { url: url.href, key };
}

export function cards({ platform, select }, { all, text, identity }) {
  const selector = { boss: 'li.job-card-box,li.job-card-wrapper', liepin: '.job-list-item', zhilian: '.job-card' }[platform];
  const nodes = all(selector);
  if (!nodes.length) return all('.empty-result,.no-result,.search-empty').length ? { n: 0, out: [] } : null;
  const out = nodes.map(card => {
    const titleEl = card.querySelector({ boss: 'a.job-name, a[href*="/job_detail/"]', liepin: '.jobTitleBox [title],span[title]', zhilian: '.vue-clamp__text' }[platform]);
    const title = titleEl?.getAttribute('aria-label') || titleEl?.title || text(titleEl);
    const salary = card.querySelector('.job-salary,.job-card__salary,.job-salary-text');
    const sal = [salary?.textContent, text(salary)].find(value => /\d/.test(value))?.trim() || text(salary);
    const comp = text(card.querySelector('.company-name,.job-card__company-name,.company-info .name,.boss-name,.companyName'))
      || (platform === 'liepin' ? card.querySelectorAll('span[title]')[1]?.title : '');
    const txt = text(card).replace(/\s+/g, ' ').slice(0, 240);
    const tags = all('.tag-list li', card).map(text).join('/');
    const city = text(card.querySelector('.job-area,.job-card__location,.job-dq,.company-location'));
    return { title, name: title, href: titleEl?.getAttribute('href'), sal, comp, tags, txt, city, jobId: identity(card) };
  });
  if (select) {
    const matches = nodes.filter((_, i) => out[i].jobId === select);
    if (matches.length !== 1) throw Error('岗位列表发生变化');
    const node = matches[0];
    const target = platform === 'liepin' ? node.querySelector('span[title]') : node;
    if (!target) throw Error('缺少职位标题');
    target.click();
    return true;
  }
  return { n: out.length, out };
}

export async function search(db, page, platform, keyword, city = '100010000') {
  const query = encodeURIComponent(required(keyword, '关键词'));
  const urls = {
    boss: `https://www.zhipin.com/web/geek/job?query=${query}&city=${encodeURIComponent(city)}`,
    liepin: `https://www.liepin.com/zhaopin/?key=${query}`,
    zhilian: `https://www.zhaopin.com/jobs/?kw=${query}`,
  };
  await page.navigate(urls[platform]);
  const result = await page.wait(cards, { platform }, '岗位列表');
  atomic(db, () => {
    for (const item of result.out) {
      const excluded = isExcluded(db, platform, item.comp, item.title);
      if (excluded) { item.excluded = excluded.reason; continue; }
      if (!item.jobId) continue;
      const experienceTag = item.tags.match(/(?:\d+\s*[-~至]\s*\d+|不限|经验不限|应届|在校)(?:年|毕业生|学生)?/i)?.[0];
      const educationTag = item.tags.match(/博士|硕士|本科|大专|高中/)?.[0];
      const requiredYears = experienceTag?.match(/^(\d+)/)?.[1];
      const row = { platform, job_key: item.jobId, keyword, title: item.title, company: item.comp, salary: item.sal, city: item.city,
        card_requirements: { ...(requiredYears ? { minYears: Number(requiredYears) } : {}),
          ...(educationTag ? { education: educationTag } : {}),
          ...(experienceTag && /应届|在校/.test(experienceTag) ? { campusOnly: true } : {}) } };
      const duplicates = historicalMatches(db,row);
      if (duplicates.length > 1) {
        db.prepare('INSERT OR IGNORE INTO review_queue(platform,kind,job_key,company,title,body,source) VALUES(?,?,?,?,?,?,?)')
          .run(platform,'duplicate_history',item.jobId,item.comp,item.title,'多个历史岗位匹配，先人工确认','duplicate-history:'+platform+':'+item.jobId);
        item.review = '多个历史岗位匹配';
        continue;
      }
      const saved = saveJob(db, row, { preserve: true });
      item.contacted = !!db.prepare('SELECT 1 FROM events WHERE job=?').get(saved.id);
      item.id = saved.id;
      if (historicalMatches(db,row).length) item.review = '疑似重复，需核实岗位 ID';
    }
  });
  return result;
}

export async function readJD(db, hrefs) {
  if (!hrefs.length) throw Error('需要 BOSS 岗位路径');
  const targets = hrefs.map(bossUrl);
  return withPage('boss', async page => {
    for (const { url, key } of targets) {
      await page.navigate(url);
      const data = await page.wait((_, { text }) => {
        const jd = text(document.querySelector('.job-sec-text,.job-detail-section .text'));
        if (!jd) return null;
        return { jd, title: text(document.querySelector('.job-banner h1')), salary: text(document.querySelector('.job-banner .salary')) };
      }, {}, '职位描述');
      atomic(db, () => saveJob(db, { ...data, platform: 'boss', job_key: key }));
      console.log('=== ' + url + '\nHEAD ' + data.title + '\nJD ' + data.jd);
    }
  });
}

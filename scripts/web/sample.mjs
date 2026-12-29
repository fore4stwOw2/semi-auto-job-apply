import { demoProfile } from '../lib/demo.mjs';
import { importRows } from '../lib/ledger.mjs';
import { ingest } from '../lib/inbox.mjs';
import { initProfile } from '../lib/profile.mjs';
import { rank } from '../lib/matching.mjs';

export function seed(db, directory) {
  const profile = { ...demoProfile, cities: ['深圳', '上海', '杭州'], years: 3,
    resumes: { 产品经理: '产品方向版', 评测: '评测方向版' } };
  initProfile(directory, profile);
  const hour = 3600000;
  const now = Date.now();
  const rows = [
    ['boss', 'AI 产品经理', '星河智研', '深圳', '20-35K', '负责 AI 产品的需求调研和产品设计，推动模型能力在办公场景落地。与算法、设计团队协作，跟踪上线后的用户反馈。要求本科及以上，2 年以上经验。'],
    ['liepin', '大模型评测工程师', '青禾实验室', '杭州', '18-30K', '建立评测集，制定数据标注标准，持续进行效果评估。要求 1 年相关经验。'],
    ['zhilian', '解决方案顾问', '远帆数字', '上海', '16-25K', '负责解决方案与售前支持，推进客户交付，要求 5 年以上工作经验。'],
    ['boss', '产品运营专员', '云栖工场', '深圳', '13-20K', '负责用户访谈、内容策划和运营数据复盘。'],
    ['liepin', 'API 平台运维', '新岛云计算', '深圳', '18-26K', '负责接口运维和监控告警，3 年工作经验。'],
    ['boss', '数据评测专员', '林间智能', '上海', '15-25K', '维护数据标注与评测集。', ['delivered', 'read']],
    ['zhilian', '产品经理', '象限网络', '杭州', '20-32K', '负责产品设计。', ['delivered', 'read', 'replied', 'interview']],
    ['liepin', '售前工程师', '白鹭软件', '深圳', '18-25K', '负责客户交付。', ['delivered', 'read']],
    ['boss', '评测工程师', '一叶数据', '深圳', '15-20K', '设计评测集。', ['delivered', 'read', 'replied']],
  ].map(([platform, title, company, city, salary, jd, events], i) => ({
    platform, title, company, city, salary, jd, job_key: 'example_' + i, keyword: title,
    ...(events && { thread: 'demo_' + i, recruiter: 'hr_' + i, direction: title,
      events: events.map((kind, index) => ({ kind, at: now - (80 - index) * hour })) }),
  }));
  importRows(db, rows);
  ingest(db, [
    { platform: 'liepin', thread: 'demo_7', direction: 'in', body: '周三下午方便安排面试吗？', at: now - hour },
    { platform: 'boss', thread: 'demo_8', direction: 'in', body: '可以介绍一下你做过的评测项目吗？', at: now - 2 * hour },
  ]);
  rank(db, profile);
}

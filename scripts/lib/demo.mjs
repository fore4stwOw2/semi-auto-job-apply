import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { importRows, openLedger } from './ledger.mjs';
import { defaults, rank } from './matching.mjs';
import { followups, report } from './report.mjs';

const hour = 3600000;
export const demoProfile = {
  ...defaults, years: 1, cities: ['深圳'], education: '本科', freshGraduate: false,
  exclude: ['兼职', '外包驻场'],
  directions: {
    '评测': ['评测', '评估', '评测集', 'benchmark', '数据标注'],
    '售前': ['FDE', '售前', '解决方案', '客户交付'],
    '平台运维': ['API', '平台运维', '接口运维', '监控告警'],
    '产品经理': ['AI 产品', 'AI产品', '产品经理', '产品设计'],
  },
};
const verdicts = { recommend: '推荐', skip: '跳过', review: '待复核' };

function preview(db) {
  const profile = demoProfile;
  const now = Date.now();
  importRows(db, [
    {
      platform: 'boss', job_key: 'demo_a', city: '深圳', title: '大模型评测工程师',
      jd: '负责评测集建设、数据标注和效果评估。需 3 年以上经验。',
    },
    {
      platform: 'liepin', job_key: 'demo_b', city: '深圳', title: '模型评测助理',
      jd: '参与数据标注，要求 1 年相关经验。',
    },
    {
      platform: 'zhilian', job_key: 'demo_c', title: '数据质检员', company: '示例公司',
      thread: 'demo_thread', recruiter: 'demo_hr',
      events: [
        { kind: 'delivered', at: now - 50 * hour },
        { kind: 'read', at: now - 49 * hour },
      ],
    },
  ]);

  const lines = [
    '半自动求职助手 · 离线演示 · 虚构数据',
    `示例条件：${profile.cities.join('、')} · ${profile.years} 年经验 · 推荐线 ${profile.threshold} 分`,
    '',
    '岗位筛选',
  ];
  for (const job of rank(db, profile)) {
    lines.push(`${job.title}  ·  关键词 ${job.score} 分  ·  ${verdicts[job.verdict]}`);
    lines.push(`  命中：${job.fit.join('、')}`);
    lines.push(`  ${job.reasons.join('、') || '经验要求 ' + job.requirements.minYears + ' 年'}`);
  }

  lines.push('', '历史投递 · 待人工跟进');
  for (const job of followups(db, now)) {
    const hours = (now - job.last_at) / hour;
    lines.push(`${job.title}  ·  已读 ${hours} 小时未回复`);
  }
  const stats = report(db).zhilian;
  lines.push(`智联招聘  ·  投递 ${stats.delivered}  ·  已读 ${stats.read}  ·  回复 ${stats.replied}`);
  return lines.join('\n');
}

export function demo() {
  const dir = mkdtempSync(join(tmpdir(), 'job-demo-'));
  let db;
  try {
    db = openLedger(dir);
    return preview(db);
  } finally {
    db?.close();
    rmSync(dir, { recursive: true, force: true });
  }
}

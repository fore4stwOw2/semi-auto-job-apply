# semi-auto-job-apply

半自动求职投递脚本 + 优化方案。

面向个人求职：用原始 Chrome DevTools Protocol（CDP）驱动本机已登录的求职 Chrome，在 BOSS 直聘 / 猎聘 / 智联招聘上完成**搜索 → 读 JD → 打招呼 → 发针对性介绍语 → 读回复**。每个动作是一个独立的小脚本，由人或 agent 按批手动编排，不做无人值守的批量投递。

## 为什么是「半自动」

- 招呼语、介绍语、读 JD 判断、要不要投，都是人（或 agent）决定的；脚本只负责把已经确定的那一步在浏览器里执行掉。
- 不做 24 小时无人值守的自动投递、不做自动回复 HR。风控和回复质量都不划算。
- 优化方向（统一账本、收件箱轮询、风控护栏、JD 打分、问答库、跟进）见 [docs/优化方案-2026-12-24.md](docs/优化方案-2026-12-24.md)。

## 工作原理

- 需要先起一个开启远程调试的 Chrome（脚本默认 `http://127.0.0.1:9333`），并在里面登录好各平台。
- `scripts/cdp_helpers.mjs` 是全部脚本共用的最小 CDP 封装：列标签页、新建标签页、`Runtime.evaluate`、截图。
- **不要**在求职站点上用 Playwright 的 `connectOverCDP`：猎聘和 BOSS 会在 1–2 秒内把标签页变白，所以这里用原始 CDP + WebSocket。
- 不保存任何账号密码或 Cookie；登录态在 Chrome 的用户目录里，不在本仓库。

## 目录

```
scripts/            116 个一次性 CDP 脚本（搜索 / 读 JD / 打招呼 / 发消息 / 读会话 / 平台表单）
docs/优化方案-2026-12-24.md   参考 ghost-job 写的优化方案（P0/P1/P2）
```

脚本命名前缀：

| 前缀 | 平台 | 典型用途 |
|---|---|---|
| `boss_search*.mjs` | BOSS 直聘 | 关键词搜索，输出岗位卡片 JSON |
| `boss_jd_batch*.mjs` | BOSS 直聘 | 批量打开岗位详情，抓 JD 文本 |
| `boss_apply*.mjs` / `boss_greet*.mjs` | BOSS 直聘 | 点「立即沟通」并补发介绍语 |
| `boss_send.mjs` / `boss_finish2.mjs` | BOSS 直聘 | 在已有会话里发送消息 |
| `read_threads.mjs` / `watch_reply.mjs` | BOSS 直聘 | 读会话记录 / 等对方回复解锁「发简历」 |
| `liepin_*.mjs` | 猎聘 | 搜索、点「聊一聊」、发消息、完善在线简历 |
| `zhilian_*.mjs` | 智联招聘 | 搜索、立即投递、补发介绍、拒绝不合适的新招呼 |

## 使用

```bash
# 1. 起调试 Chrome（示例）
/Applications/Google\ Chrome.app/Contents/MacOS/Google\ Chrome \
  --remote-debugging-port=9333 --user-data-dir="$HOME/job-apply-chrome"

# 2. 在该 Chrome 里登录 BOSS / 猎聘 / 智联

# 3. 跑脚本，例如按关键词搜索
node scripts/boss_search3.mjs "大模型评测" 101280600
node scripts/boss_jd_batch2.mjs /job_detail/xxxx.html
node scripts/boss_apply2.mjs /job_detail/xxxx.html 公司关键词 ./msg.txt
```

依赖：Node.js ≥ 22（内置 `fetch` 与 `WebSocket`），本机 Google Chrome。无 npm 依赖。

## 脱敏说明

本仓库是公开版本，已移除：

- 投递记录、聊天话术、JD 存档、截图、日志（含公司名、HR 姓名、聊天内容）
- 个人姓名、现雇主、目标公司名（脚本里已替换为 `<YOUR_NAME>` / `<YOUR_COMPANY>` / `<HR_NAME>` 等占位符）

脚本里残留的 DOM 选择器（如 `.job-card`、`.friend-content`）随平台改版可能失效，属于一次性脚本，按需修改。

## License

MIT

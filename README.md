# semi-auto-job-apply · 半自动求职助手

在本地管理招聘岗位、筛选条件、消息复核和投递统计。浏览器操作支持 BOSS 直聘、猎聘及智联招聘，实际投递和回复由命令行单次执行。

## 安装和首次启动

安装 Node.js 24 LTS，或使用 Node.js 22.13 以上的 22.x、23.4 以上的 23.x。项目使用内置 SQLite，无需安装依赖。在源码根目录或解压后的 `package/` 目录运行以下命令。

```bash
npm run demo
```

打开终端打印的 `http://127.0.0.1:端口`。演示工作台使用虚构岗位和临时账本，按 Ctrl+C 退出并清理。命令行演示用 `node scripts/jobs.mjs demo`。

### 使用自己的账本

```bash
node scripts/jobs.mjs init
node scripts/jobs.mjs doctor --offline
npm start
```

1. 打开本机地址，在「求职偏好」中填写筛选条件。每行一个方向，例如 `财务：预算，审计，报表`。初始模板的城市、经历、排除词和方向留空，推荐线为 60 分。
2. 在「导入岗位」中逐条录入，或展开「批量导入 JSON」选择岗位数组。网页只合并岗位字段。带投递事件、会话绑定和简历版本的历史记录请用下方 `import` 命令。
3. 点击「重新评分」，按关键词、平台和状态筛选，查看判断依据和操作预览。修改偏好后再次评分，更新所有候选的规则评分。
4. 「投递记录」显示账本事件，点击「待跟进」筛选符合条件的岗位。「收件箱」可确认消息分类、核对冲突记录和标记处理完成。「转化分析」可按平台、方向、简历版本或关键词统计。

工作台绑定本机回环地址。页面的配置、导入、评分和复核会写入当前账本或配置。投递与回复按钮仅生成预览，真实操作见下方单次投递命令。用 `node scripts/jobs.mjs web` 和 `node scripts/jobs.mjs web --demo` 也能启动两个模式。

### 自检和验证

`node scripts/jobs.mjs doctor` 只读检查 Node.js、SQLite 账本、配置格式、暂停标记和本机 Chrome 9333 端口的三平台标签页数量。页面是否已登录需手动确认。加 `--offline` 可跳过 Chrome 检查。输出中 `warning` 提示待补充的配置或可选环境，`error` 会返回非零退出码。工作台右上角的账本按钮可执行同一检查。

`npm test` 运行离线测试。`npm pack` 生成本地压缩包，按 `package.json` 的文件清单收录统一命令、配置模板、工作台和测试。源码仓库另保留兼容脚本和一次性调试工具。解压方式为 `tar -xzf semi-auto-job-apply-0.1.0.tgz`。

## 日常怎么用

- **投递前**，导入岗位或从 BOSS 直聘、猎聘、智联招聘搜索。按平台和岗位 ID 去重，核对经验、城市、薪资等要求和推荐理由。
- **决定投递时**，逐个核对岗位和介绍语，手动运行单次投递命令。浏览器操作依赖已登录的 Chrome 和平台当前页面结构。
- **投递后**，用收件箱复核消息，用跟进清单查看已读满 48 小时、符合条件的岗位。按平台、方向、简历版本或关键词复盘回复和面试记录。

浏览器命令和 [本机回复监控](#本机回复监控) 有真实操作能力。监控另需本机调度和配置，满足条件时可在 BOSS 发送已核验的简历附件。离线演示只运行本地筛选、跟进查询和统计。

## 工作原理

- 执行平台操作前先启动一个开启远程调试的 Chrome（脚本默认 `http://127.0.0.1:9333`），并在里面登录好各平台。
- `scripts/cdp_helpers.mjs` 是全部脚本共用的最小 CDP 封装：列标签页、新建标签页、`Runtime.evaluate`、截图。
- 浏览器适配使用原始 Chrome DevTools Protocol（CDP）和 WebSocket。平台页面改版可能影响选择器和回执识别。
- 不保存任何账号密码或 Cookie；登录态在 Chrome 的用户目录里，不在本仓库。

## 目录

```
scripts/jobs.mjs    统一命令入口（--help 查看常用命令）
scripts/web/         本地工作台、静态页面与隔离演示数据
scripts/profile.template.json  新用户配置模板
scripts/lib/        账本、操作校验、页面适配、收件箱、匹配和报表
scripts/            兼容入口与原有平台表单、调试脚本
.job-data/          仅保存在本机的数据库、个人配置和暂停标记
test/               离线回归测试
docs/优化方案-2026-12-24.md   参考 ghost-job 写的优化方案（P0/P1/P2）
```

源码版的 24 个兼容入口共用 `scripts/lib/legacy.mjs` 参数映射。独立安装包使用 `scripts/jobs.mjs`，以下旧文件名仅适用于源码目录。

| 前缀 | 平台 | 典型用途 |
|---|---|---|
| `boss_search*.mjs` | BOSS 直聘 | 关键词搜索，输出岗位卡片 JSON |
| `boss_jd_batch*.mjs` | BOSS 直聘 | 批量打开岗位详情，抓 JD 文本 |
| `boss_apply*.mjs` / `boss_greet*.mjs` | BOSS 直聘 | 投递并发送介绍语 / 仅打招呼 |
| `boss_send.mjs` / `boss_finish2.mjs` | BOSS 直聘 | 在已有会话里发送消息 |
| `read_threads.mjs` / `watch_reply.mjs` | BOSS 直聘 | 按名称查看会话 / 单次同步 BOSS 收件箱 |
| `liepin_*.mjs` | 猎聘 | 搜索、点「聊一聊」、发消息、完善在线简历 |
| `zhilian_*.mjs` | 智联招聘 | 搜索、立即投递、补发介绍、拒绝不合适的新招呼 |

## 本地使用

以下命令在仓库根目录运行。首次使用自己的账本时，先初始化并核对配置。

```bash
node scripts/jobs.mjs init
node scripts/jobs.mjs list
node --test
```

`init` 创建 `.job-data/ledger.db` 和 `.job-data/profile.json`，保留已有配置。请将导入文件、简历、草稿和报表保存在 `.job-data/`。数据库为本机明文文件，目录权限 700，数据库权限 600。Git 忽略该目录和 SQLite 辅助文件。

### 录入岗位和历史进度

将岗位数组保存为 `.job-data/jobs.json`。必填字段是 `platform` 和 `job_key`，后者为平台原始岗位 ID 字符串。`id` 是导入后分配的本地数字编号。示例为虚构数据，尚未投递的岗位省略 `events`、`thread`、`recruiter`。

```json
[
  {
    "platform": "boss", "job_key": "demo_1", "company": "示例公司", "title": "模型评测",
    "city": "深圳", "salary": "15-20K", "keyword": "模型评测", "jd": "维护模型评测集",
    "thread": "thread_1", "recruiter": "hr_1", "resume_version": "评测版",
    "notes": "企业信息待核对",
    "events": [{"kind":"delivered","at":"2026-01-01T10:00:00+08:00"}]
  }
]
```

```bash
node scripts/jobs.mjs import .job-data/jobs.json
node scripts/jobs.mjs show 1
node scripts/jobs.mjs event 1 read 2026-01-02T12:00:00+08:00
```

按平台和岗位 ID 合并非空字段，历史事件按岗位、类型和时间去重。一批导入中出现冲突时整批回滚。重用相同键可补充 `notes`、求职方向 `direction`、实际使用的 `resume_version` 和 JD。事件支持 `opened`、`delivered`、`intro`、`read`、`replied`、`resume_requested`、`interview`、`rejected`、`offer`、`followup`、`sent`。导入时间接受带时区的 ISO 字符串或毫秒数，命令行使用 ISO 字符串，`event` 省略时间会记录首次手工标记的时间。

### 搜索和 JD 评分

```bash
/Applications/Google\ Chrome.app/Contents/MacOS/Google\ Chrome \
  --remote-debugging-port=9333 --user-data-dir="$HOME/job-apply-chrome"
```

在该 Chrome 中登录目标平台，保留一个符合条件的标签页。BOSS 搜索省略城市码时默认全国，示例城市码为深圳。每次搜索把有稳定岗位 ID 的卡片存入账本，`contacted` 表示已有事件。BOSS 详情入口读取完整 JD，猎聘、智联可用 `import` 补充正文。

```bash
node scripts/jobs.mjs search boss "大模型评测" 101280600
node scripts/jobs.mjs search liepin "大模型评测"
node scripts/jobs.mjs search zhilian "大模型评测"
node scripts/jobs.mjs jd /job_detail/xxxx.html
node scripts/jobs.mjs score
node scripts/jobs.mjs validate .job-data/labels.json
```

在 `profile.json` 核对城市、经验年限、月薪下限（K）、排除词、方向关键词和推荐阈值。首次初始化保留已有配置。经验、学历或校招资格缺失且岗位有对应要求时，评分会列出待确认项。`resumes` 可按方向填写版本名，例如 `{"评测":"评测版"}`。`score` 对尚无事件的岗位重新评分，返回匹配词、缺口、结构化的经验、学历、应届、驻场、薪资和城市门槛，硬门槛优先于模型分数。单个关键词不会达到推荐阈值。

- 同一处文字优先匹配最长的关键词，标题和正文中独立出现的词分别计算。搜索卡片的要求单独保存，补充 JD 后取两者中较高的年限和学历要求。导入的 `requirements` 可逐项覆盖，例如 `{"minYears":1,"education":"本科"}`。已配置目标城市但岗位城市缺失时，结果为待复核或跳过。
- 可选本地模型模式。填写 `experience` 后运行 `node scripts/jobs.mjs score --local-model 模型名`。使用已在本机运行的 Ollama 和已安装的本地模型。仅向 `127.0.0.1:11434` 提交候选岗位标题、JD、方向和配置的经历，跳过硬门槛未通过的岗位。模型失败或输出不合法时保留原评分。
- 也可用 `score .job-data/scores.json` 导入外部评分，格式为 `[{"id":1,"platform":"boss","job_key":"demo_1","direction":"评测","score":80,"fit_points":["评测集"],"gaps":[]}]`。其余候选按规则计算。
- `labels.json` 使用 `[{"id":1,"suitable":true}]` 格式。`validate` 按人工标签统计漏选率和误推荐岗位。

### 只读预览

先用 `list` 查询已入库岗位的本地 ID。预览复用操作检查，读取账本、个人配置和指定消息文件，不连接招聘网站、不新增操作尝试。`blocked` 为拦截原因，`null` 表示本地检查通过。真实执行时仍需校验平台页面、身份和回执。建议简历和实际记录的简历分别列出，普通投递命令只发送介绍语。

```bash
node scripts/jobs.mjs dry-run 1 .job-data/msg.txt
node scripts/jobs.mjs dry-run greet 1
node scripts/jobs.mjs send 1 .job-data/reply.txt --dry-run
node scripts/jobs.mjs apply boss /job_detail/xxxx.html 公司关键词 .job-data/msg.txt --dry-run
node scripts/jobs.mjs apply liepin 评测 评测工程师 公司关键词 "" .job-data/msg.txt --dry-run
node scripts/jobs.mjs apply zhilian 评测 评测工程师 公司关键词 .job-data/msg.txt --dry-run
```

### 单次投递与异常恢复

下列命令会在平台执行真实操作。逐条核对目标和消息文件后运行。猎聘参数依次为关键词、职位、公司、额外筛选词和消息路径，空筛选词保留引号。智联省略额外筛选词。

```bash
node scripts/jobs.mjs apply boss /job_detail/xxxx.html 公司关键词 .job-data/msg.txt
node scripts/jobs.mjs apply liepin 评测 评测工程师 公司关键词 "" .job-data/msg.txt
node scripts/jobs.mjs apply zhilian 评测 评测工程师 公司关键词 .job-data/msg.txt
```

`boss_apply2.mjs`、`liepin_apply.mjs`、`zhilian_apply2.mjs` 保留原有位置参数。投递前在同一事务内检查岗位 ID 和历史记录。即使两个岗位都已入库，同平台、同公司、同职位且城市相同或缺失时，另一条已有接触记录、绑定会话或待核实操作就会阻止重复投递。发送前核对岗位、会话、招聘者和完整正文。猎聘打开聊天窗口只记 `opened`，确认介绍语送达后记 `delivered`。遇到身份缺失、按钮不唯一或回执不明时命令以非零状态退出。页面可能已完成第一步，可用 `show` 查看已确认事件。

- 每次新投递至少相隔 60 秒，单批上限 10 次或 20 分钟，间隔 20 分钟开启新批，每个本地自然日最多 3 批。操作尝试也占用额度。搜索前匹配历史占位记录及已接触的同公司、同职位岗位，唯一匹配时复用历史事件。多个候选无法唯一判定时进入复核队列并阻止本次投递。识别到验证、登录过期或平台限额提示时写入 `.job-data/STOP`，当天暂停统一入口的浏览器操作。
- `node scripts/jobs.mjs pending` 查看未确认的操作。逐笔核对平台记录，用 `node scripts/jobs.mjs resolve 7 confirmed` 或 `node scripts/jobs.mjs resolve 7 failed` 处理。此处 `7` 是操作 ID。前者补记事件，后者允许重新操作。确认招呼成功后，只需单独处理介绍语。
- 若页面缺少稳定 ID 或送达标记，请在平台人工核实、操作，再用 `event` 记账。旧版一次性调试和档案编辑脚本各自独立，以上限制适用于统一命令及已迁移的兼容入口。

### 收件箱和人工回复

打开聊天页面，选中要查看的对话。每次 `inbox 平台` 读取当前加载的对话及会话预览，输出新增消息、当前身份和无法绑定的复核项。拒绝、索要简历、面试等重要类别须人工确认后才进入漏斗。会话绑定冲突会单独进入 `pending`，其他会话继续同步。对只有已读标记的消息，`message-review 消息ID read` 将人工观察时间记为推断值。后续导入同一消息的精确 `read_at` 后可更新。切换对话后再同步即可。`watch_reply.mjs` 现在执行单次 BOSS 同步。`inbox` 汇总三个平台的本地待处理队列。

```bash
node scripts/jobs.mjs inbox boss
node scripts/jobs.mjs inbox liepin
node scripts/jobs.mjs inbox zhilian
node scripts/jobs.mjs bind 1 thread_1 hr_1
node scripts/jobs.mjs fingerprint boss 1 .job-data/intro.txt
node scripts/jobs.mjs resume-version 1 评测版
node scripts/jobs.mjs inbox
node scripts/jobs.mjs review 3
node scripts/jobs.mjs message-review 3 question
node scripts/jobs.mjs draft 3
node scripts/jobs.mjs done 3
```

`bind` 以岗位 ID 绑定核对过的会话 ID、招聘者 ID，并关联已采集的消息。`fingerprint` 将介绍语规范化后只保存 SHA-256 摘要，用于匹配本人发送消息。`resume-version` 按消息 ID 对已核实的实际简历版本补录，不根据历史批次推测。`review` 使用 `pending` 输出的复核队列 ID，`message-review` 使用消息 ID，可选择 `question`、`resume_requested`、`interview`、`rejected`、`read`、`review` 或 `ignore`。重要分类需人工确认后才进入报表。

页面无法识别时，可用 `node scripts/jobs.mjs inbox import .job-data/messages.json` 导入数组，例如 `[{"platform":"boss","thread":"thread_1","message_id":"m_1","direction":"in","body":"何时到岗？"}]`。方向可为 `in`、`out`、`unknown`。本人发出的消息可带 `"status":"read"`。优先用消息 ID 去重，缺少 ID 时使用正文、方向及传入的 `at`。缺少时间按首次观察时间记账。

`profile.json` 提供十类问答的关键词。按口径卡填入 `answer`、`source` 和禁止表述数组 `avoid`。`draft` 只展示可核对的草稿。审核后将最终正文放入单独文件，打开目标会话，执行 `node scripts/jobs.mjs send 1 .job-data/reply.txt` 真实发送，参数 `1` 是已绑定的岗位 ID。处理完毕后再标记 `done`。

### 本机回复监控

先运行 `node scripts/jobs.mjs init`。首次运行 `node scripts/monitor.mjs status` 或 `enable` 时自动初始化监控表。监控默认关闭，`enable` 启用本地开关，周期调度依赖另行配置的 agent-autoloop 两条 command 规则。中台每 5 分钟调用一次本地脚本，脚本按 SQLite 中的时间每 25 分钟检查已加载的三个平台收件箱。机器休眠时会延后。首次初始化以当前账本为起点，已有待办仍可用 `node scripts/jobs.mjs inbox` 查看。

| 操作 | 命令 |
|---|---|
| 查看上次检查、平台状态和待处理事件 | `node scripts/monitor.mjs status` |
| 查看桌面通知详情和最近轮次 | `agent-autoloop status` |
| 暂停监控 | `node scripts/monitor.mjs disable` |
| 恢复监控 | `node scripts/monitor.mjs enable` |
| 只读检查已加载的会话列表 | `node scripts/monitor.mjs probe` |

监控使用原有求职 Chrome 的 9333 端口。BOSS 请打开唯一的消息页，猎聘请在个人首页展开沟通面板，智联请打开站内消息。出现 `.job-data/STOP` 会暂停三平台操作，核对原因并解除该标记后再继续。单个平台的消息页缺失只影响该平台，故障与恢复分别提醒一次。

新消息和待核对项在 `monitor_events` 中排队，按稳定事件 ID 派发。面试和待遇等问题优先匹配本地口径，必要时将预设场景交给无工具权限的独立 Claude CLI 生成草稿，候选人自行决定回复。消息提醒覆盖所有薪资区间。自动发送附件只处理明确索要简历的请求，最后点击前再次校验最新消息的方向、正文、时间和可用的消息 ID。自动发送要求月薪区间下限达到 10K 且满足个人配置，岗位、会话、招聘者、公司排除项和已选版本均须核实。BOSS 依据本机 `.job-data/monitor-attachments.json` 核验配置 PDF 的摘要以及已上传附件的名称、大小和发送回执。猎聘、智联及缺少可验证附件的方向转桌面提醒。回执不明确时查看 `node scripts/jobs.mjs pending`，核对平台记录后再处理。

### 跟进和报表

```bash
node scripts/jobs.mjs followup
node scripts/jobs.mjs event 1 followup
node scripts/jobs.mjs report platform 7
node scripts/jobs.mjs report direction
node scripts/jobs.mjs report resume_version
node scripts/jobs.mjs report keyword
```

`followup` 只使用精确时间的已读和投递事件，并排除待确认消息与复核项。日期占位和推断时间不会触发跟进。每次最多 10 条，并按平台和招聘者去重。报表按首次已确认的投递日期统计最近 N 个自然日，回复率和面试率的分母均为已投递岗位数。

## 公开演示与本地数据

录屏可以直接使用 `demo`。常规的 `list`、`show`、`inbox` 和平台调试脚本可能输出公司、岗位链接、招聘者和聊天正文。将个人资料、导出记录和截图保存在 Git 忽略的 `.job-data/` 目录中。

旧的猎聘教育表单脚本 `liepin_edu_fill.mjs` 与 `liepin_edu_fresh.mjs` 从环境变量 `JOB_SCHOOL`、`JOB_MAJOR` 读取学校和专业。`debug_chiguang.mjs` 的首个参数为 BOSS 岗位路径，例如 `/job_detail/xxxx.html`。旧脚本包含固定日期和页面坐标，运行前须核对。

## License

MIT

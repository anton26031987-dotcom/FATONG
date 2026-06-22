# Development Plan — 家庭旅行弹性规划助手

> 本文件记录项目的开发阶段划分、当前进度和剩余工作。
> 新 session 启动时应首先阅读此文件，了解项目状态后再继续开发。

---

## 当前状态 - 2026-06-22

**本地已完成：**
- Phase 1-11 的本地代码、云函数目录、发布脚本和发布文档已经进入可验证状态。
- `pnpm release:verify` 通过：类型检查、204 个单元测试、云函数校验、小程序构建、生产依赖审计和 `dist/` 隐私扫描均通过；后续新增发布证据辅助脚本、本地 fallback 验证脚本、发布产物清单、上传前 ready 门禁、下一步指引命令和 portable pnpm 辅助脚本后，已用正式 `pnpm@11.5.3` 刷新发布证据，覆盖 `pnpm peers check`、`pnpm audit --prod`、严格预检、发布产物清单、发布诊断和 `git diff --check`。
- `pnpm release:preflight` 通过：真实 AppID、CloudBase EnvId 和小程序端发布变量已通过本地严格预检。
- `pnpm release:evidence -- --manual-upload` 已写入本地发布证据；CloudBase AppID 和必需云函数环境变量名的人工证据已补记；`docs/release-artifact-manifest.json` 已记录当前 `dist/` 候选产物的文件数、大小和 SHA-256；`pnpm release:doctor` 本地项通过，并输出仍需人工确认的真机预览和手动上传确认项；新增 `pnpm release:next` 作为剩余动作指引，新增 `pnpm release:ready` 作为最终上传前硬门禁，只有正式 pnpm 门禁证据、人工证据补齐且无 `FAIL`/`WARN` 时才允许继续；自动上传入口 `pnpm release:upload` 也已接入 upload 模式 ready 门禁，不能绕过发布证据直接上传。

**仍需外部完成：**
- 按 `family-trip-planner/docs/real-device-smoke-test.md` 完成手机真机预览；`Env Not Exists` 未消失前不能视为生产云同步通过。
- 在微信开发者工具上传窗口确认发布账号、版本号、描述和 `dist/` 根目录，并把证据填入 `family-trip-planner/docs/release-manual-evidence.md`。
- 自动上传仅在配置 `WECHAT_CI_PRIVATE_KEY_PATH`、`WECHAT_CI_VERSION`、`WECHAT_CI_DESC` 并安装隔离机 `miniprogram-ci` 后执行；手动上传可跳过 CI 凭证。
- AI 供应商和餐厅评分 / 排队数据源仍是正式上线质量风险；若不接真实服务，本候选版本只能按 mock / 手动输入能力验收。

---

## Phase 1: 小程序工程骨架 + 领域模型

**交付内容**：
- 搭建 `family-trip-planner` Taro + React + TypeScript 微信小程序工程，支持本地类型检查、单元测试和微信小程序构建命令。
- 创建产品核心领域模型、枚举、Zod 校验 schema 和示例种子数据。
- 配置页面路由、全局状态、基础样式变量和外部服务适配层骨架。

**关键文件**：
- `family-trip-planner/package.json` — 项目脚本、依赖版本和包管理器声明。
- `family-trip-planner/project.config.json` — 微信开发者工具项目配置。
- `family-trip-planner/config/index.ts` — Taro 多端构建配置，首版只启用 weapp。
- `family-trip-planner/src/app.config.ts` — 小程序页面路由和窗口配置。
- `family-trip-planner/src/app.tsx` — 全局应用入口。
- `family-trip-planner/src/styles/tokens.scss` — 颜色、间距、字体、状态标识样式变量。
- `family-trip-planner/src/domain/types.ts` — Product-Spec 数据模型对应的 TypeScript 类型。
- `family-trip-planner/src/domain/schemas.ts` — 表单和外部数据的 Zod 校验。
- `family-trip-planner/src/domain/fixtures.ts` — 成都/广州家庭旅行示例数据。
- `family-trip-planner/src/services/adapters/index.ts` — 地图、天气、餐厅、AI、云端数据适配接口。

**验收标准**：
- `pnpm typecheck` 通过。
- `pnpm test` 至少跑通 domain schema 单元测试。
- `pnpm build:weapp` 生成微信小程序构建产物。
- 打开首页可看到历史旅行空态和“新建旅行”入口。

---

## Phase 2: 登录壳 + 本地/云端仓储抽象

**交付内容**：
- 实现微信登录流程：生产通过 CloudBase `secureRepository.getSession` 生成哈希化负责人账号，本地开发无云环境时降级 mock 登录。
- 实现旅行、成员、偏好、缓存、反馈等仓储接口，本地存储可运行，生产通过 CloudBase 安全仓库同步。
- 实现账号注销 7 天恢复期、旅行永久删除、成员快照保留的数据行为。

**关键文件**：
- `family-trip-planner/src/services/auth/authService.ts` — 微信登录与 mock 登录服务。
- `family-trip-planner/src/services/storage/repositories.ts` — Trip、FamilyMember、Itinerary 等仓储接口。
- `family-trip-planner/src/services/storage/localRepository.ts` — 本地存储实现。
- `family-trip-planner/src/services/storage/cloudbaseRepository.ts` — CloudBase 适配骨架和环境变量读取。
- `family-trip-planner/src/store/sessionStore.ts` — 登录态和负责人上下文。
- `family-trip-planner/src/store/tripStore.ts` — 旅行列表、当前旅行和持久化动作。
- `family-trip-planner/src/pages/home/index.tsx` — 历史旅行列表和新建入口。
- `family-trip-planner/src/pages/settings/account.tsx` — 账号注销和恢复期状态。

**验收标准**：
- 未登录进入小程序时可完成微信云登录；无云环境的本地开发可完成 mock 登录并进入首页。
- 删除旅行会删除该旅行行程，但不删除家庭成员档案。
- 删除成员后历史旅行仍显示成员快照。
- 注销账号后显示 7 天恢复期状态，恢复和到期清理逻辑有单元测试覆盖。

---

## Phase 3: 家庭成员档案

**交付内容**：
- 实现家庭成员列表、新增、编辑、删除。
- 实现成员字段校验：姓名、关系、年龄/出生日期、成年人/监护人、体力规则、饮食禁忌、过敏、偏好菜系、辣度、不喜欢食物/菜系。
- 实现儿童随成人、过敏/禁忌不可绕过、不喜欢菜系硬排除的规则校验。

**关键文件**：
- `family-trip-planner/src/pages/members/index.tsx` — 家庭成员列表。
- `family-trip-planner/src/pages/members/edit.tsx` — 新增/编辑成员表单。
- `family-trip-planner/src/components/member/MemberForm.tsx` — 成员表单组件。
- `family-trip-planner/src/components/member/DietaryRulesEditor.tsx` — 饮食和过敏规则编辑器。
- `family-trip-planner/src/domain/memberRules.ts` — 成员、儿童、饮食硬约束规则。
- `family-trip-planner/src/store/memberStore.ts` — 成员状态和持久化动作。

**验收标准**：
- 能创建妻子、11 岁儿子、9 岁女儿等成员档案。
- 儿童成员必须设置监护关系或可跟随成年人。
- 餐饮硬约束在规则测试中能排除禁忌餐厅。
- 删除成员不会破坏已保存旅行快照。

---

## Phase 4: 创建旅行 + 多城市输入

**交付内容**：
- 实现新建旅行流程：城市、日期、同行成员、往返/城际交通、候选景点、酒店、餐饮、预算。
- 支持多城市段，每个城市独立填写候选景点、酒店、餐饮偏好和每日正餐预算。
- 实现候选景点和指定餐厅的必去/想去/可放弃、必吃/想吃/可放弃优先级。

**关键文件**：
- `family-trip-planner/src/pages/trips/create/index.tsx` — 新建旅行分步流程容器。
- `family-trip-planner/src/components/trip/CitySegmentForm.tsx` — 城市段输入。
- `family-trip-planner/src/components/trip/TransportForm.tsx` — 往返和城际交通输入。
- `family-trip-planner/src/components/trip/PlaceCandidateEditor.tsx` — 候选景点列表和优先级。
- `family-trip-planner/src/components/trip/RestaurantCandidateEditor.tsx` — 指定餐厅和美食偏好输入。
- `family-trip-planner/src/components/trip/BudgetForm.tsx` — 城市每日正餐预算输入。
- `family-trip-planner/src/domain/tripValidation.ts` — 旅行输入完整性和上限校验。

**验收标准**：
- 可创建单城市和多城市旅行草稿。
- 超过 10 名同行者、30 天、100 个景点或 50 个餐厅时禁止继续。
- 缺少城市、日期、同行成员、交通时间或候选景点时禁止生成。
- 酒店和餐饮偏好可留空。

---

## Phase 5: 确定性排程引擎

**交付内容**：
- 实现不依赖 AI 的确定性约束引擎，计算时间窗、餐饮时间、通勤缓冲、体力负荷、儿童最晚结束、返程硬约束。
- 实现节奏规则：休闲、适中、紧凑。
- 实现保存前冲突检查：时间冲突和体力负荷超限禁止保存。

**关键文件**：
- `family-trip-planner/src/domain/planning/timeWindows.ts` — 早餐、午餐、晚餐、每日结束和跨城安顿时间。
- `family-trip-planner/src/domain/planning/stamina.ts` — 连续活动、休息和全天活动上限计算。
- `family-trip-planner/src/domain/planning/transportBuffers.ts` — 飞机/高铁返程缓冲和跨城日规则。
- `family-trip-planner/src/domain/planning/paceRules.ts` — 休闲/适中/紧凑景点数量和总活动规则。
- `family-trip-planner/src/domain/planning/conflictDetector.ts` — 时间冲突、体力超限、返程风险检测。
- `family-trip-planner/src/domain/planning/itineraryBuilder.ts` — 初始行程候选构建。
- `family-trip-planner/src/pages/trips/preview/index.tsx` — 初始行程预览。

**验收标准**：
- 飞机返程提前 2 小时、高铁提前 1 小时到枢纽，另加通勤时间。
- 午餐固定 12:00-13:30，晚餐 18:00-19:30，早餐 07:00-08:00。
- 有儿童同行时最后项目 20:00 前结束，无儿童时 21:00 前结束。
- 跨城后剩余可活动时间不足 2 小时时不安排正式景点。
- 时间冲突或体力超限时保存按钮禁用并显示冲突项目。

---

## Phase 6: AI 行程生成、偏好摘要和护栏

**交付内容**：
- 实现 AI 适配层：初始行程生成、途中重排、旅行偏好摘要；本地默认 mock，真实模型通过环境变量开启。
- 实现生成前偏好摘要展示，可解释、可修改、可删除。
- 实现 AI 护栏后验校验，任何结果违反返程、儿童、饮食、时间、体力规则都被拒绝。

**关键文件**：
- `family-trip-planner/src/services/ai/aiClient.ts` — AI 服务接口和超时控制。
- `family-trip-planner/src/services/ai/clientFactory.ts` — 环境变量驱动的 AI mock/custom 适配选择。
- `family-trip-planner/src/services/ai/proxyAiClient.ts` — 服务端 AI 代理客户端；小程序生产环境通过 `wx.cloud.callFunction` 调用 `aiProxy`，第三方请求只发送最小化旅行事实。
- `family-trip-planner/src/services/ai/mockAiClient.ts` — 本地可测 mock 生成器。
- `family-trip-planner/src/services/ai/promptBuilders.ts` — 初始行程、重排、偏好摘要提示构造。
- `family-trip-planner/src/services/ai/guardrails.ts` — AI 输出后验校验。
- `family-trip-planner/src/domain/preferences/insightEngine.ts` — 旅行偏好标签和解释依据。
- `family-trip-planner/src/components/ai/PreferenceInsightPanel.tsx` — 偏好摘要确认面板。
- `family-trip-planner/src/components/ai/GenerationProgress.tsx` — 生成进度和 60 秒超时提示。

**验收标准**：
- AI 生成必须先预览，负责人确认后保存。
- 偏好不足时显示追问项，不默认套用适中模式。
- 违反返程交通、儿童随成人、饮食硬约束、时间冲突、体力上限的 AI 结果被拒绝。
- 生成或重排超 60 秒保留原计划并允许重试。

---

## Phase 7: 餐饮推荐、预算和排队替换

**交付内容**：
- 实现餐厅筛选：评分不低于 4.5、口味相近、儿童友好、全员硬约束、每日正餐预算。
- 实现“排队太久”：读取等待时间或手动输入，超过 60 分钟替换餐厅并重排当天剩余行程。
- 实现当地代表性小吃“顺路可尝”，最多额外绕行 10 分钟，不占固定时间和正餐预算。

**关键文件**：
- `family-trip-planner/src/services/restaurant/restaurantClient.ts` — 餐厅评分、排队和候选数据接口。
- `family-trip-planner/src/services/restaurant/mockRestaurantClient.ts` — 本地餐厅 mock 数据。
- `family-trip-planner/src/domain/restaurant/filterRestaurants.ts` — 评分、口味、儿童友好、硬约束过滤。
- `family-trip-planner/src/domain/restaurant/budget.ts` — 每日全家正餐预算计算。
- `family-trip-planner/src/domain/restaurant/snacks.ts` — 顺路小吃推荐规则。
- `family-trip-planner/src/components/restaurant/QueueTooLongSheet.tsx` — 排队太久触发和等待时间输入。
- `family-trip-planner/src/components/restaurant/RestaurantAlternativeList.tsx` — 替代餐厅列表和无结果说明。

**验收标准**：
- 等待超过 60 分钟时可生成替代餐厅。
- 替代餐厅最多额外增加 30 分钟通勤。
- 无法满足 4.5 评分和硬约束时显示无合适结果并列出冲突条件。
- 必吃餐厅超预算时保留并警告，其他推荐控制在预算内。

---

## Phase 8: 地图、路线、导航和离线查看

**交付内容**：
- 实现地图主界面：全屏地图 + 底部日程抽屉。
- 接入腾讯位置服务适配层，支持地点解析、距离计算、路线规划；无密钥时使用 mock。
- 实现“开始行程”、默认导航到当前项目、手动选择目的地、已完成/仍在进行/跳过。
- 实现行程确认后的自动离线缓存和 2 秒内离线查看。

**关键文件**：
- `family-trip-planner/src/pages/trips/detail/index.tsx` — 当前旅行地图主界面。
- `family-trip-planner/src/components/map/TripMap.tsx` — 地图、marker、路线 polyline。
- `family-trip-planner/src/components/itinerary/DayDrawer.tsx` — 底部日程抽屉。
- `family-trip-planner/src/components/itinerary/CurrentItemActions.tsx` — 开始、完成、仍在进行、跳过。
- `family-trip-planner/src/services/map/tencentMapClient.ts` — 腾讯位置服务 WebService 适配，支持地址解析和驾车路线。
- `family-trip-planner/src/services/map/mockMapClient.ts` — 本地地图 mock。
- `family-trip-planner/src/services/navigation/navigationLauncher.ts` — 腾讯地图/微信地图调起。
- `family-trip-planner/src/services/offline/offlineCache.ts` — 已确认行程、地点和基础路线缓存。

**验收标准**：
- 当前项目由负责人点击“开始行程”决定。
- 点击导航默认到当前项目，也可从当天列表选目的地。
- 上一项未完成且到下一项计划时间时提醒确认状态。
- 断网时已缓存行程 2 秒内可见，AI 重排、天气、交通、餐厅查询禁用并提示。

---

## Phase 9: 途中重排、分组和差异确认

**交付内容**：
- 实现“太累了”触发：选择疲劳成员，生成当天剩余行程重排。
- 实现临时分组方案：成员名单确认、每组路线、会合地点、会合时间、负责人代确认到达。
- 实现新旧差异页，首版突出取消项目和新增项目。

**关键文件**：
- `family-trip-planner/src/pages/reroute/index.tsx` — 重排流程容器。
- `family-trip-planner/src/components/reroute/FatigueTrigger.tsx` — 太累了触发和疲劳成员选择。
- `family-trip-planner/src/components/reroute/RerouteDiff.tsx` — 取消/新增项目差异展示。
- `family-trip-planner/src/components/reroute/GroupPlanEditor.tsx` — 分组成员确认。
- `family-trip-planner/src/domain/reroute/fatigueStrategy.ts` — 附近低体力、分组、回酒店优先级。
- `family-trip-planner/src/domain/reroute/groupSafety.ts` — 儿童随成人、单成年人禁止拆分规则。
- `family-trip-planner/src/domain/reroute/priorityCarryover.ts` — 必去挪后续日期、想去/可放弃删除规则。
- `family-trip-planner/src/store/rerouteStore.ts` — 重排次数、草稿和确认状态。

**验收标准**：
- 太累了重排优先低体力景点，其次分组，最后回酒店。
- 分组中每个儿童至少跟随一名成年人；只有一名成年人时禁止拆分。
- 会合超时 15 分钟未确认时提醒负责人。
- 每天超过 20 次途中 AI 重排后禁止继续 AI 重排，但仍可手动调整。

---

## Phase 10: 天气、高温、订阅消息和复盘

**交付内容**：
- 实现天气和高温检查：户外项目前 24 小时降雨概率 70% 或 35°C 及以上提醒。
- 实现微信订阅消息授权入口，未授权或发送失败时降级站内提醒。
- 实现出发前 24 小时离线缓存检查和失败提醒。
- 实现旅行结束复盘，记录争执次数、AI 是否直接接受、重排有效性，可跳过。

**关键文件**：
- `family-trip-planner/src/services/weather/weatherClient.ts` — 天气服务接口。
- `family-trip-planner/src/services/weather/mockWeatherClient.ts` — 本地天气 mock。
- `family-trip-planner/src/domain/weather/weatherRules.ts` — 降雨和高温触发规则。
- `family-trip-planner/src/services/notifications/subscribeMessage.ts` — 微信订阅消息授权和发送适配。
- `family-trip-planner/src/services/notifications/inAppNotifications.ts` — 站内提醒。
- `family-trip-planner/src/services/offline/cacheHealthCheck.ts` — 出发前 24 小时缓存检查。
- `family-trip-planner/src/pages/feedback/index.tsx` — 旅行结束复盘。
- `family-trip-planner/src/domain/metrics/qualitySignals.ts` — 争执次数、直接接受率和告警信号。

**验收标准**：
- 降雨概率 70% 或高温 35°C 及以上在 24 小时前生成提醒。
- 未授权订阅消息时，小程序内提醒可见。
- 高温重排默认将户外项目替换为室内项目。
- 复盘可跳过，跳过不计入指标。

---

## Phase 11: 隐私、安全、可访问性和发布准备

**交付内容**：
- 完成敏感数据加密字段处理、第三方最小化传输和隐私说明页面。
- 完成字体放大、地图状态图标 + 文字、错误/空/加载/成功状态统一收口。
- 完成构建产物检查、环境变量样例、真实外部服务接入说明和发布前冒烟测试。

**关键文件**：
- `family-trip-planner/src/services/privacy/dataMinimizer.ts` — 第三方请求数据最小化。
- `family-trip-planner/src/services/privacy/encryption.ts` — 敏感字段加密/解密接口。
- `family-trip-planner/src/pages/settings/privacy.tsx` — 隐私和个性化历史管理。
- `family-trip-planner/src/components/common/StateView.tsx` — 空、加载、错误、成功状态组件。
- `family-trip-planner/src/components/common/AccessibleStatusBadge.tsx` — 图标 + 文本状态标识。
- `family-trip-planner/.env.example` — 外部服务密钥示例。
- `family-trip-planner/docs/release-checklist.md` — 小程序发布、AppID、CloudBase、地图和订阅消息检查清单。

**验收标准**：
- 第三方请求不包含成员姓名，只包含必要城市、地点、时间和匿名偏好。
- 个性化历史默认关闭，可开启、关闭、清空，默认保留 1 年。
- 微信字体放大后主要按钮和行程信息仍可读可点。
- `pnpm typecheck`、`pnpm test`、`pnpm build:weapp` 全部通过。

---

## 技术栈

| 层级 | 技术 | 版本 | 说明 |
|------|------|------|------|
| 小程序框架 | Taro | 4.2.0 | 官方跨端框架，支持 React 开发微信小程序；首版只启用 weapp |
| UI 框架 | React | 18.2.0 | 与 Taro 4.2 peer 依赖对齐，组件化实现表单、地图抽屉和状态页 |
| 语言 | TypeScript | 6.0.3 | 全量类型约束，减少复杂行程规则出错 |
| 状态管理 | Zustand | 5.0.14 | 轻量管理会话、成员、旅行、重排草稿 |
| 运行时校验 | Zod | 4.4.3 | 表单、外部服务、AI 输出 schema 校验 |
| 测试 | Vitest | 4.1.9 | 领域规则和适配层单元测试 |
| 后端 | CloudBase 云开发 | 当前官方服务 | 小程序云数据库、云函数、云存储；本地先用仓储 mock |
| 地图路线 | 腾讯位置服务 WebService API | 当前官方服务 | 地址解析和驾车路线；需 key、合法域名和配额 |
| 天气 | 天气服务端代理 API | 环境变量配置 | 需能提供未来 24 小时降雨概率和温度；第三方天气密钥不进小程序端 |
| AI | AI 服务端代理 API | 环境变量配置 | 默认 mock；真实模型只经服务端代理接入，小程序端不放模型供应商密钥 |
| 包管理器 | pnpm | 由 Corepack 或本地安装提供 | 锁定依赖、支持脚本验证 |

---

## 数据库表

| 表名 | 所属 Phase | 用途 |
|------|-----------|------|
| `user_accounts` | Phase 2 | 负责人账号、微信 openid、注销恢复期 |
| `family_members` | Phase 3 | 可复用家庭成员档案 |
| `trips` | Phase 4 | 旅行基础信息、状态、默认预算、个性化开关 |
| `trip_member_snapshots` | Phase 4 | 每趟旅行的成员快照 |
| `city_segments` | Phase 4 | 多城市旅行段、酒店、城市预算 |
| `transport_segments` | Phase 4 | 往返和城市间交通 |
| `place_candidates` | Phase 4 | 候选景点和优先级 |
| `restaurant_candidates` | Phase 4 | 指定餐厅、推荐餐厅和优先级 |
| `itinerary_items` | Phase 5 | 正式行程项目、时间、地点、状态 |
| `preference_insights` | Phase 6 | 可解释旅行偏好摘要和有效期 |
| `reroute_plans` | Phase 9 | 重排草稿、新旧差异、确认状态 |
| `notifications` | Phase 10 | 天气、高温、缓存和会合提醒 |
| `offline_caches` | Phase 8 | 行程离线缓存版本和状态 |
| `feedback` | Phase 10 | 旅行结束复盘和质量信号 |

---

## 功能依赖图

- Phase 1 是所有后续 Phase 的根依赖。
- Phase 2 依赖 Phase 1，提供账号和仓储。
- Phase 3 依赖 Phase 2，提供成员约束。
- Phase 4 依赖 Phase 3，旅行必须选择成员。
- Phase 5 依赖 Phase 4，排程必须消费旅行输入。
- Phase 6 依赖 Phase 5，AI 输出必须经过确定性规则校验。
- Phase 7 依赖 Phase 3、Phase 5、Phase 6，餐饮推荐要消费成员规则和行程时间。
- Phase 8 依赖 Phase 5，地图和离线展示正式行程。
- Phase 9 依赖 Phase 6、Phase 7、Phase 8，途中重排要消费 AI、餐饮、路线和当前状态。
- Phase 10 依赖 Phase 8、Phase 9，提醒和复盘基于已确认行程与重排记录。
- Phase 11 依赖全部 P0 功能，做发布前收口。

---

## 开发规则

- 每完成一个 Phase 执行四步走：Code Review → 测试完整性 → 编译验证 → 功能测试。
- 四步走全部通过后才能 commit；当前目录不是 Git 仓库时，记录验证结果，不伪造 commit。
- Commit message 用 `feat`、`fix`、`refactor`、`chore` 前缀。
- 包管理器：pnpm。
- 所有真实外部服务必须走适配层；无 AppID、key、模板 ID、AI key 时使用 mock，不阻塞本地功能闭环。
- 所有 AI 结果必须经过 `guardrails.ts` 后验校验；不能让模型直接写入正式行程。
- 所有可创建的数据都必须可编辑和可删除；删除旅行和注销账号必须二次确认。
- UI 无 Design-Brief 时，遵循 Product-Spec：微信小程序、地图为主、底部抽屉、清晰状态，不自由发挥复杂视觉。

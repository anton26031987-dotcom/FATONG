# 发布前检查清单

## 小程序基础

- 微信小程序 AppID 已配置到 `TARO_APP_WECHAT_APP_ID`。
- `TARO_APP_CLOUDBASE_ENV_ID` 指向正式 CloudBase 环境。
- `package.json` 的 `version` 已确认，`CHANGELOG.md` 有同版本条目。
- 上传环境变量按根目录 `release.env.example` 准备；本机可复制为被忽略的 `release.env`，发布脚本会自动读取；CI 仍应使用 secret。
- 构建命令 `pnpm build:weapp` 通过，`dist/` 不提交到仓库。
- 微信开发者工具中按 `docs/real-device-smoke-test.md` 完成真机预览，首页、创建旅行、行程预览、地图详情、途中重排、复盘页均可打开。

## 外部服务

- 腾讯位置服务 key 已配置到 `TARO_APP_TENCENT_MAP_KEY`，合法域名和调用配额已确认。
- 天气服务提供未来 24 小时降雨概率和温度，`TARO_APP_WEATHER_PROVIDER` 已配置；生产小程序通过 `wx.cloud.callFunction` 调用 `weatherProxy`。
- AI 调用只走 `wx.cloud.callFunction` 到 `aiProxy`，小程序端不放模型供应商密钥。
- 微信订阅消息模板已配置到 `TARO_APP_SUBSCRIBE_WEATHER_TEMPLATE_ID`。
- CloudBase 云函数 `sendSubscribeMessage` 已部署，云函数环境变量 `SUBSCRIBE_WEATHER_TEMPLATE_ID` 和 `SUBSCRIBE_MESSAGE_FIELD_MAP` 与微信模板字段一致；失败时小程序内提醒能兜底。
- 云函数 `aiProxy` 和 `weatherProxy` 已部署；生产小程序不得配置 `TARO_APP_AI_PROXY_BASE_URL` 或 `TARO_APP_WEATHER_API_BASE_URL` 走公开 HTTP。

## 隐私与安全

- 第三方请求使用 `dataMinimizer`，不包含成员姓名。
- 敏感字段走 `encryption` 适配接口；生产环境接入 CloudBase 加密或服务端密钥管理。
- 个性化历史默认关闭，隐私页可开启、关闭、清空。
- 删除旅行和注销账号均有二次确认；注销账号 7 天恢复期逻辑通过测试。
- `.env` 和真实密钥不提交，只提交 `.env.example`。

## 可访问性

- 微信字体放大后，主要按钮最小高度不低于 88px，行程信息不依赖单一颜色表达状态。
- 地图离线状态同时显示图标和文字。
- 空、错误、加载、成功状态使用统一 `StateView` 或等价文案组件。

## 验证命令

本机 shell 必须能直接执行 `node` 和 `pnpm`。如果 `pnpm release:verify` 报 `node is not recognized`，按 `docs/windows-release-environment.md` 修好 Windows PATH 后重新打开终端执行。
如果当前 shell 临时没有 `pnpm`，可先运行 `node scripts/release-local-verify.mjs` 或 `pnpm release:local-verify` 做本地 fallback 验证；它会跑类型检查、测试、云函数校验、小程序构建、严格预检、发布诊断和 `git diff --check`，但不能替代正式上传前的 `pnpm peers check` 和 `pnpm audit --prod`。`release:ready` 会拒绝使用 fallback 证据的上传候选。
如果当前 shell 有 `node` 但没有 `pnpm`，优先使用 `node scripts/portable-pnpm.mjs release:evidence -- --manual-upload` 刷新正式发布证据；它会下载并执行 `package.json` 固定的 `pnpm@11.5.3`，不同于 fallback 验证。

```bash
pnpm release:verify
```

`pnpm release:verify` 会依次执行 peer 检查、类型检查、单元测试、小程序构建、生产依赖审计和 `dist/` 产物隐私扫描。
它也会执行 `pnpm cloudfunctions:verify`，检查云函数目录、环境变量样例、OpenAPI 权限和 JS 语法。

正式上传前还要执行：

```bash
pnpm release:preflight
pnpm release:artifact -- --write
pnpm release:evidence -- --manual-upload
pnpm release:next
pnpm release:doctor
pnpm release:ready
```

`pnpm release:preflight` 会严格检查真实 AppID 和生产环境变量，缺凭据时失败是正确结果。
`pnpm release:artifact -- --write` 会把当前 `dist/` 的文件数量、总大小和 SHA-256 清单写入 `docs/release-artifact-manifest.json`，用于确认真机测试和上传使用的是同一个候选产物。
`pnpm release:evidence -- --manual-upload` 会重新执行本地发布门禁，并把日期、候选产物、git 状态、微信开发者工具版本、手动上传渠道、推荐上传版本/说明和本地命令结果写入 `docs/release-manual-evidence.md`；它不会勾选 CloudBase、真机预览、上传账号等人工确认项。
`pnpm release:next` 会按执行顺序列出还没完成的人工动作，以及每组完成后要运行的证据标记命令。
如果 `release:next` 第一项是 `Formal pnpm release evidence`，必须运行真实 pnpm 门禁。可以在 PATH 正常的 shell 里运行 `pnpm release:evidence -- --manual-upload`，也可以用 `node scripts/portable-pnpm.mjs release:evidence -- --manual-upload` 完成同一项正式 pnpm 证据；不要用 `release:local-verify` fallback 代替。
微信开发者工具手动上传时，版本号和项目备注直接使用 `docs/release-manual-evidence.md` 里的 `Recommended upload version` 和 `Recommended upload description`。
`pnpm release:doctor` 不上传、不打印密钥；它会列出 CloudBase 控制台、云函数环境变量、人工证据记录、微信 CI 上传凭证等仍需人工确认的项。
`pnpm release:ready` 是最终上传门禁；它要求无 `FAIL`/`WARN`，并且 `docs/release-manual-evidence.md` 对选定的手动上传路径没有空字段或未勾选必需项。
人工确认结果统一记录到 `docs/release-manual-evidence.md`，只记录截图、状态和变量名，禁止粘贴密钥值。
`release:doctor` 会检查该证据记录是否仍有空字段、未勾选的生产必需项、上传方式对应证据或疑似密钥值，并列出具体缺失标签；它不能替代人工核对截图和控制台状态。
真机预览验收按 `docs/real-device-smoke-test.md` 执行；本地体验模式只能证明 UI 可继续，不能证明生产云同步已通过。
手动上传时按 `docs/manual-upload-handoff.md` 执行最后的 CloudBase、真机预览和上传记录步骤。
人工证据可用 `pnpm release:evidence:manual -- --list` 查看待办；确认完成后再用该脚本勾选，禁止用它替代实际控制台和手机验证。
任何 `release:evidence:manual -- --mark ...` 命令都必须带 `--note`，或者同时带 `--decision` 和 `--reason`；脚本会拒绝没有说明的人工勾选。
`project.config.json` 里的 `appid` 必须和 `TARO_APP_WECHAT_APP_ID` 一致。
如果缺少环境变量，预检会列出每个变量的放置位置；根目录 `release.env.example` 是准备清单，不是生产密钥文件；`release.env` 是本机私有文件，不提交仓库。

自动上传入口：

```bash
pnpm release:upload
```

上传脚本会先执行严格预检，再调用发布环境中的 `miniprogram-ci`。`miniprogram-ci` 不作为项目依赖提交，因为当前版本带入大量旧构建依赖；只在隔离上传机器临时安装。微信上传私钥必须通过 `WECHAT_CI_PRIVATE_KEY_PATH` 指向项目目录外的本地文件，禁止放进仓库目录。
上传脚本在调用严格预检和 `miniprogram-ci` 前，会先执行最终 `release:ready -- --upload` 等价门禁；自动上传路径同样必须补齐人工证据、CI 凭证证据和上传决定记录，不能绕过发布证据。
如果要让诊断命令按自动上传标准检查凭证，执行 `pnpm release:doctor -- --upload`。

## CloudBase console setup

- Follow `docs/cloudbase-console-setup.md` for the production CloudBase console path.
- The production CloudBase EnvId is `cloud1-d2gns0049ac0028d5`.
- Create the database collection `secure_repository_states` before testing WeChat login persistence.
- Keep CloudBase function secrets in each function environment, not in mini program build variables.

## CloudBase secure repository

- Deploy `cloudfunctions/secureRepository` before production upload.
- Configure `SECURE_REPOSITORY_KEY` only in the cloud function environment.
- Verify cloud database `secure_repository_states.payload` starts with `enc:v1:` and does not expose openid, member names, hotel names, or hotel addresses.

## CloudBase subscribe message

- Deploy `cloudfunctions/sendSubscribeMessage` before production upload.
- Configure `SUBSCRIBE_WEATHER_TEMPLATE_ID` in the cloud function environment.
- If the WeChat template fields are not `thing1`, `thing2`, and `time3`, configure `SUBSCRIBE_MESSAGE_FIELD_MAP`.
- Confirm `cloudfunctions/sendSubscribeMessage/config.json` includes `subscribeMessage.send` openapi permission.

## External adapter contracts

- Deploy `cloudfunctions/aiProxy` before production upload.
- Configure `AI_PROVIDER_BASE_URL`, `AI_PROVIDER_API_KEY`, `AI_PROVIDER_ITINERARY_PATH`, `AI_PROVIDER_REROUTE_PATH`, and `AI_PROVIDER_PREFERENCES_PATH` only in the `aiProxy` cloud function environment.
- The mini program calls `aiProxy` through `wx.cloud.callFunction` actions `/itinerary`, `/reroute`, and `/preferences`; do not expose model-provider keys in the mini program.
- The AI proxy requires WeChat cloud function authentication and receives only minimized trip facts, whitelisted reroute metadata, and whitelisted candidate itinerary fields. Keep this boundary intact when changing proxy contracts.
- Deploy `cloudfunctions/weatherProxy` before production upload.
- Configure `WEATHER_PROVIDER_NAME=qweather`, `WEATHER_PROVIDER_BASE_URL`, `WEATHER_PROVIDER_API_KEY`, `WEATHER_PROVIDER_FORECAST_PATH=/v7/weather/24h`, and `WEATHER_PROXY_TIMEOUT_MS=10000` only in the `weatherProxy` cloud function environment.
- `WEATHER_PROVIDER_BASE_URL` is the QWeather API Host from QWeather Console > Setting, not the credential ID. It may include or omit `https://`.
- The mini program calls `weatherProxy` through `wx.cloud.callFunction` action `/forecast` and expects `rainProbability`, `maxTemperatureCelsius`, and optional `available`.
- `TARO_APP_TENCENT_MAP_KEY` must have Tencent Location Service WebService permissions for geocoder and driving direction APIs, and the WeChat request domain must allow `https://apis.map.qq.com`.

## 发布就绪报告

- 每次上传前更新 `docs/release-readiness-report.md`。
- 每次上传前完成 `docs/release-manual-evidence.md`，把 CloudBase 归属、云函数环境变量、真机预览和上传方式证据补齐。
- 每次上传前运行 `pnpm release:ready`，只有输出 `Release ready: yes` 才进入微信开发者工具上传。
- 当前 Taro 4.2 工具链仍有两个仅开发/构建阶段的上游 high advisory：`git-clone` 和 `html-minifier`。生产依赖审计以 `pnpm audit --prod` 为发布门禁；完整说明见发布就绪报告。

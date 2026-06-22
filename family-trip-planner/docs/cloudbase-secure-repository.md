# CloudBase 云函数

`secureRepository` 是家庭旅行计划小程序的生产账号与存储入口。小程序端通过 `wx.cloud.callFunction` 请求当前微信登录态，云函数使用可信 `OPENID` 生成哈希化负责人账号；仓库状态也按 `OPENID` 的 SHA-256 哈希分桶保存，并在写入云数据库前使用服务端环境变量派生 AES-256-GCM 密钥完成整包加密。

`sendSubscribeMessage` 是微信订阅消息发送入口。小程序端先通过 `wx.requestSubscribeMessage` 取得授权，云函数再使用 `cloud.openapi.subscribeMessage.send` 给当前 `OPENID` 发送天气、离线缓存或重排提醒。

`aiProxy` 和 `weatherProxy` 是通过 `wx.cloud.callFunction` 调用的云函数代理，用于把小程序端的 AI 与天气请求转发到服务端配置的供应商，避免在小程序端暴露第三方天气密钥或模型供应商密钥。

## 部署前提

- 小程序端配置 `TARO_APP_CLOUDBASE_ENV_ID` 和 `TARO_APP_WECHAT_APP_ID`。
- 云函数环境变量配置 `SECURE_REPOSITORY_KEY`，长度不少于 32 字节；只放在云函数环境或 `cloudfunctions/secureRepository/.env.example` 样例中。
- 云函数环境变量配置 `SUBSCRIBE_WEATHER_TEMPLATE_ID`，只放在 `sendSubscribeMessage` 云函数环境或 `cloudfunctions/sendSubscribeMessage/.env.example` 样例中。
- 如微信订阅模板字段不是默认的 `thing1`、`thing2`、`time3`，配置 `SUBSCRIBE_MESSAGE_FIELD_MAP`，例如 `{"title":"thing4","message":"thing5","scheduledAt":"time6"}`。
- `aiProxy` 云函数环境变量配置 `AI_PROVIDER_BASE_URL`、`AI_PROVIDER_API_KEY` 和各接口路径，只放在云函数环境或 `cloudfunctions/aiProxy/.env.example` 样例中。
- `weatherProxy` 云函数环境变量配置 `WEATHER_PROVIDER_BASE_URL`、`WEATHER_PROVIDER_API_KEY` 和 `WEATHER_PROVIDER_FORECAST_PATH`，只放在云函数环境或 `cloudfunctions/weatherProxy/.env.example` 样例中。
- 云数据库创建集合 `secure_repository_states`。
- 云函数目录执行 `npm install` 后上传部署 `cloudfunctions/secureRepository`、`cloudfunctions/sendSubscribeMessage`、`cloudfunctions/aiProxy` 和 `cloudfunctions/weatherProxy`。

## 数据边界

- AI、天气、地图、餐厅推荐等第三方适配器只接收最小化旅行事实，不接收成员姓名、关系或酒店敏感字段；AI 代理还会拒绝包含 `tripId`、`ownerOpenId`、酒店名或酒店地址的请求。
- CloudBase 属于一方账号与存储通道，`secureRepository` 的 `getSession` action 只返回哈希化负责人账号，不把原始 `OPENID` 发回小程序端；`loadState` 和 `saveState` 接收登录用户的仓库状态，并在服务端加密后落库。
- 小程序本地仓库只作为未配置云环境时的开发降级，仍会对 openid、成员姓名、生日、忌口、酒店名和酒店地址做 AES-GCM 加密。

## 验收点

- `createCloudbaseRepository()` 在存在 `TARO_APP_CLOUDBASE_ENV_ID` 且 `wx.cloud.callFunction` 可用时返回 CloudBase 仓库。
- `loginWithWechat()` 在存在 `TARO_APP_CLOUDBASE_ENV_ID` 且 `wx.cloud.callFunction` 可用时调用 `secureRepository` 的 `getSession`，返回 `owner-<hash>` 和 `openid-hash-<hash>`，不暴露原始微信 `OPENID`。
- 生产发布前确认云数据库内 `payload` 以 `enc:v1:` 开头，且文档 ID 与字段明文中不出现成员姓名、酒店名、openid。
- 不把 `SECURE_REPOSITORY_KEY` 写入小程序端环境变量或前端代码。
- `sendSubscribeMessage` 的 `config.json` 声明 `subscribeMessage.send` openapi 权限，模板字段映射和微信公众平台模板一致。
- `aiProxy` 通过 `wx.cloud.callFunction` action `/itinerary`、`/reroute` 和 `/preferences` 提供代理能力，要求微信云函数登录态，供应商密钥仅存在于云函数环境。
- `weatherProxy` 通过 `wx.cloud.callFunction` action `/forecast` 提供代理能力，要求微信云函数登录态，并输出 `rainProbability`、`maxTemperatureCelsius`、`available` 等小程序端契约字段。

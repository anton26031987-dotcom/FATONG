# CloudBase Console Setup

This checklist is for the production WeChat CloudBase environment:

```text
AppID: wx83c0c6ba0b731f80
EnvId: cloud1-d2gns0049ac0028d5
```

Keep real secrets in the CloudBase console or local ignored `release.env`. Do not commit them.

## 1. Confirm Environment

1. Open WeChat Developer Tools.
2. Open the `family-trip-prod` project.
3. Click the cloud icon or Cloud Development entry.
4. Confirm the selected environment is `cloud1-d2gns0049ac0028d5`.

If the console shows an alarm-group system error under Settings, ignore it for release setup. It is not the database or cloud-function configuration path.

## 2. Create Database Collection

1. In the CloudBase console, click **Database** in the left sidebar.
2. Initialize the database if the console asks for initialization.
3. Click **Create Collection** or **Add Collection**.
4. Use this exact collection name:

```text
secure_repository_states
```

5. Use the most restrictive permission available:
   - Prefer **cloud functions only** or **server side only** access.
   - If that option is not shown, use **creator only** temporarily.
   - Do not use public read or public write.

The mini program should not directly read or write this collection. `cloudfunctions/secureRepository` reads and writes it after deriving the user owner key from trusted WeChat cloud context.

## 3. Deploy Cloud Functions

Deploy these directories from WeChat Developer Tools or the CloudBase console:

```text
cloudfunctions/secureRepository
cloudfunctions/sendSubscribeMessage
cloudfunctions/aiProxy
cloudfunctions/weatherProxy
```

In WeChat Developer Tools, the usual path is:

1. Open the file tree.
2. Find the `cloudfunctions` directory.
3. Right-click each cloud-function folder.
4. Choose upload/deploy for the current environment.
5. Repeat until all four functions are deployed.

## 4. Configure Cloud Function Environment Variables

Set these in CloudBase, under each cloud function's configuration/environment variables.

### secureRepository

Generate a strong secret locally:

```bash
pnpm cloudfunctions:secret
```

Copy only the printed value into CloudBase. Do not paste it into committed files.

```text
SECURE_REPOSITORY_KEY=<a long random production secret>
```

### sendSubscribeMessage

```text
SUBSCRIBE_WEATHER_TEMPLATE_ID=<WeChat subscribe message template id>
SUBSCRIBE_MESSAGE_FIELD_MAP=<optional JSON mapping if template fields differ>
WECHAT_MINIPROGRAM_STATE=formal
```

### aiProxy

```text
AI_PROVIDER_NAME=<provider display name>
AI_PROVIDER_BASE_URL=<provider API base URL>
AI_PROVIDER_API_KEY=<provider API key>
AI_PROVIDER_ITINERARY_PATH=<itinerary endpoint path>
AI_PROVIDER_REROUTE_PATH=<reroute endpoint path>
AI_PROVIDER_PREFERENCES_PATH=<preferences endpoint path>
AI_PROXY_TIMEOUT_MS=15000
```

### weatherProxy

```text
WEATHER_PROVIDER_NAME=qweather
WEATHER_PROVIDER_BASE_URL=<QWeather API Host from Console - Setting, for example https://abcxyz.qweatherapi.com>
WEATHER_PROVIDER_API_KEY=<QWeather API KEY>
WEATHER_PROVIDER_FORECAST_PATH=/v7/weather/24h
WEATHER_PROXY_TIMEOUT_MS=10000
```

`WEATHER_PROVIDER_BASE_URL` is the QWeather API Host, not the credential ID. In QWeather Console, open **Setting** and copy the API Host shown there. It can be pasted with or without `https://`; the cloud function normalizes it to HTTPS.

## 5. Configure Mini Program Upload Environment

Local `release.env` is ignored by git and already contains:

```text
TARO_APP_WECHAT_APP_ID=wx83c0c6ba0b731f80
TARO_APP_CLOUDBASE_ENV_ID=cloud1-d2gns0049ac0028d5
```

Before real upload, add these values locally or in CI secrets:

```text
TARO_APP_TENCENT_MAP_KEY=<Tencent Location Service WebService key>
TARO_APP_WEATHER_PROVIDER=<weather provider display name>
TARO_APP_SUBSCRIBE_WEATHER_TEMPLATE_ID=<WeChat subscribe message template id>
```

For automated upload through `miniprogram-ci`, also set:

```text
WECHAT_CI_PRIVATE_KEY_PATH=<local path outside this project directory>
WECHAT_CI_VERSION=0.1.0
WECHAT_CI_DESC=<upload description>
WECHAT_CI_ROBOT=1
```

## 6. Verify Before Upload

Run:

```bash
pnpm release:verify
pnpm release:preflight
pnpm release:doctor
```

`release:verify` can pass before all external values exist. `release:preflight` must pass before production upload.
`release:doctor` does not upload or print secrets; it reports which CloudBase console and upload-machine checks are still manual.

If `release:preflight` reports missing variables, configure exactly the variables it lists and rerun it.

## 7. Troubleshoot `Env Not Exists`

If WeChat Developer Tools or phone preview reports `cloud.callFunction:fail ... [100003] Env Not Exists`, verify these items in order:

1. In WeChat Developer Tools, open **Project Settings** and confirm the AppID is `wx83c0c6ba0b731f80`.
2. Open Cloud Development and confirm the selected environment is exactly `cloud1-d2gns0049ac0028d5`.
3. In the CloudBase console environment dropdown, confirm the environment belongs to the same mini program AppID, not another Tencent Cloud account or test app.
4. Right-click the `cloudfunctions` root in WeChat Developer Tools and ensure the current environment is `cloud1`.
5. Redeploy all four cloud functions to that same selected environment.
6. Close and reopen WeChat Developer Tools, then click **Compile** and **Preview** again.
7. If it still fails, create a fresh CloudBase environment under this AppID, copy its new EnvId into local `release.env`, rebuild `dist/`, redeploy the four functions, and preview again.

Do not treat local experience mode as proof that CloudBase is fixed. It only proves the mini program UI can continue without cloud persistence.

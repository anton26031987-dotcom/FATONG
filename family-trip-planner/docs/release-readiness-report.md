# Release Readiness Report

Date: 2026-06-22
Target: WeChat Mini Program
Candidate output: `dist/`

## Status

The codebase is ready for WeChat Developer Tools preview after external credentials are configured.
The production WeChat Mini Program AppID is configured in `project.config.json`.
The production CloudBase env id is configured for this local release run through ignored `release.env`.

Observed completed from local config and user-provided console screenshots:

- The production `release.env` values for AppID, CloudBase EnvId, Tencent Map key, weather provider name, and subscribe-message template id are configured locally.
- The CloudBase database collection `secure_repository_states` exists.
- The four CloudBase functions `secureRepository`, `sendSubscribeMessage`, `aiProxy`, and `weatherProxy` are deployed.
- The WeChat request domain includes `https://apis.map.qq.com`.
- The `weatherProxy` QWeather environment variables were configured in CloudBase by the project owner on 2026-06-22.

Hard external blockers before real upload:

- Resolve the current WeChat CloudBase `Env Not Exists` error observed in real-device preview. Until this is fixed, WeChat login and cloud persistence fall back to local experience mode and are not proof of production cloud sync.
- Configure `aiProxy` with a real model provider, base URL, API key, and endpoint paths, or explicitly accept that AI planning uses the current mock/fallback behavior.
- Smoke test `secureRepository`, `sendSubscribeMessage`, `weatherProxy`, and `aiProxy` from WeChat Developer Tools after each cloud-function environment variable change.
- Complete `docs/release-manual-evidence.md` for the selected upload candidate. Record screenshots/status only; do not paste credential values.
- Use `release.env.example` as the upload environment checklist; keep copied production values in shell or CI secrets, not in git.
- Run real-device preview in WeChat Developer Tools under the logged-in publisher account. This candidate currently uses manual WeChat Developer Tools upload; automated CI upload can be configured later if needed.

## Verification

Current local verification on 2026-06-22:

- `pnpm peers check`: pass.
- `package.json` version and `CHANGELOG.md` version entry: pass.
- `tsc --noEmit`: pass.
- `vitest run`: pass, 35 files and 204 tests.
- `node scripts/cloudfunctions-verify.mjs`: pass.
- `taro build --type weapp`: pass.
- `pnpm audit --prod`: no known vulnerabilities.
- `pnpm release:verify`: pass.
- `node scripts/release-preflight.mjs --strict-upload`: pass with local ignored `release.env`.
- `node scripts/release-artifact-manifest.mjs --write`: pass; `docs/release-artifact-manifest.json` matches the current `dist/` candidate with 56 files, 577099 bytes, and manifest SHA-256 `2d09740323745cd35b87bf4c16ca42983853e37ac8a6946141965dc129d73830`.
- `pnpm release:evidence -- --manual-upload`: pass; local release evidence was written to `docs/release-manual-evidence.md` with the detected WeChat Developer Tools version, manual upload channel, and recommended upload version/description.
- `pnpm release:doctor`: pass for local artifacts; it still prints generic manual reminders that local code cannot prove, but the selected release candidate has AppID and runtime-variable-name evidence recorded.
- `pnpm release:ready`: intentionally not ready yet because `docs/release-manual-evidence.md` still has required manual items for real-device smoke testing, upload account/version/root confirmation, upload decision, and reason.
- `pnpm release:next`: available to print the remaining actions in execution order before re-running `pnpm release:ready`.
- `pnpm release:evidence:manual -- --list`: lists the remaining manual evidence keys; after actual console or phone verification, the same script can mark confirmed groups without pasting secrets.
- 2026-06-22 supplemental `node scripts/release-local-verify.mjs` fallback verification also passed through bundled Node because the current shell did not expose `pnpm`: `tsc --noEmit`, `vitest run` (35 files, 204 tests), `node scripts/cloudfunctions-verify.mjs`, `taro build --type weapp`, `node scripts/release-preflight.mjs --strict-upload`, `node scripts/release-artifact-manifest.mjs --write`, `node scripts/release-doctor.mjs`, and `git diff --check`.
- 2026-06-22 formal pnpm release evidence was refreshed with `pnpm@11.5.3`: `pnpm release:verify` passed, including `pnpm peers check` and `pnpm audit --prod`; `pnpm release:preflight`, `pnpm release:doctor`, and `git diff --check` also passed.
- `node scripts/portable-pnpm.mjs` is available to reproduce the formal pnpm gates on Windows shells where Node is available but pnpm is not on PATH.
- Current `docs/release-manual-evidence.md` status: local command evidence, AppID/runtime-variable-name evidence, selected CloudBase environment evidence, and the four deployed cloud-function checklist items are filled. The remaining unchecked required items are real-device smoke evidence and manual upload dialog evidence.
- The final manual upload path is summarized in `docs/manual-upload-handoff.md`.
- `dist/` output: 56 files, 577099 bytes.
- `dist/` forbidden file scan: no `.env`, credentials, `.pem`, `.key`, `.db`, sqlite, session, or cookie files.
- `dist/` secret/path scan: no uncompiled `process.env.TARO_APP_*`, OpenAI/Anthropic keys, developer paths, secure repository key, openid sample, or sensitive fixture values.

- `pnpm release:upload`: not required for the selected manual WeChat Developer Tools upload path. If the release path later changes to automated upload, the script now runs the final ready gate in upload mode before strict preflight and `miniprogram-ci`.

The string scan reports `password` in `dist/base.wxml`; this is Taro's generated input component attribute support, not a stored password or secret.

## Real-device Preview Status

- Home page renders on phone preview.
- Login controls now show loading and a result dialog.
- WeChat login is implemented as CloudBase one-tap login through `secureRepository.getSession`; it does not show an extra WeChat profile authorization page.
- If CloudBase still returns `Env Not Exists`, the mini program enters local experience mode and labels the session as local. This lets testers continue through member and trip flows, but it is not production cloud-sync verification.

## External Adapter Contracts

- AI, weather, map, and restaurant runtime paths now use adapter factories instead of UI components directly importing mock clients.
- WeChat login calls `secureRepository` through `wx.cloud.callFunction` when CloudBase is available. The cloud function derives a stable hashed owner account from trusted `OPENID`; raw `OPENID` is not returned to the mini program.
- AI uses `wx.cloud.callFunction` to call `cloudfunctions/aiProxy` when `TARO_APP_CLOUDBASE_ENV_ID` and the WeChat cloud host are available; otherwise it falls back to the mock client. HTTP proxy URLs are not read from production env and fail strict upload preflight if they appear in env or `dist/`.
- AI proxy requests send only the minimized `payload`, whitelisted reroute metadata, and whitelisted candidate itinerary item fields before reaching the provider.
- AI proxy actions expected by the client: `/itinerary`, `/reroute`, and `/preferences`.
- `cloudfunctions/aiProxy` requires authenticated WeChat cloud context, rejects forbidden sensitive keys, and forwards only whitelisted fields to the configured provider.
- Weather uses `wx.cloud.callFunction` to call `cloudfunctions/weatherProxy` when CloudBase is available; otherwise it falls back to the mock weather client. HTTP weather URLs are not read from production env and fail strict upload preflight if they appear in env or `dist/`.
- Weather proxy action expected by the client: `/forecast`, returning `rainProbability`, `maxTemperatureCelsius`, and optional `available`.
- `cloudfunctions/weatherProxy` requires authenticated WeChat cloud context, validates required request fields, and forwards only city/time/place facts to the provider. It has native QWeather support through `WEATHER_PROVIDER_NAME=qweather`, `WEATHER_PROVIDER_BASE_URL`, `WEATHER_PROVIDER_API_KEY`, and `/v7/weather/24h`.
- Tencent Map uses `TARO_APP_TENCENT_MAP_KEY` when configured; otherwise it falls back to mock map data. The adapter calls Tencent geocoder and driving direction WebService APIs.
- Restaurant recommendations use the restaurant adapter factory and currently fall back to the mock client until a legal, stable score/queue provider is configured and verified.
- Accommodation area suggestions are local estimates from user-entered candidate place coordinates; they do not call hotel inventory APIs or invent bookable hotels.
- AI itinerary output is rejected before preview if it violates planning, child-safety, return-buffer, known-place, or restaurant hard constraints.

## Dependency Mitigations

- Forced `swiper` to `12.1.2` through `pnpm-workspace.yaml` overrides to address GHSA-hmx5-qpq5-p643.
- Aligned React runtime with Taro 4.2 peer expectations: `react` and `react-dom` are `18.2.0`, `@types/react` is `18.3.12`.
- Added `less` and `webpack` versions that satisfy the patched Taro toolchain peer graph.
- Applied available pnpm audit overrides for `got`, `glob`, `http-cache-semantics`, `postcss`, `serialize-javascript`, `uuid`, `webpack`, `webpack-dev-server`, and `esbuild`.

## Residual Toolchain Risks

These are development/build toolchain advisories, not production runtime dependencies. They are not present in `pnpm audit --prod`.

- `git-clone <=0.2.0` via `@tarojs/cli > download-git-repo`, GHSA-8jmw-wjr8-2x66. The advisory lists `>=0.2.1`, but npm has no `git-clone@0.2.1`; latest published version is `0.2.0`.
- `html-minifier <=4.0.0` via `@tarojs/webpack5-runner`, GHSA-pfq8-rq6v-vf5m. The advisory lists `>=4.0.1`, but npm has no `html-minifier@4.0.1`; latest published version is `4.0.0`.

Mitigation until Taro publishes an updated toolchain:

- Do not use `taro init` or remote template download commands in CI or production release machines.
- Build only this checked-in project from trusted source files.
- Keep `pnpm audit --prod` as the release gate for runtime dependency exposure.
- Recheck Taro releases before each production upload and remove residual risk notes once upstream fixes exist.

## Upload Checklist

1. Install dependencies with `pnpm install`.
2. Run `pnpm release:verify`.
3. Configure real AppID and production env vars.
4. Run `pnpm release:preflight`.
5. Run `pnpm release:artifact -- --write`.
6. Run `pnpm release:evidence -- --manual-upload` to refresh local command evidence.
7. Run `pnpm release:next` to print the remaining manual actions.
8. Run `pnpm release:doctor` and resolve every manual item.
9. Open the project in WeChat Developer Tools.
10. Preview on a real device and run `docs/real-device-smoke-test.md`.
11. Complete `docs/release-manual-evidence.md` for real-device evidence and manual upload account/version/root confirmation.
12. Run `pnpm release:ready`; continue only if it prints `Release ready: yes`.
13. Upload `dist/` through WeChat Developer Tools after the ready gate passes.
14. Install `miniprogram-ci` only on an isolated upload machine if the release path later changes to automated `pnpm release:upload`.

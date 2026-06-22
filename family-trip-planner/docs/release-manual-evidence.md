# Release Manual Evidence Record

Use this record for every production upload candidate. It is intentionally a manual checklist because local scripts cannot prove WeChat publisher-account state, CloudBase ownership, or real-device behavior.

Do not paste API keys, private keys, tokens, template secrets, or full credential values into this file.

## Candidate

- Date: 2026-06-22 22:16:52 +08:00
- Tester: release owner
- Git commit: 1be1ae7; working tree has uncommitted changes
- WeChat Developer Tools version: Stable v2.01.2510290 (from running WeChat Developer Tools window)
- WeChat Mini Program AppID: confirmed in console, value not pasted
- CloudBase EnvId: confirmed in console, value not pasted
- Candidate output: `dist/` (56 files, 577099 bytes)
- Release channel: manual WeChat Developer Tools upload

## Local Gates

Record command result and timestamp.

- `pnpm release:verify`: pass at 2026-06-22 22:16:52 +08:00 (exit 0)
- `pnpm release:preflight`: pass at 2026-06-22 22:16:52 +08:00 (exit 0)
- `pnpm release:doctor`: pass at 2026-06-22 22:16:52 +08:00 (exit 0)
- `git diff --check`: pass at 2026-06-22 22:16:52 +08:00 (exit 0)

Additional local fallback verification after release evidence helper changes:

- Direct `tsc --noEmit`: pass at 2026-06-22 22:15:40 +08:00 (exit 0)
- Direct `vitest run`: pass at 2026-06-22 22:15:40 +08:00 (35 files, 204 tests, exit 0)
- Direct `node scripts/cloudfunctions-verify.mjs`: pass at 2026-06-22 22:15:40 +08:00 (exit 0)
- Direct `taro build --type weapp`: pass at 2026-06-22 22:15:40 +08:00 (exit 0)
- Direct `node scripts/release-preflight.mjs --strict-upload`: pass at 2026-06-22 22:15:40 +08:00 (exit 0)
- Direct `node scripts/release-doctor.mjs`: pass for local checks at 2026-06-22 22:15:40 +08:00; manual checks still required.
- `git diff --check`: pass at 2026-06-22 22:15:40 +08:00 (exit 0)
- Note: earlier fallback verification is retained below as supplemental evidence only. The formal pnpm gates above were later refreshed with `pnpm@11.5.3`, including `pnpm peers check` and `pnpm audit --prod`.

Required result:

- `release:verify` passes.
- `release:preflight` passes.
- `release:doctor` has no `FAIL` items.
- Every `MANUAL` item below is completed before upload.

## CloudBase Ownership

Evidence to capture:

- WeChat public platform or Developer Tools screenshot showing this mini program AppID belongs to the current publisher/developer account.
- CloudBase console screenshot showing the selected environment belongs to the same mini program AppID/publisher account.
- WeChat Developer Tools screenshot showing the selected cloud environment.
- If a previous preview showed `Env Not Exists`, screenshot or note confirming the error no longer appears in real-device preview.

Recorded evidence:

- Prior owner-provided CloudBase and WeChat Developer Tools screenshots showed environment `cloud1` selected for the release AppID/EnvId pair. This supports environment selection/ownership evidence only.
- This does not prove real-device CloudBase access is fixed. A fresh phone preview must still confirm that `Env Not Exists` no longer appears.

Checklist:

- [x] WeChat Mini Program AppID is confirmed in the WeChat public platform and matches this release candidate.
- [x] CloudBase environment belongs to the current mini program AppID.
- [x] WeChat Developer Tools selected environment matches the release environment.
- [ ] Real-device preview no longer reports `Env Not Exists`.

## Cloud Function Deployment

Evidence to capture:

- Screenshot of each deployed cloud function and its latest deployment time.
- Screenshot of runtime environment variable names only. Mask values before sharing.
- Prior owner-provided CloudBase function-list screenshots are recorded in `docs/release-readiness-report.md` as evidence that all four cloud functions are deployed. Runtime variable names still require CloudBase configuration screenshots before upload.

Required runtime variable names:

- `secureRepository`: `SECURE_REPOSITORY_KEY`
- `sendSubscribeMessage`: `SUBSCRIBE_WEATHER_TEMPLATE_ID`, `SUBSCRIBE_MESSAGE_FIELD_MAP`, `WECHAT_MINIPROGRAM_STATE`
- `aiProxy`: `AI_PROVIDER_NAME`, `AI_PROVIDER_BASE_URL`, `AI_PROVIDER_API_KEY`, `AI_PROVIDER_ITINERARY_PATH`, `AI_PROVIDER_REROUTE_PATH`, `AI_PROVIDER_PREFERENCES_PATH`, `AI_PROXY_TIMEOUT_MS`
- `weatherProxy`: `WEATHER_PROVIDER_NAME`, `WEATHER_PROVIDER_BASE_URL`, `WEATHER_PROVIDER_API_KEY`, `WEATHER_PROVIDER_FORECAST_PATH`, `WEATHER_PROXY_TIMEOUT_MS`

Checklist:

- [x] `secureRepository` is deployed.
- [x] `sendSubscribeMessage` is deployed.
- [x] `aiProxy` is deployed, or mock/fallback AI behavior is explicitly accepted for this candidate.
- [x] `weatherProxy` is deployed.
- [x] Required runtime variable names are present; values are not pasted into this file.

## Real-device Smoke Test

Run `docs/real-device-smoke-test.md` on a phone through WeChat Developer Tools preview.

Checklist:

- [ ] Home page renders.
- [ ] Login result is visible.
- [ ] Production candidate uses `微信云登录`, not only `本地体验登录`.
- [ ] Family members flow works.
- [ ] Create-trip draft flow works.
- [ ] Itinerary preview opens.
- [ ] Map/navigation entry opens or shows a visible missing-coordinate message.
- [ ] Fatigue reroute asks which member is tired.
- [ ] Restaurant queue replacement fallback is visible when needed.
- [ ] Weather reminder flow and subscribe-message denial fallback work.
- [ ] Privacy/account/feedback pages open.

Failure evidence to capture:

- Phone screenshot.
- Developer Tools console error.
- Current page name.
- Login status.
- Whether CloudBase reports `Env Not Exists`.

## Upload Readiness

Manual upload:

- Recommended upload version: 0.1.0
- Recommended upload description: 0.1.0 release candidate - 微信小程序：家庭旅行弹性规划助手
- [ ] WeChat Developer Tools upload account is the publisher/developer account for the AppID.
- [ ] Upload version and description are recorded.
- [ ] `dist/` is the selected mini program root.

Automated upload:

- [ ] `WECHAT_CI_PRIVATE_KEY_PATH` points to a file outside the project directory.
- [ ] `WECHAT_CI_VERSION` is set.
- [ ] `WECHAT_CI_DESC` is set.
- [ ] `miniprogram-ci` is installed only on the isolated upload machine.
- [ ] `pnpm release:doctor -- --upload` passes.

## Decision

- Upload decision: approved / rejected
- Reason:
- Follow-up issues:

## Manual Evidence Notes

- 2026-06-22 app-id, runtime-vars: Owner-provided WeChat/CloudBase console evidence confirms the release AppID and required cloud-function runtime variable names. Secret values are not recorded.

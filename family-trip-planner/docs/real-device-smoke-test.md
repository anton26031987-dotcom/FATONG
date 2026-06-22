# Real-device Smoke Test

Run this checklist in WeChat Developer Tools preview on a real phone before upload. Local build success is not enough for mini program release.

## Preconditions

1. Run `pnpm release:verify`.
2. Run `pnpm release:preflight`.
3. Run `pnpm release:doctor` and read every `MANUAL` item.
4. In WeChat Developer Tools, click **Compile**, then **Preview**, then scan the QR code with WeChat.

Do not upload to production while CloudBase still reports `Env Not Exists`.

## Pass/Fail Rule

- **Pass for development preview:** every screen below opens, buttons respond, and local experience fallback is clearly labeled if CloudBase is unavailable.
- **Pass for production upload:** all development-preview checks pass, and login/data persistence use **WeChat cloud login**, not local experience mode.
- **Fail:** white screen, unresponsive primary button, hidden error, missing navigation, CloudBase `Env Not Exists`, or any screen that cannot be recovered without closing the mini program.

## 1. Home And Login

Expected:

- Home page title and intro render.
- Login status initially shows `未登录`.
- The primary login control says `微信一键登录`.
- Tapping login shows a loading state.
- No extra WeChat profile authorization page is required for this release. The login pass/fail signal is the visible result dialog and final login status, not whether a profile authorization sheet appears.

Acceptable results:

- If CloudBase is fixed: dialog says login succeeded, status becomes `微信云登录`.
- If CloudBase is still not fixed: dialog says `已进入本地体验模式`, status becomes `本地体验登录`.

Production blocker:

- `本地体验登录` is not production cloud-sync proof. Fix CloudBase before upload.
- A missing profile authorization sheet is not a blocker by itself. `Env Not Exists`, no result dialog, or final status staying in local experience mode is the blocker.

## 2. Family Members

Steps:

1. Tap `家庭成员`.
2. If prompted, tap `微信一键登录`.
3. Tap `新增成员`.
4. Create at least one adult member.
5. If testing child constraints, create one child member with guardian relation.
6. Return to the members list.

Expected:

- New member appears in the list.
- Edit opens the existing member.
- Delete asks for confirmation.
- No member name, age, or food preference appears in console logs.

## 3. Create Trip Draft

Steps:

1. Return to home.
2. Tap `新建旅行`.
3. Fill a future date range.
4. Select at least one member.
5. Fill transport type and arrival/departure times.
6. Fill at least one city.
7. Add candidate places and restaurant preferences.

Expected:

- Validation text updates as fields are filled.
- Save stays disabled while required fields are missing.
- A valid draft can be saved.
- After saving, the home page shows the draft or the next preview entry point.

## 4. Itinerary Preview

Steps:

1. Open the saved trip preview.
2. Review generated or deterministic itinerary items.
3. Confirm or return to edit if validation blocks generation.

Expected:

- Missing location/open-time data is shown as a blocking issue, not silently guessed.
- Return-trip buffer warnings prevent unsafe schedules.
- AI preference summary is visible before confirmation when generation is used.

## 5. Detail Map And Navigation Entry

Steps:

1. Open a confirmed or planned trip detail page.
2. Check the daily itinerary and map area.
3. Tap the navigation entry for the current item.

Expected:

- The page shows itinerary items and map-related controls.
- Missing coordinates produce a visible message instead of a silent no-op.
- Navigation uses WeChat/Tencent map handoff, not in-app turn-by-turn navigation.

## 6. Reroute Triggers

Steps:

1. From a trip detail page, enter reroute.
2. Trigger `太累了`.
3. Select the tired member.
4. If available, test restaurant queue replacement.

Expected:

- Fatigue reroute asks who is tired.
- Reroute result shows old/new differences before applying.
- Group plan requires responsible-person confirmation before it changes the formal itinerary.
- If AI or location is unavailable, the screen gives a clear fallback reason.

## 7. Weather And Notifications

Steps:

1. Confirm weather-related reminders are visible in the relevant trip flow.
2. Trigger subscribe-message authorization when prompted.
3. Deny authorization once, then verify in-app fallback reminder.

Expected:

- Subscribe-message denial does not break the flow.
- Weather/high-temperature alerts can fall back to in-app reminders.
- Cloud function send errors are visible or gracefully downgraded.

## 8. Privacy, Account, And Feedback

Steps:

1. Open account settings.
2. Open privacy settings.
3. Toggle personalization history if available.
4. Open feedback/review page for a completed or archived trip.

Expected:

- Account deletion requires confirmation.
- Privacy history defaults to off.
- Clearing preference history is possible.
- Feedback page opens and can save or clearly explain missing prerequisites.

## Evidence To Capture

For every failure, capture:

- Phone screenshot.
- WeChat Developer Tools console error.
- Current page name.
- Whether login status is `微信云登录` or `本地体验登录`.
- Whether CloudBase reports `Env Not Exists`.

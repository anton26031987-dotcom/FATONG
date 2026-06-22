export default defineAppConfig({
  pages: [
    "pages/home/index",
    "pages/members/index",
    "pages/members/edit",
    "pages/trips/create/index",
    "pages/trips/preview/index",
    "pages/trips/detail/index",
    "pages/reroute/index",
    "pages/feedback/index",
    "pages/settings/account",
    "pages/settings/privacy"
  ],
  window: {
    backgroundTextStyle: "light",
    navigationBarBackgroundColor: "#0f172a",
    navigationBarTitleText: "家庭旅行弹性规划助手",
    navigationBarTextStyle: "white"
  }
});

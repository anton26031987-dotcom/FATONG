import Taro from "@tarojs/taro";
import { useSessionStore } from "@/store/sessionStore";
import type { SignInResult } from "@/store/sessionStore";

export function useWechatSignIn(): { isSigningIn: boolean; handleSignIn: () => Promise<void> } {
  const status = useSessionStore((state) => state.status);
  const signInWithWechat = useSessionStore((state) => state.signInWithWechat);
  const isSigningIn = status === "signingIn";

  const handleSignIn = async () => {
    if (isSigningIn) return;
    let result: SignInResult = "error";
    await Taro.showLoading({ title: "登录中", mask: true });
    try {
      result = await signInWithWechat();
    } finally {
      await Taro.hideLoading();
    }
    if (result === "cloud") {
      await Taro.showModal({
        title: "登录成功",
        content: "已使用当前微信身份进入负责人账号。微信云登录不会弹出额外授权资料页。",
        showCancel: false,
        confirmText: "知道了"
      });
      return;
    }
    if (result === "mock") {
      await Taro.showModal({
        title: "已进入本地体验模式",
        content: "当前 CloudBase 云环境不可用，先用本地数据继续体验。正式云登录修好后会自动使用云端负责人账号。",
        showCancel: false,
        confirmText: "知道了"
      });
      return;
    }
    await Taro.showModal({
      title: "登录失败",
      content: "微信登录和本地体验都没有成功，请重新点击登录；如果仍失败，把控制台红色报错截图发我。",
      showCancel: false,
      confirmText: "知道了"
    });
  };

  return { isSigningIn, handleSignIn };
}

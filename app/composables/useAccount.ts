import {
  accountError,
  type AccountUser,
  type LoginInput,
  type RegisterInput,
} from "~/services/account";

export function useAccount() {
  const { $account, $refreshRequests } = useNuxtApp();
  const user = useState<AccountUser | null>("account-user", () => null);
  const ready = useState("account-ready", () => false);
  const busy = useState("account-busy", () => false);
  const error = useState("account-error", () => "");
  const notice = useState("account-notice", () => "");
  const revision = useState("account-revision", () => 0);

  function broadcast() {
    if (import.meta.client && "BroadcastChannel" in window) {
      const channel = new BroadcastChannel("teyvat-account");
      channel.postMessage("changed");
      channel.close();
    }
  }
  async function refresh(options: { force?: boolean } = {}) {
    if (busy.value) return;
    if (options.force) {
      revision.value++;
      $refreshRequests.invalidate("account");
    }
    const version = revision.value;
    await $refreshRequests.run("account", 60_000, async () => {
      try {
        const current = await $account.getCurrentUser();
        if (version === revision.value) user.value = current;
      } finally {
        ready.value = true;
      }
    }).catch(() => {
      // Keep the current session on a transient failure; allow the next retry.
    });
  }
  async function authenticate(input: LoginInput | RegisterInput) {
    if (busy.value) return false;
    $refreshRequests.invalidate("account");
    revision.value++;
    busy.value = true;
    error.value = "";
    notice.value = "";
    try {
      const result =
        "displayName" in input
          ? await $account.register(input)
          : await $account.login(input);
      if (result.status === "error") {
        error.value = result.message;
        return false;
      }
      user.value = result.user;
      ready.value = true;
      notice.value =
        "displayName" in input
          ? "注册成功，欢迎来到提瓦特图鉴。"
          : "登录成功，欢迎回来。";
      $refreshRequests.markFresh("account");
      broadcast();
      return true;
    } finally {
      busy.value = false;
    }
  }
  async function logout() {
    if (busy.value) return false;
    $refreshRequests.invalidate("account");
    revision.value++;
    busy.value = true;
    error.value = "";
    notice.value = "";
    try {
      await $account.logout();
      user.value = null;
      notice.value = "已退出登录。";
      $refreshRequests.markFresh("account");
      broadcast();
      return true;
    } catch (cause) {
      error.value = accountError(cause);
      return false;
    } finally {
      busy.value = false;
    }
  }
  return {
    user: readonly(user),
    ready: readonly(ready),
    busy: readonly(busy),
    error,
    notice,
    refresh,
    authenticate,
    logout,
  };
}

export type AccountMode = "login" | "register" | "profile";
export interface AccountUser {
  id: string;
  displayName: string;
  email: string;
}
export interface LoginInput {
  identifier: string;
  password: string;
}
export interface RegisterInput {
  email: string;
  password: string;
  displayName: string;
}
export type AccountResult =
  | { status: "success"; user: AccountUser }
  | { status: "error"; message: string };
export interface AccountService {
  login(input: LoginInput): Promise<AccountResult>;
  register(input: RegisterInput): Promise<AccountResult>;
  getCurrentUser(): Promise<AccountUser | null>;
  logout(): Promise<void>;
}
interface ServerUser {
  id: string;
  name: string;
  email: string;
}
const toUser = (user: ServerUser): AccountUser => ({
  id: user.id,
  displayName: user.name,
  email: user.email,
});

export function accountError(error: unknown): string {
  const value = error as {
    statusCode?: number;
    status?: number;
    data?: { code?: string; message?: string };
  };
  const status = value?.statusCode || value?.status;
  if (status === 429) return "操作太频繁，请稍后再试。";
  if (status === 503 || status === 404)
    return "账号服务暂时不可用，请稍后重试。";
  if (value?.data?.code === "VALIDATION_ERROR") {
    if (value.data.message?.includes("[body.email]"))
      return "请输入有效的邮箱地址，例如 name@example.com。";
    return "填写的信息格式不正确，请检查后重试。";
  }
  const messages: Record<string, string> = {
    INVALID_EMAIL_OR_PASSWORD: "邮箱或密码不正确，请重新输入。",
    INVALID_EMAIL: "请输入有效的邮箱地址。",
    USER_ALREADY_EXISTS: "该邮箱已注册，请直接登录。",
    USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: "该邮箱已注册，请直接登录。",
    PASSWORD_TOO_SHORT: "密码至少需要 8 个字符。",
    PASSWORD_TOO_LONG: "密码不能超过 128 个字符。",
    INVALID_DISPLAY_NAME: "昵称需为 2–24 个字符。",
    INVALID_ORIGIN: "访问地址与账号服务不一致，请从站点正式地址重试。",
  };
  const message = messages[value?.data?.code || ""];
  if (message) return message;
  if (status === 400 || status === 422)
    return "填写的信息格式不正确，请检查后重试。";
  if (status && status >= 500)
    return "账号服务暂时不可用，请稍后重试。";
  if (status) return "操作未成功，请稍后重试。";
  return "无法连接账号服务，请检查网络后重试。";
}

export function createAccountService(): AccountService {
  async function submit(path: string, body: object): Promise<AccountResult> {
    try {
      const result = await $fetch<{ user: ServerUser }>(`/api/auth/${path}`, {
        method: "POST",
        body,
        credentials: "same-origin",
        retry: 0,
        timeout: 10000,
      });
      if (!result?.user?.id) throw new Error("Invalid account response");
      return { status: "success", user: toUser(result.user) };
    } catch (error) {
      return { status: "error", message: accountError(error) };
    }
  }
  return {
    login: ({ identifier, password }) =>
      submit("sign-in/email", {
        email: identifier.trim().toLowerCase(),
        password,
      }),
    register: ({ email, password, displayName }) =>
      submit("sign-up/email", {
        email: email.trim().toLowerCase(),
        password,
        name: displayName.trim(),
      }),
    async getCurrentUser() {
      const data = await $fetch<{ user: ServerUser } | null>(
        "/api/auth/get-session",
        {
          credentials: "same-origin",
          cache: "no-store",
          retry: 0,
          timeout: 10000,
        },
      );
      // A static preview can return HTML for unknown routes; never treat it as a session.
      if (data !== null && !data?.user?.id)
        throw new Error("Account service unavailable");
      return data ? toUser(data.user) : null;
    },
    async logout() {
      await $fetch("/api/auth/sign-out", {
        method: "POST",
        body: {},
        credentials: "same-origin",
        retry: 0,
        timeout: 10000,
      });
    },
  };
}

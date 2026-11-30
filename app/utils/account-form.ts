import type { LoginInput, RegisterInput } from "../services/account";

export type AccountSubmission =
  | { input: LoginInput | RegisterInput; error?: never }
  | { error: string; input?: never };

// Read the native form at submit time: autofill and in-progress input methods
// can update the visible fields before Vue receives an input/change event.
export function readAccountSubmission(
  data: FormData,
  registration: boolean,
): AccountSubmission {
  const text = (name: string) => {
    const value = data.get(name);
    return typeof value === "string" ? value : "";
  };
  const email = text("email").trim().toLowerCase();
  const password = text("password");
  if (!email || !password) return { error: "请填写邮箱和密码。" };
  // Match the email schema used by Better Auth, rather than HTML's looser check.
  const validEmail = /^(?:[A-Za-z0-9_'+\-]+\.)*[A-Za-z0-9_'+\-]*[A-Za-z0-9_+-]@(?:[A-Za-z0-9][A-Za-z0-9\-]*\.)+[A-Za-z]{2,}$/;
  if (email.length > 254 || !validEmail.test(email))
    return { error: "请输入有效的邮箱地址，例如 name@example.com。" };
  if (!registration) return { input: { identifier: email, password } };
  const displayName = text("name").trim();
  if (displayName.length < 2 || displayName.length > 24)
    return { error: "昵称需为 2–24 个字符。" };
  if (password.length < 8 || password.length > 128)
    return { error: "密码需为 8–128 个字符。" };
  if (password !== text("confirm-password"))
    return { error: "两次输入的密码不一致，请检查。" };
  return { input: { email, password, displayName } };
}

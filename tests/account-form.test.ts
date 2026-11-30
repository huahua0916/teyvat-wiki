import { accountError } from "../app/services/account.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { Window } from "happy-dom";
import { readAccountSubmission } from "../app/utils/account-form.ts";
import { createAccountAuth } from "../server/lib/auth.ts";
import { handleAccountRequest } from "../server/lib/auth-request.ts";
import { getMigrations } from "better-auth/db/migration";
import { randomBytes } from "node:crypto";

function form() {
  const window = new Window();
  window.document.body.innerHTML =
    '<form><input name="name"><input name="email" type="email"><input name="password" type="password"><input name="confirm-password" type="password"></form>';
  const element = window.document.querySelector("form")!;
  return {
    fill(name: string, value: string) {
      window.document.querySelector<HTMLInputElement>(
        `input[name="${name}"]`,
      )!.value = value;
    },
    read(registration: boolean) {
      return readAccountSubmission(
        new window.FormData(element) as unknown as FormData,
        registration,
      );
    },
    async close() {
      await window.happyDOM.close();
    },
  };
}

test("register → logout → manually refill login uses the visible fields without input events", async (t) => {
  const origin = "http://127.0.0.1:3100";
  const instance = await createAccountAuth({
    baseURL: origin,
    secret: randomBytes(48).toString("base64url"),
    sqlitePath: ":memory:",
  });
  const migration = await getMigrations(instance.auth.options);
  await migration.runMigrations();
  t.after(instance.close);
  const native = form();
  t.after(native.close);
  // No input/change events: this also covers IME/autofill arriving before model sync.
  native.fill("name", "表单回归");
  native.fill("email", "form@example.test");
  native.fill("password", "0-test-中文-42 ");
  native.fill("confirm-password", "0-test-中文-42 ");
  const signup = native.read(true);
  assert.ok(signup.input && "email" in signup.input);
  const call = (path: string, body: object, cookie = "") =>
    handleAccountRequest(
      instance.auth,
      new Request(`${origin}/api/auth/${path}`, {
        method: "POST",
        headers: { origin, "content-type": "application/json", cookie },
        body: JSON.stringify(body),
      }),
      "192.0.2.31",
    );
  const created = await call("sign-up/email", {
    name: signup.input.displayName,
    email: signup.input.email,
    password: signup.input.password,
  });
  assert.equal(created.status, 200);
  const cookies = created.headers
    .getSetCookie()
    .map((value) => value.split(";")[0])
    .join("; ");
  assert.equal((await call("sign-out", {}, cookies)).status, 200);
  native.fill("password", "");
  native.fill("password", "0-test-中文-42 ");
  const login = native.read(false);
  assert.ok(login.input && "identifier" in login.input);
  const result = await call("sign-in/email", {
    email: login.input.identifier,
    password: login.input.password,
  });
  assert.equal(result.status, 200);
  assert.equal((await result.json()).user.email, "form@example.test");
});

test("confirmation checks actual field values and preserves meaningful password whitespace", async (t) => {
  const native = form();
  t.after(native.close);
  native.fill("name", "测试旅行者");
  native.fill("email", "UPPER@example.test");
  native.fill("password", " Example-pass-42 ");
  native.fill("confirm-password", "Example-pass-42");
  assert.equal(native.read(true).error, "两次输入的密码不一致，请检查。");
  native.fill("confirm-password", " Example-pass-42 ");
  const value = native.read(true);
  assert.equal(value.input?.password, " Example-pass-42 ");
  assert.ok(value.input && "email" in value.input);
  assert.equal(value.input.email, "upper@example.test");
});


test("rejects incomplete email domains before login or registration", async (t) => {
  const native = form();
  t.after(native.close);
  native.fill("name", "测试旅行者");
  native.fill("password", "Example-pass-42");
  native.fill("confirm-password", "Example-pass-42");
  for (const email of ["11@11", "a@example", "a..b@example.com", "a@b.c"]) {
    native.fill("email", email);
    for (const registration of [false, true])
      assert.equal(native.read(registration).error, "请输入有效的邮箱地址，例如 name@example.com。");
  }
  native.fill("email", "USER+test@example.com");
  assert.ok(native.read(true).input);
});

test("backend validation errors are not reported as network failures", () => {
  assert.equal(accountError({statusCode:400,data:{code:"VALIDATION_ERROR",message:"[body.email] Invalid email address"}}), "请输入有效的邮箱地址，例如 name@example.com。");
  assert.equal(accountError({statusCode:400,data:{code:"VALIDATION_ERROR",message:"[body.name] Invalid input"}}), "填写的信息格式不正确，请检查后重试。");
  assert.equal(accountError({statusCode:400}), "填写的信息格式不正确，请检查后重试。");
  assert.equal(accountError({statusCode:500}), "账号服务暂时不可用，请稍后重试。");
  assert.equal(accountError(new TypeError("Failed to fetch")), "无法连接账号服务，请检查网络后重试。");
  assert.equal(accountError({statusCode:401,data:{code:"INVALID_EMAIL_OR_PASSWORD"}}), "邮箱或密码不正确，请重新输入。");
});

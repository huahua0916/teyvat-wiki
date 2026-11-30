import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { getMigrations } from "better-auth/db/migration";
import { createAccountAuth, readAuthConfig } from "../server/lib/auth.ts";
import { handleAccountRequest } from "../server/lib/auth-request.ts";

const baseURL = "http://127.0.0.1:3100";
const secret = randomBytes(48).toString("base64url");
const password = "Example-password-42";

test("configuration rejects missing secrets and insecure public origins", () => {
  assert.throws(() => readAuthConfig({}), /BETTER_AUTH_SECRET/);
  assert.throws(
    () =>
      readAuthConfig({
        BETTER_AUTH_SECRET: secret,
        BETTER_AUTH_URL: "http://example.com",
      }),
    /HTTPS/,
  );
  assert.throws(
    () =>
      readAuthConfig({
        BETTER_AUTH_SECRET: secret,
        BETTER_AUTH_URL: "https://example.com/path",
      }),
    /origin/,
  );
  assert.throws(
    () =>
      readAuthConfig({
        NODE_ENV: "production",
        BETTER_AUTH_SECRET: secret,
        BETTER_AUTH_URL: "https://example.com",
      }),
    /persistent/,
  );
});

test("real account lifecycle, persistence, validation and request protections", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "teyvat-auth-test-"));
  const sqlitePath = join(directory, "accounts.sqlite");
  const config = { secret, baseURL, sqlitePath };
  let instance = await createAccountAuth(config);
  const migration = await getMigrations(instance.auth.options);
  await migration.runMigrations();
  const db = new DatabaseSync(sqlitePath);
  t.after(async () => {
    db.close();
    await instance.close();
    await rm(directory, { recursive: true, force: true });
  });
  function request(
    path: string,
    data?: unknown,
    options: {
      cookie?: string;
      origin?: string;
      ip?: string;
      headers?: Record<string, string>;
      method?: string;
    } = {},
  ) {
    const headers = new Headers({ origin: baseURL, ...options.headers });
    if (options.origin !== undefined)
      options.origin
        ? headers.set("origin", options.origin)
        : headers.delete("origin");
    if (options.cookie) headers.set("cookie", options.cookie);
    if (data !== undefined) headers.set("content-type", "application/json");
    return handleAccountRequest(
      instance.auth,
      new Request(`${baseURL}/api/auth/${path}`, {
        method: options.method || (data === undefined ? "GET" : "POST"),
        headers,
        body: data === undefined ? undefined : JSON.stringify(data),
      }),
      options.ip || "192.0.2.1",
    );
  }
  function cookie(response: Response) {
    return response.headers
      .getSetCookie()
      .map((value) => value.split(";")[0])
      .join("; ");
  }

  let sessionCookie = "";
  let firstUserId = "";
  await t.test(
    "registration persists a hash, establishes a private cookie and omits credentials in JSON",
    async () => {
      const result = await request("sign-up/email", {
        email: "alice@example.com",
        password,
        name: "  旅行者甲  ",
      });
      assert.equal(result.status, 200);
      assert.equal(result.headers.get("cache-control"), "private, no-store");
      const setCookie = result.headers.get("set-cookie")!;
      assert.match(setCookie, /HttpOnly/i);
      assert.match(setCookie, /SameSite=Lax/i);
      sessionCookie = cookie(result);
      const data = await result.json();
      firstUserId = data.user.id;
      assert.equal(data.user.name, "旅行者甲");
      assert.equal(data.token, undefined);
      assert.equal(data.user.password, undefined);
      const row = db
        .prepare('SELECT password FROM account WHERE "userId" = ?')
        .get(firstUserId)!;
      assert.notEqual(row.password, password);
      assert.equal(typeof row.password, "string");
      assert.ok(String(row.password).length > 64);
    },
  );
  await t.test(
    "anonymous, forged and expired sessions do not authenticate",
    async () => {
      assert.equal(await (await request("get-session")).json(), null);
      assert.equal(
        await (
          await request("get-session", undefined, {
            cookie: "teyvat.session_token=forged",
          })
        ).json(),
        null,
      );
      const response = await request(
        "sign-up/email",
        { email: "expired@example.com", password, name: "过期账号" },
        { ip: "192.0.2.2" },
      );
      const data = await response.json();
      db.prepare('UPDATE session SET "expiresAt" = ? WHERE "userId" = ?').run(
        Date.now() - 100000,
        data.user.id,
      );
      assert.equal(
        await (
          await request("get-session", undefined, { cookie: cookie(response) })
        ).json(),
        null,
      );
    },
  );
  await t.test(
    "session survives service recreation; separate users stay isolated",
    async () => {
      await instance.close();
      instance = await createAccountAuth(config);
      const current = await (
        await request("get-session", undefined, { cookie: sessionCookie })
      ).json();
      assert.equal(current.user.id, firstUserId);
      assert.equal(current.session, undefined);
      const second = await request(
        "sign-up/email",
        { email: "bob@example.com", password, name: "旅行者乙" },
        { ip: "192.0.2.3" },
      );
      const secondUser = await second.json();
      assert.notEqual(secondUser.user.id, firstUserId);
      assert.equal(
        (
          await (
            await request("get-session", undefined, { cookie: cookie(second) })
          ).json()
        ).user.id,
        secondUser.user.id,
      );
      assert.equal(
        (
          await (
            await request("get-session", undefined, { cookie: sessionCookie })
          ).json()
        ).user.id,
        firstUserId,
      );
    },
  );
  await t.test(
    "duplicate email, invalid names and weak passwords are rejected by server",
    async () => {
      const duplicate = await request(
        "sign-up/email",
        { email: "ALICE@EXAMPLE.COM", password, name: "另一个名字" },
        { ip: "192.0.2.4" },
      );
      assert.ok(duplicate.status >= 400);
      const short = await request(
        "sign-up/email",
        { email: "short@example.com", password: "123", name: "旅行者" },
        { ip: "192.0.2.5" },
      );
      assert.equal(short.status, 400);
      const name = await request(
        "sign-up/email",
        { email: "name@example.com", password, name: " " },
        { ip: "192.0.2.6" },
      );
      assert.equal(name.status, 400);
      const invalid = await request(
        "sign-up/email",
        { email: "not-an-email", password, name: "旅行者" },
        { ip: "192.0.2.7" },
      );
      assert.equal(invalid.status, 400);
    },
  );
  await t.test(
    "incorrect and unknown credentials get the same response; login creates a fresh session",
    async () => {
      const wrong = await request("sign-in/email", {
        email: "alice@example.com",
        password: "Wrong-password",
      });
      const missing = await request("sign-in/email", {
        email: "missing@example.com",
        password: "Wrong-password",
      });
      assert.equal(wrong.status, 401);
      assert.deepEqual(await wrong.json(), await missing.json());
      const login = await request("sign-in/email", {
        email: "ALICE@EXAMPLE.COM",
        password,
      });
      assert.equal(login.status, 200);
      assert.notEqual(cookie(login), sessionCookie);
      assert.equal((await login.json()).user.id, firstUserId);
    },
  );
  await t.test(
    "cross-origin, missing-origin, large bodies and unused endpoints are blocked",
    async () => {
      assert.equal(
        (
          await request(
            "sign-out",
            {},
            { cookie: sessionCookie, origin: "https://evil.example" },
          )
        ).status,
        403,
      );
      assert.equal(
        (await request("sign-out", {}, { cookie: sessionCookie, origin: "" }))
          .status,
        403,
      );
      assert.equal(
        (await request("sign-up/email", { padding: "x".repeat(9000) })).status,
        413,
      );
      assert.equal(
        (await request("update-user", { name: "changed" })).status,
        404,
      );
      assert.equal((await request("sign-out")).status, 405);
      const crossRedirect = await request(
        "sign-in/email",
        {
          email: "alice@example.com",
          password,
          callbackURL: "https://evil.example",
        },
        { ip: "192.0.2.8" },
      );
      assert.equal(crossRedirect.status, 403);
    },
  );
  await t.test(
    "rate limits persist and forged forwarded headers cannot bypass them",
    async () => {
      for (let i = 0; i < 5; i++) {
        const response = await request(
          "sign-in/email",
          { email: "alice@example.com", password: "Wrong-password" },
          { ip: "192.0.2.99" },
        );
        assert.equal(response.status, 401);
      }
      await instance.close();
      instance = await createAccountAuth(config);
      const blocked = await request(
        "sign-in/email",
        { email: "alice@example.com", password },
        {
          ip: "192.0.2.99",
          headers: {
            "x-forwarded-for": "192.0.2.100",
            "x-teyvat-client-ip": "192.0.2.100",
          },
        },
      );
      assert.equal(blocked.status, 429);
    },
  );
  await t.test(
    "logout invalidates the server session, including replay of its old cookie",
    async () => {
      assert.equal(
        (await request("sign-out", {}, { cookie: sessionCookie })).status,
        200,
      );
      assert.equal(
        await (
          await request("get-session", undefined, { cookie: sessionCookie })
        ).json(),
        null,
      );
    },
  );
});

test("HTTPS deployments set Secure session cookies", async (t) => {
  const instance = await createAccountAuth({
    baseURL: "https://wiki.example.com",
    secret,
    sqlitePath: ":memory:",
  });
  const { runMigrations } = await getMigrations(instance.auth.options);
  await runMigrations();
  t.after(instance.close);
  const response = await handleAccountRequest(
    instance.auth,
    new Request("https://wiki.example.com/api/auth/sign-up/email", {
      method: "POST",
      headers: {
        origin: "https://wiki.example.com",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        name: "旅行者",
        email: "secure@example.com",
        password,
      }),
    }),
    "192.0.2.1",
  );
  assert.equal(response.status, 200);
  assert.match(response.headers.get("set-cookie")!, /; Secure/i);
  assert.match(response.headers.get("set-cookie")!, /HttpOnly/i);
});

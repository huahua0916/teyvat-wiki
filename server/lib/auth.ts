import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";

export interface AuthConfig {
  secret: string;
  baseURL: string;
  databaseURL?: string;
  sqlitePath?: string;
}

export function readAuthConfig(
  env: NodeJS.ProcessEnv = process.env,
): AuthConfig {
  const secret = env.BETTER_AUTH_SECRET;
  if (!secret || secret.length < 32)
    throw new Error(
      "Set BETTER_AUTH_SECRET (at least 32 random characters). Run npm run auth:setup for local development.",
    );
  const url = new URL(env.BETTER_AUTH_URL || "http://127.0.0.1:3100");
  if (
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash
  )
    throw new Error("BETTER_AUTH_URL must be a site origin.");
  const local = ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname);
  if (url.protocol !== "https:" && !(local && url.protocol === "http:"))
    throw new Error("Public account services require an HTTPS origin.");
  if (
    env.NODE_ENV === "production" &&
    !local &&
    !env.DATABASE_URL &&
    !env.AUTH_SQLITE_PATH
  )
    throw new Error(
      "Set DATABASE_URL or an explicit persistent AUTH_SQLITE_PATH before deployment.",
    );
  return {
    secret,
    baseURL: url.origin,
    databaseURL: env.DATABASE_URL || undefined,
    sqlitePath: env.AUTH_SQLITE_PATH || ".data/accounts.sqlite",
  };
}

// Imported only by server code. Public catalog pages can still be prerendered.
export async function createAccountAuth(config: AuthConfig) {
  let database;
  let close: () => Promise<void>;
  if (config.databaseURL) {
    const { Pool } = await import("pg");
    const pool = new Pool({
      connectionString: config.databaseURL,
      max: 5,
      connectionTimeoutMillis: 5000,
      query_timeout: 10000,
    });
    database = pool;
    close = () => pool.end();
  } else {
    const { DatabaseSync } = await import("node:sqlite");
    const file =
      config.sqlitePath === ":memory:"
        ? ":memory:"
        : resolve(config.sqlitePath || ".data/accounts.sqlite");
    if (file !== ":memory:")
      mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
    const sqlite = new DatabaseSync(file);
    sqlite.exec(
      "PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;",
    );
    database = sqlite;
    close = async () => sqlite.close();
  }
  const auth = betterAuth({
    appName: "提瓦特图鉴",
    database,
    secret: config.secret,
    baseURL: config.baseURL,
    basePath: "/api/auth",
    trustedOrigins: [config.baseURL],
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      maxPasswordLength: 128,
      autoSignIn: true,
    },
    session: {
      expiresIn: 60 * 60 * 24 * 7,
      updateAge: 60 * 60 * 24,
      cookieCache: { enabled: false },
    },
    account: { accountLinking: { enabled: false } },
    advanced: {
      cookiePrefix: "teyvat",
      useSecureCookies: config.baseURL.startsWith("https:"),
      defaultCookieAttributes: { httpOnly: true, sameSite: "lax", path: "/" },
      ipAddress: { ipAddressHeaders: ["x-teyvat-client-ip"] },
    },
    rateLimit: {
      enabled: true,
      storage: "database",
      window: 60,
      max: 100,
      customRules: {
        "/sign-in/email": { window: 60, max: 5 },
        "/sign-up/email": { window: 300, max: 5 },
      },
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path === "/sign-up/email") {
          const name =
            typeof ctx.body?.name === "string" ? ctx.body.name.trim() : "";
          if (
            name.length < 2 ||
            name.length > 24 ||
            /[\p{Cc}\p{Cf}]/u.test(name)
          ) {
            throw new APIError("BAD_REQUEST", {
              code: "INVALID_DISPLAY_NAME",
              message: "昵称需为 2–24 个字符。",
            });
          }
          ctx.body.name = name;
        }
        if (
          ["/sign-up/email", "/sign-in/email"].includes(ctx.path) &&
          typeof ctx.body?.email === "string"
        ) {
          ctx.body.email = ctx.body.email.trim().toLowerCase();
        }
      }),
    },
  });
  return { auth, close };
}

export type AccountAuth = Awaited<ReturnType<typeof createAccountAuth>>["auth"];

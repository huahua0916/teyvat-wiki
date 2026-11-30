import { randomBytes } from "node:crypto";
import { existsSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
if (!existsSync(".env")) {
  writeFileSync(
    ".env",
    `BETTER_AUTH_SECRET=${randomBytes(48).toString("base64url")}\nBETTER_AUTH_URL=http://127.0.0.1:3100\nAUTH_SQLITE_PATH=.data/accounts.sqlite\n`,
    { mode: 0o600, flag: "wx" },
  );
  console.log("Created .env with a random local secret (not printed).");
} else {
  console.log("Keeping the existing .env configuration.");
}
const result = spawnSync(
  process.execPath,
  ["--env-file=.env", "scripts/migrate-auth.ts"],
  { stdio: "inherit" },
);
process.exitCode = result.status ?? 1;

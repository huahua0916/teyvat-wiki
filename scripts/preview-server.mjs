import { existsSync } from "node:fs";
import { spawn } from "node:child_process";
const index = process.argv.indexOf("--port");
const port = index < 0 ? 3100 : Number(process.argv[index + 1]);
if (!Number.isInteger(port) || port < 1 || port > 65535)
  throw new Error("Invalid --port");
if (!existsSync(".output/server/index.mjs"))
  throw new Error(
    "Run npm run build first. For a generated static site use npm run preview:static.",
  );
const child = spawn(process.execPath, [".output/server/index.mjs"], {
  stdio: "inherit",
  env: {
    ...process.env,
    NODE_ENV: "production",
    HOST: "127.0.0.1",
    PORT: String(port),
  },
});
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => child.kill(signal));
child.on("exit", (code) => {
  process.exitCode = code ?? 0;
});

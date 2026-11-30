import { getMigrations } from "better-auth/db/migration";
import { createAccountAuth, readAuthConfig } from "../server/lib/auth.ts";
const { auth, close } = await createAccountAuth(readAuthConfig());
try {
  const { runMigrations } = await getMigrations(auth.options);
  await runMigrations();
  console.log("Account database schema is ready.");
} finally {
  await close();
}

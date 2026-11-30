import { createAccountAuth, readAuthConfig } from "../lib/auth";

let instance: ReturnType<typeof createAccountAuth> | undefined;
export function getAccountAuth() {
  if (!instance) {
    instance = createAccountAuth(readAuthConfig()).catch((error) => {
      instance = undefined;
      throw error;
    });
  }
  return instance;
}

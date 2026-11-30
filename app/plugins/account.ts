import { createAccountService } from "~/services/account";

export default defineNuxtPlugin(() => ({
  provide: { account: createAccountService() },
}));

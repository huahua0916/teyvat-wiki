import { createRefreshRequests } from "~/utils/refresh-requests";

export default defineNuxtPlugin(() => ({
  provide: { refreshRequests: createRefreshRequests() },
}));

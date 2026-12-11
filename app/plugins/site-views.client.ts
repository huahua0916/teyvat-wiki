export default defineNuxtPlugin((app) => {
  const views = useSiteViews();
  const router = useRouter();
  const config = useRuntimeConfig();
  // Use one page_pv key for the whole Wiki, scoped to its public project path.
  const siteUrl = new URL(config.public.siteUrl).href.replace(/\/?$/, "/");

  async function updateViews() {
    try {
      const result = await $fetch<{ status: string; data?: { page_pv?: number } }>(
        "https://events.vercount.one/api/v2/log",
        {
          method: "POST",
          body: { url: siteUrl, isNewUv: false },
          credentials: "omit",
          referrerPolicy: "no-referrer",
          keepalive: true,
          retry: 0,
          timeout: 6000,
        },
      );
      const total = result.data?.page_pv;
      if (result.status !== "success" || typeof total !== "number" || !Number.isSafeInteger(total) || total < 0) {
        throw new Error("Invalid page view count");
      }
      // Fast navigations can receive their responses out of order.
      views.value = typeof views.value === "number" ? Math.max(views.value, total) : total;
    } catch {
      if (typeof views.value !== "number") views.value = "unavailable";
    }
  }

  app.hook("app:mounted", () => {
    void updateViews();
    router.afterEach((to, from, failure) => {
      if (!failure && to.path.replace(/\/$/, "") !== from.path.replace(/\/$/, "")) void updateViews();
    });
  });
});

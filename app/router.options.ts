import type { RouterConfig } from "@nuxt/schema";
import { START_LOCATION } from "vue-router";
import { pageScrollTarget, type ArchiveBrowseState } from "~/utils/page-scroll";
export default <RouterConfig>{
  async scrollBehavior(to, from, savedPosition) {
    const app = useNuxtApp();
    const router = useRouter();
    const visits = useState<Record<string, ArchiveBrowseState>>("archive-browse", () => ({})).value;
    const kind = to.path.slice(1);
    const visit = visits[kind];
    // Subscribe synchronously: a cached page can finish in the next microtask.
    if (to.path !== from.path && from !== START_LOCATION) {
      await new Promise<void>((resolve) => {
        app.hooks.hookOnce("page:loading:end", () => {
          requestAnimationFrame(() => resolve());
        });
      });
    }
    if (from === START_LOCATION && app.isHydrating) {
      await new Promise<void>((resolve) => {
        app.hooks.hookOnce("app:suspense:resolve", () => {
          requestAnimationFrame(() => resolve());
        });
      });
    }
    // A newer navigation may have completed while this page was loading.
    if (router.currentRoute.value.fullPath !== to.fullPath) return false;
    const target = pageScrollTarget(to, from, savedPosition, visit);
    if (!target) return false;
    // Restore positions against the rendered section, including lazy resource views.
    const main = document.getElementById("main-content");
    const ready = () => ("anchor" in target && document.getElementById(target.anchor))
      || !main?.querySelector("[data-page-pending]");
    if (main && ("anchor" in target || target.top > 0) && !ready()) {
      await new Promise<void>(resolve => {
        const check = () => {
          if (router.currentRoute.value.fullPath === to.fullPath && !ready()) return;
          observer.disconnect();
          removeGuard();
          resolve();
        };
        const observer = new MutationObserver(check);
        const removeGuard = router.afterEach(check);
        observer.observe(main, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-page-pending", "id"] });
      });
      if (router.currentRoute.value.fullPath !== to.fullPath) return false;
    }
    if ("anchor" in target) {
      const el = document.getElementById(target.anchor);
      return el
        ? {
            el,
            behavior: "instant",
            top:
              (parseFloat(getComputedStyle(el).scrollMarginTop) || 0) +
              (parseFloat(
                getComputedStyle(document.documentElement).scrollPaddingTop,
              ) || 0),
          }
        : { top: 0, behavior: "instant" };
    }
    // Route changes must not inherit the document’s smooth scrolling.
    return { ...target, behavior: "instant" };
  },
};

import { recordPageVisit, type PageVisit } from "~/utils/page-history";

export default defineNuxtPlugin((app) => {
  const router = useRouter();
  const visits = useState<PageVisit[]>("page-history", () => []);
  function remember(path: string) {
    const position = router.options.history.state.position;
    if (typeof position !== "number") return;
    visits.value = recordPageVisit(visits.value, { path, position });
  }
  router.afterEach((to, from, failure) => {
    if (failure) return;
    const { history } = router.options;
    if (from.path === "/" && history.state.viaCharacterCatalog === true) {
      // Give browser Back and the page bar the same parent without rendering the list.
      history.replace("/characters", { viaCharacterCatalog: false });
      remember("/characters");
      history.push(to.fullPath);
    }
    remember(to.path);
  });
  app.hook("app:mounted", () => remember(router.currentRoute.value.path));
});

import { recordPageVisit, type PageVisit } from "~/utils/page-history";

export default defineNuxtPlugin((app) => {
  const router = useRouter();
  const visits = useState<PageVisit[]>("page-history", () => []);
  function remember(path: string) {
    const position = router.options.history.state.position;
    if (typeof position !== "number") return;
    visits.value = recordPageVisit(visits.value, { path, position });
  }
  router.afterEach((to, _from, failure) => {
    if (!failure) remember(to.path);
  });
  app.hook("app:mounted", () => remember(router.currentRoute.value.path));
});

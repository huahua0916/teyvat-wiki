import { showcaseAccounts, showcaseRosters } from '~/domain/my-characters';
import { readMissingNicknames } from '~/services/public-showcase';

export function useShowcaseRosters() {
  const store = useMyCharacters();
  const groups = computed(() => showcaseRosters(store.items.value));
  const accounts = computed(() => showcaseAccounts(groups.value));
  const showcaseApi = useRuntimeConfig().app.baseURL.replace(/\/$/, '') + '/api/showcase';
  const attempted = new Set<string>();
  watch([store.owner, accounts], async ([owner, list], [previousOwner], onCleanup) => {
    if (owner !== previousOwner) attempted.clear();
    const missing = list.filter(a => !a.nickname && !attempted.has(a.uid)).map(a => a.uid);
    if (!missing.length) return;
    const controller = new AbortController();
    onCleanup(() => controller.abort());
    const names = await readMissingNicknames(showcaseApi, missing, controller.signal);
    if (controller.signal.aborted) return;
    // Reloading after a successful write must not retry other, unavailable UIDs in a loop.
    for (const key of missing) attempted.add(key);
    await store.fillNicknames(owner, names).catch(() => {
      // A later visit can retry without interrupting the saved roster.
    });
  }, {immediate: import.meta.client});
  return { store, groups, accounts };
}

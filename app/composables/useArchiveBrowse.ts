import type { Kind, ResourceKind } from "~/types";
import {
  browseUrl,
  type ArchiveBrowseState as BrowseState,
} from "~/utils/page-scroll";
export function useArchiveReturn(kind: Kind | ResourceKind) {
  const visits = useState<Record<string, BrowseState>>(
    "archive-browse",
    () => ({}),
  );
  return computed(() => visits.value[kind]?.url || `/${kind}`);
}
export function useArchiveBrowse(kind: Kind | ResourceKind) {
  const route = useRoute();
  const visits = useState<Record<string, BrowseState>>(
    "archive-browse",
    () => ({}),
  );
  onBeforeRouteLeave(() => {
    visits.value[kind] = {
      url: browseUrl(route.fullPath),
      top: window.scrollY,
    };
  });
}

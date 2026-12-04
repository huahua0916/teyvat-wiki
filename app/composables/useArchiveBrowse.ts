import type { Kind, ResourceKind } from "~/types";
import {
  browseUrl,
  type ArchiveBrowseState as BrowseState,
} from "~/utils/page-scroll";
type BrowseKind = Kind | ResourceKind | "calculator";
export function useArchiveReturn(kind: BrowseKind) {
  const visits = useState<Record<string, BrowseState>>(
    "archive-browse",
    () => ({}),
  );
  return computed(() => visits.value[kind]?.url || `/${kind}`);
}
export function useArchiveBrowse(kind: BrowseKind) {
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

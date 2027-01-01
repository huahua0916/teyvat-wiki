interface ScrollRoute {
  path: string;
  fullPath: string;
  hash: string;
}
export interface ArchiveBrowseState {
  url: string;
  top: number;
}
export const browseUrl = (url: string) => url.split("#")[0]!;

export function pageScrollTarget(
  to: ScrollRoute,
  from: ScrollRoute,
  saved: { left: number; top: number } | null,
  visit?: ArchiveBrowseState,
): { left: number; top: number } | { anchor: string } | false {
  // A history entry's actual position wins over its old chapter hash.
  if (saved) return saved;
  // UID, character, set and comparison are separate screens on the same path.
  if ((to.path === '/calculator' || to.path === '/calculator/ganyu' || to.path === '/calculator/detail') &&
      to.path === from.path && to.fullPath !== from.fullPath && !to.hash)
    return { left: 0, top: 0 };
  if (
    to.path === from.path &&
    to.hash === from.hash &&
    to.fullPath !== from.fullPath
  )
    return false;
  if (to.hash) {
    try {
      return { anchor: decodeURIComponent(to.hash.slice(1)) };
    } catch {
      return { left: 0, top: 0 };
    }
  }
  if (
    /^\/(characters|weapons|artifacts|materials|enemies|calculator)$/.test(to.path) &&
    from.path.startsWith(`${to.path}/`) &&
    visit?.url === browseUrl(to.fullPath)
  )
    return { left: 0, top: visit.top };
  if (to.path === from.path) return false;
  return { left: 0, top: 0 };
}

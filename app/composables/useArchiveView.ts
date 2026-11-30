// Session-only display state keeps restored scroll positions meaningful.
// This is not saved to local storage and does not store growth targets.
export function useArchiveView<T>(key: string, initial: () => T) {
  const route = useRoute();
  return useState<T>(`archive-view:${route.path}:${key}`, initial);
}

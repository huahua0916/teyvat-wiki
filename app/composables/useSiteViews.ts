export function useSiteViews() {
  return useState<number | null | "unavailable">("site-views", () => null);
}

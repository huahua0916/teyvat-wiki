export function usePublicImageUrl() {
  const base = useRuntimeConfig().app.baseURL.replace(/\/$/, "");
  return (src: string) => src.startsWith("/images/") ? base + src : src;
}

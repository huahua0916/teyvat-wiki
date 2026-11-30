export function usePublicImageUrl() {
  const base = useRuntimeConfig().app.baseURL.replace(/\/$/, "");
  return (src: string, variant?: "webp" | "small") => {
    if (!src.startsWith("/images/")) return src;
    if (import.meta.dev || !variant || !src.endsWith(".png")) return base + src;
    const path = src.slice("/images/".length, -4);
    const suffix = variant === "small" ? ".small.webp" : ".webp";
    return `${base}/images-webp/${path}${suffix}`;
  };
}

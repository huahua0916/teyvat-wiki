export function usePublicImageUrl() {
  const base = useRuntimeConfig().app.baseURL.replace(/\/$/, "");
  return (src: string, variant?: "webp" | "small" | 96 | 160 | 320) => {
    if (!src.startsWith("/images/")) return src;
    if (import.meta.dev || !variant) return base + src;
    if (typeof variant === "number" && /\.(png|webp)$/i.test(src)) {
      return base + src.replace("/images/", "/images-webp/").replace(/\.[^.]+$/, `.${variant}.webp`);
    }
    if (!src.endsWith(".png")) return base + src;
    const path = src.slice("/images/".length, -4);
    const suffix = variant === "small" ? ".small.webp" : ".webp";
    return `${base}/images-webp/${path}${suffix}`;
  };
}

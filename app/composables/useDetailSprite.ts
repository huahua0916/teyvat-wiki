export function useDetailSprite(files: Record<string, string>, folder: string) {
  const file = files[String(useRoute().params.id)];
  const source = shallowRef<{ file: string; url: string }>();
  if (!file) return source;
  const url = useRuntimeConfig().app.baseURL + folder + "/" + file;
  source.value = { file, url };
  useSpritePreload(url, () => { source.value = undefined; });
  return source;
}

export function useSpritePreload(url: string, onError?: () => void) {
  useHead({ link: [{ rel: "preload", as: "image", type: "image/webp", href: url }] });
  if (import.meta.client) {
    // Start during client navigation, while the detail API is still pending.
    // On a direct visit this reuses the preload and also catches an early failure.
    const image = new Image();
    if (onError) image.onerror = onError;
    image.src = url;
  }
}

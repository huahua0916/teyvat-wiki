import sheets from "#build/material-sprites.json";

// The same source icon identifies its crop in material details, growth costs and drops.
const tiles = new Map<string, { file: string; style: Record<string, string> }>();
for (const sheet of sheets) {
  for (const [src, view] of Object.entries(sheet.views)) {
    if (!view) continue;
    const [x, y, w, h] = view.split(" ").map(Number) as [number, number, number, number];
    tiles.set(src, {
      file: sheet.file,
      style: {
        width: `${100 * sheet.width / w}%`, height: `${100 * sheet.height / h}%`,
        left: `${-100 * x / w}%`, top: `${-100 * y / h}%`,
      },
    });
  }
}

export function useMaterialSprite(src: MaybeRefOrGetter<string | undefined>) {
  const base = useRuntimeConfig().app.baseURL + "material-sprites/";
  return computed(() => {
    const tile = tiles.get(toValue(src) ?? "");
    return tile && { url: base + tile.file, style: tile.style };
  });
}

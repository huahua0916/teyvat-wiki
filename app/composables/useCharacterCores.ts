import type { CharacterCore } from "~/utils/character-archive";

const cores = shallowRef<Record<string, CharacterCore>>();
let downloading: Promise<void> | undefined;

export function cachedCharacterCore(id: string) {
  return cores.value?.[id];
}

async function downloadPack(file: string): Promise<Record<string, CharacterCore>> {
  const url = `/character-data/${file}`;
  const options = { priority: "low", retry: 0 } as const;
  if (typeof DecompressionStream === "undefined") {
    return $fetch<Record<string, CharacterCore>, string>(url, { ...options, parseResponse: JSON.parse });
  }
  const blob = await $fetch<Blob>(url + ".gz", { ...options, responseType: "blob" });
  // Some static servers advertise Content-Encoding for .gz and the browser decodes it first.
  const signature = new Uint8Array(await blob.slice(0, 2).arrayBuffer());
  if (signature[0] === 0x1f && signature[1] === 0x8b) {
    return new Response(blob.stream().pipeThrough(new DecompressionStream("gzip"))).json();
  }
  return new Response(blob).json();
}

export function preloadCharacterCores(file: string) {
  if (import.meta.server || cores.value) return;
  downloading ??= downloadPack(file).then(records => { cores.value = records; })
    .catch(() => { /* Individual character requests remain available. */ })
    .finally(() => { downloading = undefined; });
  return downloading;
}

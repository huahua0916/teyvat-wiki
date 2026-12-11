// Browser-only caches for public records. Server rendering always uses its own request.
const pending = new Map<string, Promise<unknown>>();
const recent = new Map<string, unknown>();

function remember(key: string, record: unknown) {
  recent.delete(key);
  recent.set(key, record);
  if (recent.size > 48) recent.delete(recent.keys().next().value!);
}

function archivePath(kind: string, id: string) {
  return `/api/archive/${encodeURIComponent(kind)}/${encodeURIComponent(id)}`;
}

function requestArchive(kind: string, id: string, priority: RequestPriority = "auto"): Promise<unknown> {
  const key = `archive:${kind}:${id}`;
  const fetchRecord = () => $fetch<unknown, string>(archivePath(kind, id), {
    parseResponse: JSON.parse, retry: 0, timeout: 10000, priority,
  });
  if (import.meta.server) return fetchRecord();
  const existing = pending.get(key);
  if (existing) return existing;
  const request = fetchRecord().then(record => {
    remember(key, record);
    return record;
  }).finally(() => pending.delete(key));
  pending.set(key, request);
  return request;
}

// Start the same request the destination will consume while its JS is loading.
export function warmArchiveOnClick(event: MouseEvent, kind: string, id: string) {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
  if (kind === "characters" && cachedCharacterCore(id)) return;
  const part = kind === "characters" ? "character-core" : kind;
  if (recent.has(`archive:${part}:${id}`)) return;
  void requestArchive(part, id, kind === "characters" ? "high" : "auto").catch(() => {});
}

export function useArchiveData<T>(kind: string, id: MaybeRefOrGetter<string>, priority: RequestPriority = "auto") {
  if (import.meta.server) prerenderRoutes(archivePath(kind, toValue(id)));
  return useAsyncData<T>(
    computed(() => `archive:${kind}:${toValue(id)}`),
    () => requestArchive(kind, toValue(id), priority) as Promise<T>,
    {
      getCachedData: (key, app, { cause }) => {
        if (cause !== "initial") return undefined;
        const payload = app.payload.data[key];
        if (import.meta.client && app.isHydrating && payload !== undefined) remember(key, payload);
        if (payload != null) return payload as T;
        if (import.meta.client) {
          const packed = kind === "character-core" ? cachedCharacterCore(toValue(id)) : undefined;
          return (packed ?? recent.get(key)) as T | undefined;
        }
      },
    },
  );
}

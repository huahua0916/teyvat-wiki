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

function requestArchive(kind: string, id: string): Promise<unknown> {
  const key = `archive:${kind}:${id}`;
  const fetchRecord = () => $fetch<unknown, string>(archivePath(kind, id), {
    parseResponse: JSON.parse, retry: 0, timeout: 10000,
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
  if (!recent.has(`archive:${kind}:${id}`)) void requestArchive(kind, id).catch(() => {});
}

export function useArchiveData<T>(kind: string, id: MaybeRefOrGetter<string>) {
  if (import.meta.server) prerenderRoutes(archivePath(kind, toValue(id)));
  return useAsyncData<T>(
    computed(() => `archive:${kind}:${toValue(id)}`),
    () => requestArchive(kind, toValue(id)) as Promise<T>,
    {
      getCachedData: (key, app, { cause }) => {
        if (cause !== "initial") return undefined;
        const payload = app.payload.data[key];
        if (import.meta.client && app.isHydrating && payload !== undefined) remember(key, payload);
        return payload ?? (import.meta.client ? recent.get(key) as T | undefined : undefined);
      },
    },
  );
}

/** Public detail data only. Account and inventory requests keep their own policy. */
export function useArchiveData<T>(kind: string, id: string) {
  const path = `/api/archive/${encodeURIComponent(kind)}/${encodeURIComponent(id)}`;
  prerenderRoutes(path);
  return useAsyncData<T>(
    `archive:${kind}:${id}`,
    () => $fetch<unknown, string>(path, {
      // Static hosts may serve extensionless JSON as binary or an HTML fallback.
      parseResponse: JSON.parse,
      retry: 0,
      timeout: 10000,
    }) as Promise<T>,
    {
      // Hydration and revisits reuse the data already loaded in this app instance.
      // An explicit refresh still reaches the API; nothing is shared between users.
      getCachedData: (key, app, context) =>
        context.cause === "initial" ? app.payload.data[key] : undefined,
    },
  );
}

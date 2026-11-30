export function useResourcePlanContext(materialId: MaybeRefOrGetter<string>) {
  const route = useRoute();
  const { entries: archive } = useCatalog();
  const sourcePlan = computed(() => {
    const entry = archive.find((item) => `${item.kind}/${item.id}` === route.query.from);
    if (!entry) return;
    const element = entry.variantElements?.find((value) => value === route.query.fromElement);
    return {
      name: element ? `${entry.name}（${element}）` : entry.name,
      to: { path: `/${entry.kind}/${entry.id}`, query: { element }, hash: "#materials" },
    };
  });
  const needed = computed(() => {
    if (route.query.neededFor && route.query.neededFor !== toValue(materialId)) return 0;
    const n = Number(route.query.needed);
    return Number.isSafeInteger(n) && n > 0 && n <= 1e9 ? n : 0;
  });
  return { sourcePlan, needed };
}

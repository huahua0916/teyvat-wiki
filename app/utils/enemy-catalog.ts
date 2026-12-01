import type { ResourceEntry } from "../types";

const enemyTiers = [
  { value: "普通", label: "普通", title: "普通敌人" },
  { value: "精英", label: "精英", title: "精英敌人" },
  { value: "首领", label: "世界首领", title: "世界首领" },
  { value: "征讨强敌", label: "周本首领", title: "周本首领" },
];

export const weeklyBossCategory = "值得铭记的强敌";

export function enemyTierTitle(value?: string) {
  return enemyTiers.find(tier => tier.value === value)?.title || value || "";
}

export function enemyTierChoices(entries: ResourceEntry[]) {
  const values = new Set(entries.map((entry) => entry.tier || "其他"));
  const choices = enemyTiers.filter(({ value }) => values.has(value));
  for (const value of values) {
    if (!enemyTiers.some((tier) => tier.value === value))
      choices.push({ value, label: value, title: value });
  }
  return choices;
}

function groupEnemies(entries: ResourceEntry[], keyOf: (entry: ResourceEntry) => string) {
  const groups = new Map<string, ResourceEntry[]>();
  for (const entry of entries) {
    const key = keyOf(entry);
    const group = groups.get(key);
    if (group) group.push(entry);
    else groups.set(key, [entry]);
  }
  return groups;
}

export function orderEnemies(entries: ResourceEntry[]) {
  const byId = [...entries].sort((a, b) => Number(a.id) - Number(b.id));
  const families = groupEnemies(byId, (e) => [e.tier, e.category, e.family || e.name].join("/"));
  return [...families.values()].flat();
}

export function enemyMatchesQuery(entry: ResourceEntry, query: string) {
  const title = enemyTierTitle(entry.tier);
  return title.includes(query) || !!entry.location?.name.toLocaleLowerCase().includes(query) ||
    entry.tags.join(" ").toLocaleLowerCase().includes(query);
}

function overviewCards(items: ResourceEntry[]) {
  // Show each clan, then other families, before repeating variants of one enemy.
  const firstOfEach = (key: (entry: ResourceEntry) => string) =>
    [...groupEnemies(items, key).values()].map((group) => group[0]!);
  return [...new Set([
    ...firstOfEach((e) => e.category),
    ...firstOfEach((e) => e.family || e.name),
    ...items,
  ])].slice(0, 8);
}

export function enemyCatalogSections(entries: ResourceEntry[], tier: string, overview: boolean) {
  if (tier && tier !== "征讨强敌") {
    return [...groupEnemies(entries, (e) => e.category)].map(([title, items]) => ({
      title, items, total: items.length, tier,
    }));
  }
  const byTier = groupEnemies(entries, (e) => e.tier || "其他");
  return enemyTierChoices(entries).map(({ value, title }) => {
    const items = byTier.get(value)!;
    return { title, tier: value, total: items.length, items: overview ? overviewCards(items) : items };
  });
}

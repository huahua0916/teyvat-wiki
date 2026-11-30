import source from "~/data/catalog.json";
import type { Entry, Kind } from "~/types";
import { expandTravelerEntries } from "~/utils/traveler-variants";
import { compareCatalogEntries, defaultCatalogSort } from "~/utils/catalog-sort";
export const kindLabels: Record<Kind, string> = {
  characters: "角色",
  weapons: "武器",
  artifacts: "圣遗物",
};
export const elementColors: Record<string, string> = {
  火: "#d87964",
  水: "#629bd6",
  风: "#68bda7",
  雷: "#a68ada",
  草: "#8eb75b",
  冰: "#79b9c6",
  岩: "#caa150",
};
const entries = source.entries as Entry[];
const browseEntries = expandTravelerEntries(entries.filter((entry) => !entry.hidden));
const defaultCatalogPositions = computed(() => {
  const ordered = [...browseEntries].sort((a, b) => compareCatalogEntries(a, b, defaultCatalogSort));
  const positions = new Map<string, { index: number; rarity: number }>();
  for (const [index, entry] of ordered.entries()) {
    const key = `${entry.kind}/${entry.id}`;
    const position = { index, rarity: entry.rarity };
    if (entry.variantElement) positions.set(`${key}/${entry.variantElement}`, position);
    // Shared ascension uses the traveler's first catalog position.
    if (!positions.has(key)) positions.set(key, position);
  }
  return positions;
});
export function useCatalog() {
  return { entries, browseEntries, defaultCatalogPositions, meta: source.meta };
}

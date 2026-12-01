import { addTemplate, defineNuxtModule } from "nuxt/kit";
import catalog from "../app/data/resource-catalog.json";

type SourceEntry = (typeof catalog.entries)[number] | (typeof catalog.materialFamilies)[number];

function listEntry(entry: SourceEntry) {
  const location = entry.location;
  if (!location) return entry;
  // Gem source cards link to the first usable enemy map target. Detail routes
  // load their complete map data separately, including coordinates and routes.
  const target = entry.kind === "enemies"
    ? location.focusTargets.find(t => t.pointCount > 0 && t.url)
    : undefined;
  return {
    ...entry,
    location: {
      labelId: location.labelId, kind: location.kind, name: location.name, regions: location.regions,
      focusTargets: target ? [{ region: target.region, pointCount: target.pointCount, url: target.url }] : [],
    },
  };
}

export default defineNuxtModule({
  setup() {
    const enemies = catalog.entries.filter(entry => entry.kind === "enemies");
    const mapGroups = Map.groupBy(
      enemies.filter(entry => entry.location?.kind === "distribution"),
      entry => entry.location!.name,
    );
    const indexes = {
      "resource-meta": catalog.meta,
      "material-taxonomy": catalog.materialTaxonomy,
      "enemy-list": enemies.map(listEntry),
      "shared-enemy-map-labels": [...mapGroups].filter(([, group]) => group.length > 1).map(([name]) => name),
      "material-list": catalog.materialFamilies.map(listEntry),
      "resource-lookup": catalog.entries.map(({ id, kind, name, image, subcategory }) => ({ id, kind, name, image, subcategory })),
    };
    for (const [name, index] of Object.entries(indexes)) {
      addTemplate({ filename: `${name}.json`, write: true, getContents: () => JSON.stringify(index) });
    }
  },
});

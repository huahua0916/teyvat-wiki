import db from "./lib/source-db.mjs";
import field from "./data/enemy-field-records-7.2.json" with { type: "json" };
import { travelerMaterialElements } from "../app/utils/traveler-variants.ts";
import materialDisplay from "./data/material-display-7.2.json" with { type: "json" };
import { createLocationResolver } from "./lib/resource-locations.mjs";
import {
  classifyMaterial,
  buildMaterialFamilies,
  materialTaxonomy,
} from "./lib/material-families.mjs";
import { readFile, writeFile, mkdir, rm, rename } from "node:fs/promises";
import { resolveImage } from "./lib/images.mjs";
import {
  cleanResourceText as clean,
  resourceSources,
  dropLinks,
} from "./lib/resource-links.mjs";
db.setOptions({
  resultLanguage: "ChineseSimplified",
  queryLanguages: ["ChineseSimplified", "English"],
});
const json = async (p) => JSON.parse(await readFile(p, "utf8"));
const { entries: archive, meta } = await json("app/data/catalog.json");
const cache = await json("public/data/image-cache.json");
const map = await json("scripts/data/map-labels.json");
const all = (k) =>
  db[k]("names", { matchCategories: true, verboseCategories: true });
const materials = all("materials"),
  enemies = all("enemies"),
  domains = all("domains");
const materialMap = new Map(materials.map((x) => [x.id, x]));
const materialSources = await json("scripts/data/material-sources-7.2.json");
const referenceImages = await json("scripts/data/material-reference-images-7.2.json");
const acquisitionFallback = await json("scripts/data/material-acquisition-fallback-7.2.json");
const acquisitionEvidence = await json("scripts/data/material-acquisition-evidence-7.2.json");
const materialIcon = (x) => {
  const icon = resolveImage(x.images, "icon", cache);
  return icon.startsWith("/images/")
    ? icon
    : "/images/material-unavailable.svg";
};
const icons = new Map(materials.map((x) => [String(x.id), materialIcon(x)]));
const useMap = new Map();
const travelerDetails = new Map();
const weaponSources = await json("scripts/data/weapon-acquisition-source.json");
const refinementEventNotes = new Map();
const regularGrowth = new Set();
function addUsage(id, entry, usage) {
  if (!useMap.has(id)) useMap.set(id, new Map());
  const linked = useMap.get(id);
  const key = `${entry.kind}/${entry.id}`;
  if (!linked.has(key)) {
    const { id, kind, name, image } = entry;
    linked.set(key, { id, kind, name, image, uses: [] });
  }
  const { uses } = linked.get(key);
  if (!uses.includes(usage)) uses.push(usage);
}
for (const entry of archive.filter((e) => e.kind !== "artifacts")) {
  const detail = await json(`app/data/details/${entry.kind}/${entry.id}.json`);
  if (entry.kind === "characters" && entry.variantElements?.length) travelerDetails.set(entry.id, detail);
  const groups = [
    ...detail.materials,
    ...(detail.variants || []).flatMap((v) => v.materials),
  ];
  if (groups.some((group) => group.type === "ascension" && group.items.length))
    regularGrowth.add(`${entry.kind}/${entry.id}`);
  for (const group of groups) {
    const usage = group.type === "ascension" ? "等级突破" : "天赋升级";
    for (const item of group.items) addUsage(item.id, entry, usage);
  }
  const refinementId = entry.kind === "weapons" && weaponSources[entry.id]?.refinementMaterialId;
  if (refinementId) {
    addUsage(String(refinementId), entry, "武器精炼");
    const event = weaponSources[entry.id].methods?.find(method => method.title === "限时活动奖励");
    if (event?.description) refinementEventNotes.set(String(refinementId), event.description);
  }
  for (const variant of [
    { name: "", growthTalents: detail.growthTalents },
    ...(detail.variants || []),
  ]) {
    for (const [index, talent] of (variant.growthTalents || []).entries()) {
      const levelsByMaterial = new Map();
      for (const cost of talent.costs)
        for (const item of cost.items) {
          if (!levelsByMaterial.has(item.id)) levelsByMaterial.set(item.id, []);
          levelsByMaterial.get(item.id).push(cost.level);
        }
      for (const [id, levels] of levelsByMaterial) {
        if (materialMap.get(Number(id))?.typeText !== "角色培养素材") continue;
        const usage = useMap.get(id)?.get(`${entry.kind}/${entry.id}`);
        if (!usage) continue;
        usage.talentUses ||= [];
        usage.talentUses.push({
          name: talent.name,
          type: ["普通攻击", "元素战技", "元素爆发"][index] || "天赋",
          variant: variant.name,
          levels: [...new Set(levels)].sort((a, b) => a - b),
        });
      }
    }
  }
}
// Experience is separate from ascension/talent costs in the source.
for (const id of [
  "202",
  "104001",
  "104002",
  "104003",
  "104011",
  "104012",
  "104013",
]) {
  for (const entry of archive) {
    if (!regularGrowth.has(`${entry.kind}/${entry.id}`)) continue;
    if (id === "202" || entry.kind === (id.startsWith("10400") ? "characters" : "weapons"))
      addUsage(id, entry, "等级提升");
  }
}
const {
  resolve: location,
  byName,
  entrance,
  sourceLocations,
} = createLocationResolver(map);
const entries = [],
  details = [];
const base = (x, kind) => ({
  id: String(x.id),
  kind,
  name: clean(x.name),
  rarity: x.rarity || 0,
  element: "",
  weaponType: "",
  secondary: "",
  description: clean(x.description),
  imageUnavailable:
    kind === "materials" &&
    materialIcon(x) === "/images/material-unavailable.svg",
  image:
    kind === "materials"
      ? icons.get(String(x.id))
      : resolveImage(x.images, "icon", cache),
  tags: [],
});
const enemyDetails = enemies.map((x) => {
  // The handbook and combat template can assign different ranks to the same enemy.
  const handbookTier = x.investigation?.categoryText;
  const record = field.records[x.id];
  const tier =
    x.categoryType === "CODEX_SUBTYPE_BOSS"
      ? "征讨强敌"
      : handbookTier || { BOSS: "首领", ELITE: "精英", COMMON: "普通" }[x.enemyType] || "其他";
  const entry = {
    ...base(x, "enemies"),
    category: x.categoryText || "其他敌人",
    tier,
    secondary: tier,
    family: x.investigation?.name || record?.family || x.name,
    location: location(x, "enemies"),
  };
  entry.tags = [
    entry.name,
    entry.category,
    entry.tier,
    entry.family,
    ...(x.specialNames || []),
    ...(entry.location?.regions || (record?.fieldMap ? [record.fieldMap.region] : [])),
  ];
  const artifacts = archive.filter(item => item.kind === "artifacts");
  const extraMaterials = (record?.materials || []).map(id => {
    const material = materialMap.get(id);
    if (!material) throw new Error("Unknown enemy drop " + id);
    return { id, name: material.name };
  });
  const extraSets = (record?.artifacts || []).map(id => {
    const artifact = artifacts.find(set => set.id === String(id));
    if (!artifact) throw new Error("Unknown artifact drop " + id);
    return { name: artifact.name };
  });
  const drops = dropLinks(
    [...(x.rewardPreview || []), ...extraMaterials, ...extraSets],
    materialMap,
    artifacts,
  ).map((d) => ({
    ...d,
    image:
      d.kind === "materials"
        ? icons.get(d.id)
        : d.kind === "artifacts"
          ? archive.find((a) => a.kind === "artifacts" && a.id === d.id).image
          : undefined,
  }));
  const stats = x.stats
    ? [1, 20, 40, 60, 80, 90, 100]
        .map((level) => {
          const s = x.stats(level);
          return {
            level,
            hp: Math.round(s.hp),
            attack: Math.round(s.attack),
            defense: Math.round(s.defense),
          };
        })
        .filter((s) => Object.values(s).every(Number.isFinite))
    : [];
  const domainPlaces = [
    ...new Map(
      domains
        .filter((d) =>
          d.monsterList?.some((m) => m.id === x.monsterId || m.id === x.id),
        )
        .map((d) => [
          d.entranceId,
          { name: d.entranceName, region: d.regionName },
        ]),
    ).values(),
  ];
  const detail = {
    ...entry,
    version: record?.version || x.version || "",
    specialNames: x.specialNames || [],
    investigation: clean(x.investigation?.description),
    drops,
    ...(record?.dropNote && { dropNote: record.dropNote }),
    ...(record?.locationNote && { locationNote: record.locationNote }),
    stats,
    domainPlaces,
  };
  entries.push(entry);
  details.push(detail);
  return detail;
});
for (const x of materials) {
  const reference = referenceImages.byId[x.id];
  const originalSources = resourceSources(materialSources.byId[x.id] ?? x.sources);
  const sources = originalSources.length ? originalSources : resourceSources([
    ...(acquisitionFallback.byId[x.id] || []),
    ...(acquisitionEvidence.items[x.id] || []),
  ]);
  const domain = domains.find((d) => d.id === x.dropDomainId);
  const domainLocation = entrance(domain?.entranceName || x.dropDomainName);
  const droppingEnemies = enemyDetails.filter((e) =>
    e.drops.some((d) => d.kind === "materials" && d.id === String(x.id)),
  );
  const dropLocations = [
    ...new Map(
      [
        ...droppingEnemies.filter(e => e.location).map(e => {
          // The material series uses the whole map layer shared by its dropping enemies.
          const record = field.records[e.id];
          return record?.pointIds ? byName(record.mapLabel) : e.location;
        }),
        ...sourceLocations(sources),
      ].map((l) => [`${l.labelId}/${l.pointId || ""}`, l]),
    ).values(),
  ];
  const entry = {
    ...base(x, "materials"),
    ...(reference && icons.get(String(x.id)) === "/images/material-unavailable.svg" && {
      referenceImage: { src: reference.src, label: reference.label, source: reference.source },
    }),
    ...classifyMaterial(x, droppingEnemies),
    hasMap:
      !!location(x, "materials") ||
      !!domainLocation ||
      dropLocations.length > 0,
    secondary: x.typeText || "其他物品",
    typeText: x.typeText || "其他物品",
    location:
      location(x, "materials") ||
      domainLocation ||
      (dropLocations.length === 1 ? dropLocations[0] : null),
  };
  entry.tags = [
    entry.name,
    entry.category,
    entry.typeText,
    entry.subcategory,
    ...sources,
    ...(x.daysOfWeek || []),
    ...(entry.location?.regions || []),
    x.dropDomainName || "",
    domain?.entranceName || "",
  ];
  const usedBy = [...(useMap.get(entry.id)?.values() || [])];
  const acquisitionNote = materialSources.notes[x.id] || refinementEventNotes.get(entry.id);
  if (entry.subcategory === "天赋书") {
    for (const use of usedBy) {
      const traveler = travelerDetails.get(use.id);
      if (traveler) use.travelerElements = travelerMaterialElements(traveler, [entry.id]);
    }
  }
  const detail = {
    ...entry,
    version: x.version || "",
    sources,
    ...(materialDisplay.foodEffects[x.id] && { effect: materialDisplay.foodEffects[x.id] }),
    ...(materialDisplay.recordNotes[x.id] && { recordNote: materialDisplay.recordNotes[x.id] }),
    ...(acquisitionNote && { acquisitionNote }),
    dropLocations,
    days: x.daysOfWeek || [],
    domain: domain
      ? {
          name: domain.entranceName,
          challenge: x.dropDomainName,
          region: domain.regionName,
        }
      : x.dropDomainName
        ? { name: x.dropDomainName, challenge: x.dropDomainName, region: "" }
        : null,
    enemies: droppingEnemies.map((e) => ({
      id: e.id,
      kind: e.kind,
      name: e.name,
      image: e.image,
      subtitle: `${e.tier} · ${e.family}`,
    })),
    usedBy,
  };
  entries.push(entry);
  details.push(detail);
}
const materialFamilies = buildMaterialFamilies(
  materials,
  entries,
  all("crafts"),
  details,
);
const staging = "work/resource-staging";
await rm(staging, { recursive: true, force: true });
for (const kind of ["materials", "enemies"])
  await mkdir(`${staging}/${kind}`, { recursive: true });
for (const detail of details)
  await writeFile(
    `${staging}/${detail.kind}/${detail.id}.json`,
    JSON.stringify(detail),
  );
await rm("app/data/resources", { recursive: true, force: true });
await rename(staging, "app/data/resources");
await writeFile(
  "app/data/resource-catalog.json",
  JSON.stringify({
    meta: {
      ...meta,
      materialAudit: "2026-11-30 已按 7.2 正式服简中配置核对素材",
      counts: { materials: materials.length, enemies: enemies.length },
      mapImportedAt: map.importedAt,
      mapSource: map.source,
    },
    entries,
    materialFamilies,
    materialTaxonomy,
  }),
);
console.log(
  `Resources: ${materials.length} materials, ${enemies.length} enemies; ${entries.filter((x) => x.location).length} map associations.`,
);

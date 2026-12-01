import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import db from "./lib/source-db.mjs";
import { cachedImage, imageExtension, imageSpec } from "./lib/images.mjs";
import {
  dropLinks,
  resourceSources,
  findMapLabel,
} from "./lib/resource-links.mjs";
const json = async (p) => JSON.parse(await readFile(p, "utf8"));
const catalog = await json("app/data/resource-catalog.json");
const archive = await json("app/data/catalog.json");
const map = await json("scripts/data/map-labels.json");
const imageCache = await json("public/data/image-cache.json");
const materialImageSpecs = new Map(
  db.materials("names", { matchCategories: true, verboseCategories: true })
    .map((material) => [String(material.id), imageSpec(material.images)]),
);
const enemySources = new Map(db.enemies("names", {
  matchCategories: true, verboseCategories: true, resultLanguage: "ChineseSimplified",
}).map((enemy) => [String(enemy.id), enemy]));
const all = [...catalog.entries, ...archive.entries];
const entriesByKey = new Map(all.map((e) => [`${e.kind}/${e.id}`, e]));
const recordedDrops = new Map();
const dropsByMaterial = new Map();
const images = new Set();
let links = 0;
function linked(e) {
  assert(entriesByKey.has(`${e.kind}/${e.id}`), `Broken link: ${e.kind}/${e.id}`);
  links++;
}
for (const kind of ["materials", "enemies"]) {
  const entries = catalog.entries.filter((e) => e.kind === kind);
  assert.equal(
    entries.length,
    db[kind]("names", { matchCategories: true }).length,
  );
  assert.equal(
    (await readdir(`app/data/resources/${kind}`)).length,
    entries.length,
  );
}
assert.equal(
  new Set(catalog.entries.map((e) => `${e.kind}/${e.id}`)).size,
  catalog.entries.length,
);
for (const e of catalog.entries) {
  const d = await json(`app/data/resources/${e.kind}/${e.id}.json`);
  if (e.kind === "enemies") {
    const source = enemySources.get(e.id);
    assert(source, e.name);
    const rank = source.investigation?.categoryType?.toUpperCase() || source.enemyType;
    const tier = source.categoryType === "CODEX_SUBTYPE_BOSS" ? "征讨强敌" :
      ({ COMMON: "普通", ELITE: "精英", BOSS: "首领" }[rank] || "其他");
    assert.equal(e.tier, tier, e.name);
    assert.equal(d.tier, tier, e.name);
    assert.match(d.version, /^\d+\.\d+$/, `${e.name}: missing enemy release version`);
    assert.equal(e.image, cachedImage(imageSpec(source.images), imageCache)?.path, e.name);
    assert(e.tags.includes(tier), e.name);
  }
  if (e.kind === "materials") {
    const spec = materialImageSpecs.get(e.id);
    assert(spec, `${e.id}: unknown source material`);
    const asset = cachedImage(spec, imageCache);
    assert.equal(
      e.image,
      asset?.path || "/images/material-unavailable.svg",
      `${e.name}: image differs from the configured material icon`,
    );
    if (asset) {
      assert(
        spec.urls.includes(asset.source),
        `${e.name}: unexpected cached image source ${asset.source}`,
      );
    }
  }
  assert.equal(d.image, e.image);
  assert.deepEqual(d.referenceImage, e.referenceImage);
  if (d.referenceImage) {
    assert.ok(d.imageUnavailable && d.referenceImage.label);
    assert.ok(d.referenceImage.src.startsWith("/images/") && !d.referenceImage.src.includes(".."));
    assert.equal(new URL(d.referenceImage.source).protocol, "https:");
    images.add(d.referenceImage.src);
  }
  assert.equal(d.name, e.name);
  images.add(d.image);
  assert(
    d.image.startsWith("/images/"),
    `${e.name}: external or missing image`,
  );
  assert.equal(
    !!d.imageUnavailable,
    d.image === "/images/material-unavailable.svg",
  );
  for (const place of [d.location, ...(d.dropLocations || [])].filter(
    Boolean,
  )) {
    assert(
      map.labels.some((l) => l.id === place.labelId && l.mapId === place.mapId),
    );
    assert(place.focusTargets.length > 0);
    assert(Number.isInteger(place.pointCount) && place.pointCount > 0);
    for (const target of place.focusTargets) {
      const url = new URL(target.url);
      assert(url.hash.startsWith(`#/map/${target.mapId}?`));
      const query = new URLSearchParams(url.hash.split("?")[1]);
      assert.equal(query.get("shown_types"), String(place.labelId));
      assert.equal(
        query.get("center"),
        target.center.map((n) => n.toFixed(2)).join(","),
      );
      assert.equal(query.get("zoom"), String(target.zoom));
    }
  }
  for (const link of [...(d.enemies || []), ...(d.usedBy || [])]) {
    linked(link);
    images.add(link.image);
  }
  if (e.kind === "materials") recordedDrops.set(e.id, new Set(d.enemies.map(enemy => enemy.id)));
  for (const drop of d.drops || []) {
    if (drop.kind) {
      linked(drop);
      const target = entriesByKey.get(`${drop.kind}/${drop.id}`);
      for (const key of ["name", "image", "rarity"]) assert.equal(drop[key], target[key], `${e.name} → ${drop.name}`);
      images.add(drop.image);
    }
    assert(!("count" in drop), "Drop preview must not claim guaranteed counts");
    if (drop.kind !== "materials") continue;
    if (!dropsByMaterial.has(drop.id)) dropsByMaterial.set(drop.id, new Set());
    const sources = dropsByMaterial.get(drop.id);
    assert.ok(!sources.has(e.id), `${e.name} → ${drop.name}: 重复掉落`);
    sources.add(e.id);
  }
  for (const s of d.sources || []) assert(!/占位|\{\d+\}/.test(s));
  for (const s of d.stats || [])
    assert(Object.values(s).every(Number.isFinite));
}
for (const [material, enemies] of recordedDrops) {
  assert.deepEqual(dropsByMaterial.get(material) || new Set(), enemies, `素材 ${material} 的掉落与敌人页不一致`);
}
// Every growth result material has a valid detail page, including EXP resources.
for (const e of archive.entries.filter((e) => e.kind !== "artifacts")) {
  const d = await json(`app/data/details/${e.kind}/${e.id}.json`);
  for (const g of [
    ...d.materials,
    ...(d.variants || []).flatMap((v) => v.materials),
  ])
    for (const m of g.items) linked({ kind: "materials", id: m.id });
}
for (const id of ["202", "104003", "104013"]) linked({ kind: "materials", id });
const nectar = await json("app/data/resources/materials/112038.json");
assert(nectar.enemies.some((e) => e.id === "26010101"));
assert(
  nectar.usedBy.some((e) => e.id === "10000037" && e.uses.includes("天赋升级")),
);
const flower = await json("app/data/resources/enemies/26010101.json");
assert.equal(flower.location.name, "骗骗花");
assert(flower.drops.some((d) => d.id === "112038"));
const qingxin = await json("app/data/resources/materials/100031.json");
assert.equal(qingxin.location.labelId, 32);
assert(qingxin.location.routes.length > 0);
const diligence = await json("app/data/resources/materials/104313.json");
assert.deepEqual(diligence.days, ["周二", "周五", "周日"]);
assert.equal(diligence.domain.name, "太山府");
assert.deepEqual(resourceSources(["占位-可合成数量:{0}", "来源", "来源"]), [
  "来源",
]);
assert.equal(
  findMapLabel({ id: 100031, name: "清心" }, "materials", map.labels).id,
  32,
);
const normalized = dropLinks(
  [
    { id: 123, name: "物品", count: 0.3 },
    { id: 123, name: "物品", count: 0.7 },
  ],
  new Map([[123, { id: 123, name: "物品" }]]),
  [],
);
assert.equal(normalized.length, 1);
assert(!("count" in normalized[0]));
for (const path of images) {
  const bytes = await readFile(`public${path}`);
  assert(
    path === "/images/material-unavailable.svg"
      ? bytes.toString().includes("<svg")
      : imageExtension(bytes),
    `Invalid image ${path}`,
  );
  if (process.argv.includes("--built"))
    assert(
      (await readFile(`.output/public${path}`)).equals(bytes),
      `Missing/stale build image ${path}`,
    );
}
if (process.argv.includes("--built")) {
  const weeklyMaterials = new Set();
  for (const family of catalog.materialFamilies.filter((item) => item.weeklyBoss)) {
    const { id } = family.weeklyBoss;
    const detail = await json(`.output/public/api/archive/weekly-bosses/${id}`);
    const memberIds = family.members.map((member) => member.id);
    assert.equal(detail.boss.id, id);
    assert.deepEqual(detail.materials.map((material) => material.id), memberIds);
    for (const material of detail.materials)
      assert.deepEqual(material, await json(`app/data/resources/materials/${material.id}.json`), material.name);
    for (const memberId of memberIds) weeklyMaterials.add(memberId);
  }
  for (const entry of all) {
    const path = `${entry.kind}/${entry.id}`;
    await readFile(`.output/public/${path}/index.html`);
    if (entry.kind === "materials" && weeklyMaterials.has(entry.id)) continue;
    const detail = await json(`.output/public/api/archive/${path}`);
    assert.equal(`${detail.kind}/${detail.id}`, path);
    if (entry.kind === "materials" || entry.kind === "enemies")
      assert.deepEqual(detail, await json(`app/data/resources/${path}.json`), entry.name);
  }
}
console.log(
  `PASS: ${catalog.entries.length} resource pages, ${links} relations, ${images.size} local images, material/enemy/usage/map integrity${process.argv.includes("--built") ? ", including static output" : ""}. ${catalog.entries.filter((e) => e.referenceImage).length} labeled reference images; ${catalog.entries.filter((e) => e.imageUnavailable && !e.referenceImage).length} placeholders.`,
);

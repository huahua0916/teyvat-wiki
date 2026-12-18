import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import db from "./lib/source-db.mjs";
import field from "./data/enemy-field-records-7.3.json" with { type: "json" };
import { cleanResourceText, resourceSources } from "./lib/resource-links.mjs";
import { imageExtension } from "./lib/images.mjs";

const root = process.argv[2];
if (!root) throw new Error("用法：node scripts/check-material-release.mjs <正式服配置目录>");
const json = (file) => JSON.parse(readFileSync(file, "utf8"));
const table = (name) => json(join(root, "ExcelBinOutput", name + "ExcelConfigData.json"));
const text = {
  ...json(join(root, "TextMap", "TextMapCHS.json")),
  ...json(join(root, "TextMap", "TextMap_MediumCHS.json")),
};
const game = new Map(table("Material").map((row) => [String(row.id), row]));
const sources = new Map(table("MaterialSourceData").map((row) => [String(row.id), row]));
const combinations = table("Combine");
const recipes = Map.groupBy(combinations, (row) => String(row.resultItemId));
const domains = new Map(table("Dungeon").map((row) => [row.id, row]));
const previews = new Map(table("RewardPreview").map((row) => [row.id, row]));
const catalog = json("app/data/resource-catalog.json");
const cache = json("public/data/image-cache.json");
const entries = catalog.entries.filter((entry) => entry.kind === "materials");
db.setOptions({ resultLanguage: "ChineseSimplified", queryLanguages: ["ChineseSimplified", "English"] });
const all = (kind) => db[kind]("names", { matchCategories: true, verboseCategories: true });
const imported = new Map(all("materials").map((record) => [String(record.id), record]));
const members = catalog.materialFamilies.flatMap((family) => family.members);
const ids = new Set(entries.map((entry) => entry.id));
assert.deepEqual(ids, new Set(imported.keys()), "简中素材目录 ID");
assert.equal(entries.length, ids.size, "列表有重复 ID");
assert.deepEqual(new Set(members.map((member) => member.id)), ids, "分组覆盖");
assert.equal(members.length, ids.size, "素材重复归组");
// The map model may be shared by different material IDs (e.g. elemental dust).
const gather = new Map(table("Gather").map((row) => [row.pointType, row]));
for (const [point, item] of [[4001001, 107001], [4003, 107010], [4004, 107011], [4017, 107024], [4020, 107029], [4022, 107033]]) {
  assert.equal(gather.get(point)?.itemId, item);
  assert.equal(gather.get(point).gadgetId, game.get(String(item)).gadgetId);
}
assert.equal(gather.get(2073)?.itemId, 101244);
assert.ok(gather.get(2073).extraItemIdVec.includes(120961), "烛伞蘑菇的燃素微粒");
for (const [id, reward, count] of [[107024, 161, 4], [107029, 174, 3], [107033, 107034, 3]]) {
  const raw = game.get(String(id));
  assert.ok(raw.useOnGain && raw.itemUse.some((op) => op.useOp === "ITEM_USE_ADD_ITEM" &&
    Number(op.useParam[0]) === reward && Number(op.useParam[1]) === count), "场景物件的拾取奖励 " + id);
}
const fuel = game.get("120961");
assert.ok(fuel.useOnGain && fuel.itemUse.some((op) => op.useOp === "ITEM_USE_ADD_PHLOGISTON" && op.useParam[0] === "20"));
const processed = [...table("Compound").flatMap((r) => r.outputVec || []),
  ...table("RandomCompoundDisplay").flatMap((r) => r.outputs || [])];
for (const fish of [110012, 110013])
  assert.ok(!processed.some((item) => item.id === fish), "重新核实鱼类加工 " + fish);
const crystalIds = new Set([111020, 111021, 111022]);
for (const row of combinations)
  assert.ok(!crystalIds.has(row.resultItemId) &&
    !(row.randomItems || []).some((r) => crystalIds.has(r.id) || crystalIds.has(r.itemId)),
    "重新核实结晶配方 " + row.combineId);
const enemyDrops = new Map();
for (const enemy of all("enemies")) {
  // Some variants share a reward preview with another enemy. Include the
  // separately documented drops that the archive publishes for those variants.
  const extra = field.records[enemy.id]?.materials || [];
  for (const itemId of [...(enemy.rewardPreview || []).map(item => item.id), ...extra]) {
    const id = String(itemId);
    if (!ids.has(id)) continue;
    if (!enemyDrops.has(id)) enemyDrops.set(id, new Set());
    enemyDrops.get(id).add(String(enemy.id));
  }
}
let recipeCount = 0, domainCount = 0, pictureCount = 0;
for (const entry of entries) {
  const { id } = entry;
  const source = imported.get(id), raw = game.get(id);
  const detail = json(`app/data/resources/materials/${id}.json`);
  assert.ok(raw, `游戏物品表缺少 ${id}`);
  const label = id + " " + entry.name;
  for (const view of [entry, detail]) {
    assert.equal(view.name, cleanResourceText(text[raw.nameTextMapHash]), label);
    assert.equal(view.description, cleanResourceText(text[raw.descTextMapHash]), label);
    assert.equal(view.rarity, raw.rankLevel ?? 0, label);
    assert.equal(view.typeText, text[raw.typeDescTextMapHash] || "其他物品", label);
    assert.equal(view.image, entry.image, label);
  }
  if (source.typeText === "食物") assert.equal(detail.effect, text[raw.effectDescTextMapHash], label);
  assert.equal(source.images?.filename_icon || "", raw.icon || "", label);
  if (detail.imageUnavailable) {
    assert.equal(detail.image, "/images/material-unavailable.svg", label);
    assert.ok(!raw.icon || !cache[`asset:${raw.icon}`]?.path, label);
  } else {
    assert.equal(detail.image, cache[`asset:${raw.icon}`]?.path, label);
    assert.ok(imageExtension(readFileSync("public" + detail.image)), label);
    pictureCount++;
  }
  const acquisition = sources.get(id);
  const official = resourceSources([...(acquisition?.textList || []), ...(acquisition?.jumpDescs || [])].map((hash) => text[hash]));
  if (official.length) assert.deepEqual(new Set(detail.sources), new Set(official), label);
  const expectedEnemies = new Set(enemyDrops.get(id));
  assert.deepEqual(new Set(detail.enemies.map((enemy) => enemy.id)), expectedEnemies, label);
  if (source.dropDomainId) {
    const domain = domains.get(source.dropDomainId);
    const preview = previews.get(domain?.passRewardPreviewID);
    assert.ok(preview?.previewItems.some((item) => String(item.id) === id), label + " 秘境奖励");
    assert.ok(text[domain.nameTextMapHash]?.includes(detail.domain.challenge), label + " 秘境名称");
    assert.deepEqual(detail.days, source.daysOfWeek, label);
    domainCount++;
  }
  const expected = recipes.get(id) || [];
  assert.deepEqual(detail.recipes.map((recipe) => recipe.id), expected.map((r) => String(r.combineId)), label);
  for (const [i, row] of expected.entries()) {
    const recipe = detail.recipes[i];
    const method = { RECIPE_TYPE_COMBINE: undefined, RECIPE_TYPE_CONVERT: "转化", RECIPE_TYPE_COMBINE_HOMEWORLD: "尘歌壶制作" };
    assert.ok(Object.hasOwn(method, row.recipeType), label);
    assert.deepEqual([recipe.method, recipe.count, recipe.mora, recipe.rank],
      [method[row.recipeType], row.resultItemCount, row.scoinCost ?? 0, row.playerLevel ?? 0], label);
    const ingredients = row.materialItems.filter((item) => item.id);
    assert.deepEqual(recipe.items.map((item) => [item.id, item.name, item.count, !!item.image]),
      ingredients.map((item) => {
        const ingredient = game.get(String(item.id));
        return [String(item.id), text[ingredient.nameTextMapHash], item.count, ids.has(String(item.id))];
      }), label);
  }
  recipeCount += expected.length;
}
console.log(`PASS 逐项核对 ${entries.length} 件素材、${catalog.materialFamilies.length} 组、${pictureCount} 件原图、${domainCount} 件秘境素材、${recipeCount} 份配方。`);

// Material archive 7.2, animegamedata2 revision a311cd77d7dafbd2bedc7d3cac4e986c6125b586.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const root = process.argv[2];
if (!root) throw new Error("用法：node scripts/export-gathering-recipes.mjs <正式服配置目录>");
const json = path => JSON.parse(readFileSync(path, "utf8"));
const table = name => json(join(root, "ExcelBinOutput", name + "ExcelConfigData.json"));
const catalog = new Map(json("app/data/resource-catalog.json").entries
  .filter(entry => entry.kind === "materials").map(entry => [Number(entry.id), entry]));
const gathering = id => catalog.get(id)?.category === "采集与加工";
const consumable = id => catalog.get(id)?.category === "道具与消耗品";
const materials = new Map(table("Material").map(row => [row.id, row]));
const weapons = new Map(table("Weapon").map(row => [row.id, row]));
const text = { ...json(join(root, "TextMap", "TextMapCHS.json")), ...json(join(root, "TextMap", "TextMap_MediumCHS.json")) };
const names = {};
const parts = rows => rows.filter(row => row.id).map(({ id, count }) => {
  if (!catalog.has(id) && !weapons.has(id)) {
    const name = text[materials.get(id)?.nameTextMapHash];
    if (!name) throw new Error(`缺少配方物品名称 ${id}`);
    names[id] = name;
  }
  return { id: String(id), count };
});
const recipes = [];
const consumableRecipes = [];
const randomOutputs = new Map(table("RandomCompoundDisplay").map(row => [row.id, row.outputs]));
for (const row of table("Compound")) {
  const outputs = randomOutputs.get(row.id) ?? row.outputVec;
  if (![...row.inputVec, ...outputs].some(part => gathering(part.id))) continue;
  if (!outputs.some(part => part.id)) throw new Error(`缺少加工产物 ${row.id}`);
  recipes.push({ key: `cook-${row.id}`, method: "烹饪加工", inputs: parts(row.inputVec), outputs: parts(outputs),
    seconds: row.costTime, ...(randomOutputs.has(row.id) && { random: true }) });
}
const forge = table("Forge");
const worldLevels = new Set(forge.flatMap(row => row.effectiveWorldLevels || []));
for (const row of forge) {
  const forGathering = row.forgeType === 1 && row.materialItems.some(part => gathering(part.id));
  if (!forGathering && !row.materialItems.some(part => consumable(part.id))) continue;
  // Resin forging identifies its primary ore reward through the displayed item.
  const destination = forGathering ? recipes : consumableRecipes;
  destination.push({ key: `forge-${row.id}`, method: "铁匠铺锻造", inputs: parts(row.materialItems),
    outputs: parts([{ id: row.resultItemId ?? row.showItemId, count: row.resultItemCount }]),
    seconds: row.forgeTime, mora: row.scoinCost ?? 0, rank: row.playerLevel ?? 0,
    ...(row.effectiveWorldLevels?.length && row.effectiveWorldLevels.length < worldLevels.size && { worldLevels: row.effectiveWorldLevels }),
    ...(row.mainRandomDropId && !row.resultItemId && { primaryOutput: true }) });
}
// Show products with a detail page first, retaining the table order within each group.
for (const row of table("Combine").sort((a, b) => Number(catalog.has(b.resultItemId)) - Number(catalog.has(a.resultItemId)))) {
  const relevantInput = row.materialItems.some(part => gathering(part.id));
  const forGathering = gathering(row.resultItemId) || relevantInput;
  if (!forGathering && !row.materialItems.some(part => consumable(part.id))) continue;
  // Normal potions, gadgets and mechanical-fish conversions can have products outside the archive.
  const lanternRite = row.combineId === 200004; // Original event Xiao Lantern, distinct from later gifts.
  if (!catalog.has(row.resultItemId) && ![4, 6, 11, 12].includes(row.combineType) && !lanternRite) continue;
  const dismantle = row.combineType === 11;
  const method = lanternRite ? "海灯节活动合成" : dismantle ? "合成台拆解" : row.recipeType === "RECIPE_TYPE_COMBINE_HOMEWORLD" ? "尘歌壶制作" : "合成台合成";
  const destination = forGathering ? recipes : consumableRecipes;
  destination.push({ key: `combine-${row.combineId}`, method, inputs: parts(row.materialItems),
    outputs: parts(row.resultItemId ? [{ id: row.resultItemId, count: row.resultItemCount }] : []),
    ...(dismantle && { action: text[row.effectDescTextMapHash] }), mora: row.scoinCost ?? 0, rank: row.playerLevel ?? 0 });
}
const shops = new Set(table("Shop").filter(row =>
  /^SHOP_TYPE_(?:NPC_|(?:[A-Z_]+_)?(?:GROCERY|RESTAURANT|FOOD)$)/.test(row.shopType)
).map(row => row.shopId));
const prices = {};
// Standard NPC offer IDs start with their shop ID. Keep single-unit, Mora-only listings.
const releaseDate = "2026-11-30 00:00:00";
for (const row of table("ShopGoods")) {
  if ((!gathering(row.itemId) && !consumable(row.itemId)) || !shops.has(Math.floor(row.goodsId / 1000))) continue;
  if (row.itemCount !== 1 || !row.costScoin || row.costItems.some(item => item.id)) continue;
  if (row.beginTime > releaseDate || row.endTime < releaseDate) continue;
  const price = row.costScoin;
  const [min, max] = prices[row.itemId] || [price, price];
  prices[row.itemId] = [Math.min(min, price), Math.max(max, price)];
}
const target = "app/data/gathering-recipes.json";
const lines = rows => rows.map(row => "    " + JSON.stringify(row)).join(",\n");
writeFileSync(target, '{\n  "names": ' + JSON.stringify(names) + ',\n  "shopPrices": ' + JSON.stringify(prices) + ',\n  "recipes": [\n' + lines(recipes) + '\n  ],\n  "consumableRecipes": [\n' + lines(consumableRecipes) + '\n  ]\n}\n');

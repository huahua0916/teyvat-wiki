import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { cleanDescription } from "./lib/description-terms.mjs";
import rarityExceptions from "./data/artifact-rarity-exceptions.json" with { type: "json" };

// Pass a versioned game-data checkout with ExcelBinOutput/ and TextMap/.
const root = process.argv[2];
if (!root) throw new Error("用法：node scripts/check-artifact-release.mjs <正式服配置目录>");
const json = async (path) => JSON.parse(await readFile(path, "utf8"));
const table = (name) => json(join(root, "ExcelBinOutput", name + "ExcelConfigData.json"));
const [codex, setRows, pieceRows, affixes, rewards, text, catalog, cache] = await Promise.all([
  table("ReliquaryCodex"), table("ReliquarySet"), table("Reliquary"), table("EquipAffix"), table("Reward"),
  json(join(root, "TextMap", "TextMap_MediumCHS.json")), json("app/data/catalog.json"), json("public/data/image-cache.json"),
]);
const entries = catalog.entries.filter((entry) => entry.kind === "artifacts");
const sets = new Map(setRows.map((set) => [set.setId, set]));
const pieces = new Map(pieceRows.map((piece) => [piece.id, piece]));
const slots = {
  EQUIP_BRACER: "生之花", EQUIP_NECKLACE: "死之羽", EQUIP_SHOES: "时之沙",
  EQUIP_RING: "空之杯", EQUIP_DRESS: "理之冠",
};
const normalized = (s) => cleanDescription(s).replace(/\s+/gu, "");
const image = (key) => {
  const path = cache[`asset:${key}`]?.path;
  assert.ok(path, `缺失游戏图标 ${key}`);
  return path;
};
const ranksBySet = new Map();
for (const row of codex) {
  if (!ranksBySet.has(row.suitId)) ranksBySet.set(row.suitId, new Set());
  ranksBySet.get(row.suitId).add(row.level);
}
assert.deepEqual(new Set(entries.map(e => Number(e.id))), new Set(ranksBySet.keys()), "可收集套装 ID");
let effectCount = 0, pieceCount = 0;
for (const entry of entries) {
  const id = Number(entry.id), set = sets.get(id);
  const detail = await json(`app/data/details/artifacts/${id}.json`);
  const effects = detail.sections.find(s => s.title === "套装效果").blocks;
  const members = detail.sections.find(s => s.title === "套装部件").blocks;
  const setAffixes = affixes.filter(a => a.id === set.equipAffixId).sort((a, b) => (a.level ?? 0) - (b.level ?? 0));
  const ranks = [...ranksBySet.get(id)].sort((a, b) => a - b);
  assert.equal(detail.info.find(i => i.label === "稀有度")?.value, ranks.map(n => `${n} 星`).join(" / "), entry.name);
  for (const view of [entry, detail]) {
    assert.equal(view.rarity, Math.max(...ranks), entry.name);
    assert.equal(view.name, text[setAffixes[0].nameTextMapHash], entry.name);
    assert.equal(view.image, image(set.setIcon), entry.name);
  }
  assert.equal(setAffixes.length, set.setNeedNum.length, entry.name);
  assert.deepEqual(effects.map(b => [b.title, normalized(b.description)]), setAffixes.map((a, index) =>
    [`${set.setNeedNum[index]} 件套`, normalized(text[a.descTextMapHash])]), entry.name);
  assert.deepEqual(members.map(b => [b.title, normalized(b.description), b.image]), set.containsList.map(itemId => {
    const p = pieces.get(itemId);
    return [`${slots[p.equipType]} · ${text[p.nameTextMapHash]}`, normalized(text[p.descTextMapHash]), image(p.icon)];
  }), entry.name);
  effectCount += effects.length;
  pieceCount += members.length;
}
// Some one-off gifts have a different rarity from the set's regular codex entries.
const specialDrops = new Set();
for (const reward of rewards) {
  for (const item of reward.rewardItemList) {
    const p = pieces.get(item.itemId);
    const ranks = ranksBySet.get(p?.setId);
    if (ranks && !ranks.has(p.rankLevel)) {
      specialDrops.add([p.setId, p.rankLevel, slots[p.equipType], text[p.nameTextMapHash]].join("|"));
    }
  }
}
assert.deepEqual(specialDrops, new Set(rarityExceptions.map(p => [p.id, p.rarity, p.slot, p.piece].join("|"))),
  "直接发放且星级特殊的部件");
console.log(`PASS: 游戏配置与图鉴一致：${entries.length} 套、${effectCount} 条套装效果、${pieceCount} 个部件、${specialDrops.size} 个特殊星级部件。`);

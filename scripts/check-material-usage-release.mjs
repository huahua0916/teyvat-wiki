import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { isManekin } from "./lib/character-archive-supplement.mjs";
import { temporaryBladeForms } from "./lib/weapon-archive.mjs";

const root = process.argv[2];
if (!root) throw new Error("用法：node scripts/check-material-usage-release.mjs <正式服配置目录>");
const json = (file) => JSON.parse(readFileSync(file, "utf8"));
const table = (name) => json(join(root, "ExcelBinOutput", name + "ExcelConfigData.json"));
const byId = (rows) => new Map(rows.map((row) => [row.id, row]));

const characters = byId(table("Avatar"));
const weapons = byId(table("Weapon"));
const characterCosts = Map.groupBy(table("AvatarPromote"), (row) => row.avatarPromoteId);
const weaponCosts = Map.groupBy(table("WeaponPromote"), (row) => row.weaponPromoteId);
const depots = byId(table("AvatarSkillDepot"));
const skills = byId(table("AvatarSkill"));
const chineseNames = json(join(root, "TextMap", "TextMap_MediumCHS.json"));
const talentCosts = Map.groupBy(table("ProudSkill"), (row) => row.proudSkillGroupId);
const catalog = json("app/data/catalog.json").entries;
const materials = new Map(json("app/data/resource-catalog.json").entries
  .filter((entry) => entry.kind === "materials").map((entry) => [entry.id, entry]));
const xpItems = { characters: [], weapons: [] };
for (const item of table("Material")) {
  if (!materials.has(String(item.id))) continue;
  if (item.itemUse?.some((use) => use.useOp === "ITEM_USE_ADD_EXP")) xpItems.characters.push(String(item.id));
  if (item.itemUse?.some((use) => use.useOp === "ITEM_USE_ADD_WEAPON_EXP")) xpItems.weapons.push(String(item.id));
}
assert.ok(xpItems.characters.length && xpItems.weapons.length, "正式服配置缺少养成经验素材");
const charTotals = { levels: 0, items: 0 }, weaponTotals = { levels: 0, items: 0 }, talentTotals = { levels: 0, items: 0 };
const expected = new Map();
let regularCharacters = 0, regularWeapons = 0, combatTalents = 0, refinements = 0, targetCount = 0;
let weeklySkills = 0, specialSkills = 0;

function addUse(id, entry, use) {
  assert.ok(materials.has(id), `${entry.name} 的素材 ${id} 未收录`);
  if (!expected.has(id)) expected.set(id, new Map());
  const targets = expected.get(id), key = `${entry.kind}/${entry.id}`;
  if (!targets.has(key)) targets.set(key, { name: entry.name, image: entry.image, uses: new Set(), skills: [] });
  const target = targets.get(key);
  target.uses.add(use);
  return target;
}

function verifyCosts(rows, groups, levelField, coinField, totals, entry, use) {
  assert.ok(rows?.length, `${entry.name} 缺少正式服消耗表`);
  const levels = new Map();
  for (const row of rows) {
    const level = row[levelField];
    if (!level || level > 10) continue;
    const items = new Map(row.costItems.filter((item) => item.id && item.count > 0)
      .map((item) => [String(item.id), item.count]));
    if (row[coinField] > 0) items.set("202", row[coinField]);
    if (!items.size) continue;
    levels.set(level, items);
    totals.levels++;
    totals.items += items.size;
    for (const id of items.keys()) addUse(id, entry, use);
  }
  assert.equal(groups.length, levels.size, `${entry.name} ${use} 的阶段数`);
  for (const group of groups) {
    const items = new Map(group.items.map((i) => [i.id, i.count]));
    assert.equal(items.size, group.items.length, `${entry.name} 第 ${group.level} 阶有重复素材`);
    assert.deepEqual(items, levels.get(group.level), `${entry.name} ${use} ${group.level} 级素材或数量不符`);
  }
  assert.equal(new Set(groups.map((g) => g.level)).size, groups.length, `${entry.name} 有重复阶段`);
  return levels;
}

const elements = { Wind: "风", Rock: "岩", Electric: "雷", Grass: "草", Water: "水", Fire: "火", Ice: "冰" };
const skillTypes = ["普通攻击", "元素战技", "元素爆发"];
function verifyTalents(entry, variant, depot, variantName) {
  const skillIds = [depot.skills[0], depot.skills[1], depot.energySkill];
  assert.equal(variant.growthTalents?.length, skillIds.length, `${entry.name} 的战斗天赋数`);
  for (const [index, id] of skillIds.entries()) {
    const talent = variant.growthTalents[index];
    const skill = skills.get(id);
    assert.ok(skill, `正式服配置缺少技能 ${id}`);
    assert.equal(talent.name, chineseNames[skill.nameTextMapHash], `${entry.name} 的${skillTypes[index]}名称`);
    const costs = talentCosts.get(skill.proudSkillGroupId);
    const levels = verifyCosts(costs, talent.costs, "level", "coinCost", talentTotals, entry, "天赋升级");
    combatTalents++;
    const levelsByMaterial = new Map();
    for (const [level, items] of levels) {
      for (const mat of items.keys()) {
        if (materials.get(mat).typeText !== "角色培养素材") continue;
        if (!levelsByMaterial.has(mat)) levelsByMaterial.set(mat, []);
        levelsByMaterial.get(mat).push(level);
      }
    }
    for (const [mat, costsAt] of levelsByMaterial) {
      addUse(mat, entry, "天赋升级").skills.push({
        name: talent.name, type: skillTypes[index], variant: variantName, levels: costsAt.sort((a, b) => a - b),
      });
    }
  }
}

for (const entry of catalog.filter((e) => e.kind === "characters" || e.kind === "weapons")) {
  const detail = json(`app/data/details/${entry.kind}/${entry.id}.json`);
  const id = Number(entry.id), groups = detail.materials.filter((g) => g.type === "ascension");
  if (entry.kind === "weapons") {
    const weapon = weapons.get(id);
    assert.ok(weapon, `正式服配置缺少武器 ${id}`);
    if (weapon.awakenMaterial) {
      addUse(String(weapon.awakenMaterial), entry, "武器精炼");
      refinements++;
    }
    // Quest blade forms cannot consume enhancement items. Exaiphanes Blade grows by resonance.
    if (temporaryBladeForms[id] || id === 11521) {
      assert.equal(groups.length, 0, `${entry.name} 无普通突破消耗`);
      continue;
    }
    verifyCosts(weaponCosts.get(weapon.weaponPromoteId), groups, "promoteLevel", "coinCost", weaponTotals, entry, "等级突破");
    regularWeapons++;
  } else {
    const character = characters.get(id);
    assert.ok(character, `正式服配置缺少角色 ${id}`);
    // Manekins gain levels and talents through Miliastra progression.
    if (isManekin(id)) {
      assert.equal(groups.length, 0, `${entry.name} 无普通突破消耗`);
      continue;
    }
    verifyCosts(characterCosts.get(character.avatarPromoteId), groups, "promoteLevel", "scoinCost", charTotals, entry, "等级突破");
    regularCharacters++;
    if (character.candSkillDepotIds?.length > 1) {
      const variants = new Map(detail.variants.map((v) => [v.name, v]));
      let elementalDepots = 0;
      for (const depotId of character.candSkillDepotIds) {
        const depot = depots.get(depotId), element = depot.skillDepotAbilityGroup.split("_").at(-1);
        if (element === "Common") continue;
        const name = `旅行者 (${elements[element]}元素)`;
        assert.ok(variants.has(name), `${entry.name} 缺少 ${element} 元素`);
        verifyTalents(entry, variants.get(name), depot, name);
        elementalDepots++;
      }
      assert.equal(detail.variants.length, elementalDepots, `${entry.name} 的元素形态数`);
    } else {
      verifyTalents(entry, detail, depots.get(character.skillDepotId), "");
    }
  }
  for (const mat of ["202", ...xpItems[entry.kind]]) addUse(mat, entry, "等级提升");
}

const skillOrder = (a, b) => (a.variant + a.type + a.name).localeCompare(b.variant + b.type + b.name);
for (const [id, material] of materials) {
  const detail = json(`app/data/resources/materials/${id}.json`), targets = expected.get(id) || new Map();
  const links = new Map(detail.usedBy.map((use) => [`${use.kind}/${use.id}`, use]));
  assert.equal(links.size, detail.usedBy.length, `${material.name} 有重复用途`);
  assert.deepEqual(new Set(links.keys()), new Set(targets.keys()), `${material.name} 的使用角色或武器不符`);
  for (const [key, target] of targets) {
    const link = links.get(key), message = `${material.name} · ${key}`;
    assert.equal(link.name, target.name, message);
    assert.equal(link.image, target.image, message);
    assert.deepEqual([...link.uses].sort(), [...target.uses].sort(), message);
    assert.deepEqual([...(link.talentUses || [])].sort(skillOrder), target.skills.sort(skillOrder), message);
    targetCount++;
    if (material.subcategory === "周本材料") weeklySkills += target.skills.length;
    else specialSkills += target.skills.length;
  }
}
console.log(`PASS 正式服养成材料：${regularCharacters} 位常规角色 ${charTotals.levels} 阶突破（${charTotals.items} 项），` +
  `${combatTalents} 个天赋 ${talentTotals.levels} 级（${talentTotals.items} 项），${regularWeapons} 件常规武器 ${weaponTotals.levels} 阶突破（${weaponTotals.items} 项），` +
  `${refinements} 件专属精炼材料。检查 ${materials.size} 件素材、${targetCount} 条角色或武器用途、${weeklySkills} 条周本及 ${specialSkills} 条特殊材料天赋关联。`);

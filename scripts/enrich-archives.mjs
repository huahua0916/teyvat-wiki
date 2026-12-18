import db, { releaseSource } from "./lib/source-db.mjs";
import templates from "./data/enemy-templates-7.3.json" with { type: "json" };
import field from "./data/enemy-field-records-7.3.json" with { type: "json" };
import phaseMechanics from "./data/enemy-phase-mechanics-7.3.json" with { type: "json" };
import mechanicNotes from "./data/enemy-mechanic-notes-7.2.json" with { type: "json" };
import patrols from "./data/enemy-patrols.json" with { type: "json" };
import { patrolStops } from "./lib/enemy-patrols.mjs";
import { mapUrl } from "./lib/map-focus.mjs";
import { readFile, writeFile } from "node:fs/promises";
import { createLocationResolver } from "./lib/resource-locations.mjs";
import { weaponWishAcquisition } from "./lib/weapon-wishes.mjs";
import { temporaryBladeForms } from "./lib/weapon-archive.mjs";
import { showcaseBaseStats } from "../app/domain/showcase-score.ts";
const json = async (p) => JSON.parse(await readFile(p, "utf8"));
const save = (p, d) => writeFile(p, JSON.stringify(d));
db.setOptions({
  resultLanguage: "ChineseSimplified",
  queryLanguages: ["ChineseSimplified", "English"],
});
const all = (kind) =>
  db[kind]("names", { matchCategories: true, verboseCategories: true });
const catalog = await json("app/data/catalog.json"),
  resources = await json("app/data/resource-catalog.json");
const weaponSources = await json("scripts/data/weapon-acquisition-source.json");
const artifactSources = await json("scripts/data/artifact-acquisition-7.3.json");
const wishHistory = await json("scripts/data/weapon-wish-history.json");
const { entrance } = createLocationResolver(
  await json("scripts/data/map-labels.json"),
);
const domains = all("domains");
const artifactDomains = Map.groupBy(
  domains.filter(domain => domain.domainType === "UI_ABYSSUS_RELIC"),
  domain => domain.entranceId,
);
function artifactDomainMethods(setName) {
  const methods = [];
  for (const difficulties of artifactDomains.values()) {
    const levelsByRarity = new Map();
    const levels = difficulties.toSorted((a, b) => a.recommendedLevel - b.recommendedLevel);
    for (const [index, level] of levels.entries()) {
      for (const reward of level.rewardPreview.filter(item => item.name === setName)) {
        if (!levelsByRarity.has(reward.rarity)) levelsByRarity.set(reward.rarity, []);
        levelsByRarity.get(reward.rarity).push(index);
      }
    }
    if (!levelsByRarity.size) continue;
    const label = index => levels[index].name.split(" ").at(-1);
    const ranges = Array.from(levelsByRarity).sort(([a], [b]) => a - b).map(([rarity, indices]) => {
      const first = indices[0], last = indices.at(-1);
      const range = indices.length > 1 && last - first + 1 === indices.length
        ? `${label(first)}–${label(last)}` : indices.map(label).join("、");
      return `${rarity}星（${range}）`;
    });
    const { entranceName, regionName } = levels[0];
    methods.push({
      title: entranceName,
      description: `${regionName} · 圣遗物秘境 · ${ranges.join("、")}`,
      url: entrance(entranceName)?.url,
      source: levels[0].version === "7.3" ? releaseSource : sourceUrl,
    });
  }
  return methods;
}
const enemies = await Promise.all(
  resources.entries
    .filter((e) => e.kind === "enemies")
    .map((e) => json(`app/data/resources/enemies/${e.id}.json`)),
);
const sourceUrl = "https://github.com/theBowja/genshin-db";
let weaponCount = 0,
  artifactCount = 0;
const showcaseBases = {};
for (const entry of catalog.entries) {
  const path = `app/data/details/${entry.kind}/${entry.id}.json`,
    d = await json(path);
  if (entry.kind === "characters") showcaseBases[entry.id] = showcaseBaseStats(d.stats);
  delete entry.status;
  delete d.status;
  if (
    entry.kind === "characters" &&
    !d.sections.length &&
    !d.variants?.some((v) => v.sections.length)
  )
    entry.status = d.status = "资料待补充";
  if (entry.kind === "weapons") {
    const record = weaponSources[entry.id];
    const wishes = weaponWishAcquisition(entry, wishHistory);
    const methods = (record?.methods || []).map((method) => ({
      description: "",
      source: `https://wiki.biligame.com/ys/index.php?oldid=${record.revision}`,
      ...method,
    }));
    d.acquisition = [...wishes, ...methods];
    if (temporaryBladeForms[entry.id]) entry.status = d.status = temporaryBladeForms[entry.id];
    if (d.acquisition.length) weaponCount++;
  }
  if (entry.kind === "artifacts") {
    d.acquisition = artifactDomainMethods(entry.name);
    for (const { sets, ...method } of artifactSources) {
      if (!sets.includes(Number(entry.id))) continue;
      d.acquisition.push(method);
    }
    for (const enemy of enemies) {
      // 啮冰与吞雷共享同一次首领奖励，使用啮冰的图鉴链接展示共同奖励。
      if (enemy.id === "26050801" || !enemy.drops?.some(
        drop => drop.kind === "artifacts" && drop.id === entry.id,
      )) continue;
      const sharedVishapReward = enemy.id === "26050701";
      d.acquisition.push({
        title: sharedVishapReward ? "深海龙蜥之群" : enemy.name,
        description: sharedVishapReward ? "首领 · 啮冰与吞雷共用一次讨伐奖励" : `${enemy.tier} · 掉落预览`,
        url: `/enemies/${enemy.id}#drops`,
        image: enemy.image,
      });
    }
    if (d.acquisition.length) artifactCount++;
    const effect = d.sections.find(section => section.title === "套装效果")?.blocks[0]?.description || "";
    const tags = [
      ["元素充能效率", "元素充能"],
      ["元素精通", "元素精通"],
      ["攻击力", "攻击力"],
      ["生命值", "生命值"],
      ["防御力", "防御力"],
      ["受到的治疗效果", "受治疗加成"],
      ["造成的治疗效果", "治疗加成"],
      ["治疗加成", "治疗加成"],
      ["暴击率", "暴击率"],
      ...["冰", "火", "水", "雷", "草", "风", "岩"].flatMap(element => [
        [`${element}元素伤害加成`, `${element}伤`],
        [`${element}元素抗性`, `${element}元素抗性`],
        [`${element}元素附着效果的持续时间减少`, `${element}附着时间缩短`],
      ]),
      ["所有元素抗性", "全元素抗性"],
      ["普通攻击与重击造成的伤害", "普攻与重击增伤"],
      ["元素战技造成的伤害", "战技增伤"],
      ["元素爆发造成的伤害", "爆发增伤"],
      ["下落攻击造成的伤害", "下落攻击增伤"],
      ["触发「夜魂迸发」时，装备者恢复", "夜魂迸发回能"],
      ["处于夜魂加持状态，并且在场上时，造成的伤害提高", "夜魂加持前台增伤"],
      ["物理伤害", "物伤"],
      ["护盾强效", "护盾强效"],
    ]
      .filter(([key]) => effect.includes(key))
      .map(([, label]) => label);
    entry.secondary = d.secondary = tags.slice(0, 2).join(" · ") || "套装效果";
  }
  await save(path, d);
}
await save("app/data/catalog.json", catalog);
await save("app/data/showcase-base-stats.json", showcaseBases);
let recipes = 0;
const recipeSource = await json("scripts/data/material-recipes-7.3.json");
const recipesByResult = Map.groupBy(recipeSource.recipes, (r) => String(r.resultId));
const materialEntries = new Map(resources.entries.filter((e) => e.kind === "materials").map((e) => [e.id, e]));
for (const entry of resources.entries.filter((e) => e.kind === "materials")) {
  const path = `app/data/resources/materials/${entry.id}.json`,
    d = await json(path);
  d.recipes = (recipesByResult.get(entry.id) || []).map((r) => ({
    id: String(r.id),
    ...(r.type === "RECIPE_TYPE_CONVERT" && { method: "转化" }),
    ...(r.type === "RECIPE_TYPE_COMBINE_HOMEWORLD" && { method: "尘歌壶制作" }),
    count: r.resultCount,
    mora: r.mora,
    rank: r.rank,
    items: r.items.map((ingredient) => {
      const id = String(ingredient.id);
      const m = materialEntries.get(id);
      if (m) return { id, name: m.name, image: m.image, count: ingredient.count };
      const name = recipeSource.unlistedIngredients[id];
      if (!name) throw new Error(`Missing ingredient ${id} in material recipe ${r.id}`);
      return { id, name, count: ingredient.count };
    }),
  }));
  if (d.recipes.length) recipes++;
  await save(path, d);
}
const kqm =
  "https://library.keqingmains.com/resources/compendiums/enemy-resistances";
const base = (physical = 10) => ({
  物理: physical,
  火: 10,
  水: 10,
  雷: 10,
  冰: 10,
  风: 10,
  岩: 10,
  草: 10,
});
let combatCount = 0;

// World Level table (Adventure Rank) and the separate Andrius encounter table.
// https://genshin-impact.fandom.com/wiki/Adventure_Rank#World_Level_and_Ascension
// https://genshin-impact.fandom.com/wiki/Lupus_Boreas
const fieldUpperLevels = [36, 39, 40, 51, 62, 73, 84, 92, 98, 103];
const worldBossLevels = [36, 37, 41, 50, 62, 72, 83, 91, 93, 103];
const wolfLevels = [null, 39, 42, 51, 63, 73, 84, 92, 94, 104];
const singleMechanics = new Map();
for (const group of mechanicNotes.groups) {
  for (const [id, revision] of Object.entries(group.enemies)) {
    if (singleMechanics.has(id)) throw new Error("Duplicate enemy mechanic for " + id);
    singleMechanics.set(id, { group, revision });
  }
}
for (const enemy of enemies) {
  let states = [],
    notes = [],
    source = kqm;
  const ruins = { 遗迹守卫: 70, 遗迹重机: 70, 遗迹猎者: 50 };
  if (enemy.name in ruins) {
    states = [{ name: "通常状态", resistances: base(ruins[enemy.name]) }];
    if (enemy.name === "遗迹守卫") {
      source =
        "https://library.keqingmains.com/enemy-data/automatons/ruin-guard";
    }
  }
  const slime = enemy.name.match(/^(?:大型)?([火水雷冰风岩草])史莱姆$/);
  if (slime || enemy.name === "变异雷史莱姆") {
    const element = slime?.[1] || "雷";
    states = [
      { name: "通常状态", resistances: { ...base(), [element]: "免疫" } },
    ];
    source = "https://library.keqingmains.com/enemy-data/elementals/slime";
  }
  if (/^无相之[火水雷冰风岩草]$/.test(enemy.name)) {
    const element = enemy.name.slice(-1);
    states = [
      { name: "核心暴露时", resistances: { ...base(), [element]: "免疫" } },
    ];
  }
  if (enemy.name === "恒常机关阵列") {
    states = [
      { name: "通常状态", resistances: base(70) },
      {
        name: "瘫痪状态",
        resistances: Object.fromEntries(
          Object.entries(base(70)).map(([k, v]) => [k, v - 50]),
        ),
      },
    ];
    notes = ["瘫痪时所有抗性降低50个百分点。"];
  }
  if (enemy.id === "29020101") {
    states = [{ name: "通常状态", resistances: { ...base(), 冰: "免疫", 风: "免疫" } }];
    source = "https://library.keqingmains.com/enemy-data/bosses/weekly-bosses/andrius-boreas";
  }
  const whopperElement = {
    冰霜骗骗花: "冰",
    炽热骗骗花: "火",
    电气骗骗花: "雷",
  }[enemy.name];
  const whopper = whopperElement ? [enemy.name, whopperElement] : null;
  if (whopper) {
    const r = Object.fromEntries(Object.keys(base()).map((k) => [k, 35]));
    r[whopper[1]] = 75;
    states = [
      { name: "通常状态", resistances: r },
      {
        name: "瘫痪状态",
        resistances: Object.fromEntries(
          Object.entries(r).map(([k, v]) => [k, v - 25]),
        ),
      },
    ];
  }
  const record = field.records[enemy.id];
  const template = templates.records[enemy.id];
  if (!template) throw new Error("Missing enemy combat template " + enemy.id);
  if (record?.states) {
    states = record.states;
    source = field.wiki + record.revision;
  } else if (!states.length) {
    states = [{ name: "基础抗性", resistances: template.resistances }];
    source = templates.source;
  }
  if (record?.combatNotes) notes.push(...record.combatNotes);
  const single = singleMechanics.get(enemy.id);
  if (single) {
    if (states.length !== 1) throw new Error("Single-state mechanic on selectable enemy " + enemy.name);
    notes = [single.group.note];
  }
  const mechanics = phaseMechanics[enemy.id];
  if (mechanics) {
    states = states.map(state => {
      const description = mechanics.descriptions[state.name];
      if (!description) throw new Error(`Missing combat description for ${enemy.name} / ${state.name}`);
      return { ...state, description };
    });
  }
  enemy.combat = { states, notes, source,
    sourceNote: source === templates.source ? "7.3 敌人模板基础抗性。" : "对应所列战斗状态。" };
  const sources = new Set([source]);
  if (single) {
    sources.add(field.wiki + single.revision);
    if (single.group.textMapHashes?.length) sources.add(mechanicNotes.textMapSource);
    for (const reference of single.group.references || []) sources.add(reference);
  }
  if (record?.combatNotes || record?.phaseActorId) {
    sources.add(field.wiki + record.revision);
    sources.add(templates.source);
  }
  if (mechanics) {
    sources.add(field.wiki + mechanics.revision);
    for (const reference of mechanics.references || []) sources.add(reference);
  }
  if (sources.size > 1) enemy.combat.sources = [...sources];
  const attributesAt = (level, attributes = template.attributes) => Object.fromEntries(Object.entries(attributes).map(([key, [base, curve]]) => {
    const value = base * templates.curves[curve][level - 1];
    if (!Number.isFinite(value)) throw new Error("Invalid stat for " + enemy.name + " at level " + level);
    return [key, Math.round(value)];
  }));
  enemy.stats = enemy.stats.map(({ level }) => ({ level, ...attributesAt(level) }));
  if (template.trounce) {
    enemy.domainStats = template.trounce.levels.map((level, index) => ({
      difficulty: index + 1, level,
      forms: template.trounce.forms.map(form => ({ name: form.name, ...attributesAt(level, form.attributes) })),
    }));
  } else {
    delete enemy.domainStats;
  }
  const levels = enemy.id === "29020101" ? wolfLevels : {
    普通: fieldUpperLevels, 精英: fieldUpperLevels, 首领: worldBossLevels,
  }[enemy.tier];
  if (levels) {
    enemy.overworldStats = levels.flatMap((level, world) => {
      if (level === null) return [];
      return [{ world, level, ...attributesAt(level) }];
    });
  } else {
    delete enemy.overworldStats;
  }
  delete enemy.patrolRoutes;
  delete enemy.fieldMap;
  if (record?.fieldMap) {
    const { image, region, areaId, stops } = record.fieldMap;
    const mapId = 2;
    const route = stops.map(({ id, center }) => ({ id, url: mapUrl({ mapId, center, zoom: 1 }) }));
    enemy.fieldMap = { image, target: { mapId, areaId, region, pointCount: route.length, url: route[0].url } };
    enemy.patrolRoutes = { [mapId + "/" + areaId]: route };
  } else if (enemy.location && !enemy.location.routes.length && ["普通", "精英"].includes(enemy.tier)) {
    const labelId = enemy.location.labelId;
    const routes = {};
    for (const { mapId, areaId, pointId } of enemy.location.focusTargets) {
      const region = mapId + "/" + areaId;
      const stops = record?.pointIds
        ? patrolStops(patrols.encounterPoints.filter(p => p.mapId === mapId && p.area_id === areaId &&
            record.pointIds.includes(p.id) && !record.oncePoints?.includes(p.id)), pointId)
        : patrols.groups[labelId + "/" + region];
      if (stops?.length) routes[region] = stops.map(({ id, center }) => ({ id, url: mapUrl({ mapId, labelId, center, zoom: 1 }) }));
    }
    if (Object.keys(routes).length) enemy.patrolRoutes = routes;
  }
  combatCount++;
  await save(`app/data/resources/enemies/${enemy.id}.json`, enemy);
}
console.log({ weaponCount, artifactCount, recipes, combatCount });

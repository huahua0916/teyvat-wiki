import db, { releaseSource } from "./lib/source-db.mjs";
import {
  cleanDescription,
  descriptionTerms,
} from "./lib/description-terms.mjs";
import { artifactParts, entryImageSlot, resolveImage } from "./lib/images.mjs";
import { applyCharacterEnhancement } from "./lib/character-enhancements.mjs";
import { applyCharacterHexereiTalent } from "./lib/character-hexerei-talents.mjs";
import { applyCharacterArchiveSupplement, isManekin } from "./lib/character-archive-supplement.mjs";
import { attributes } from "./lib/talent-attributes.mjs";
import { orderCharacterTalents } from "./lib/character-talent-order.mjs";
import { applyWeaponArchive, statPercent } from "./lib/weapon-archive.mjs";
import weaponSources from "./data/weapon-acquisition-source.json" with { type: "json" };
import artifactRarityExceptions from "./data/artifact-rarity-exceptions.json" with { type: "json" };
import { readFile, writeFile, mkdir, rename, rm } from "node:fs/promises";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { version } = require("genshin-db/package.json");
db.setOptions({
  resultLanguage: "ChineseSimplified",
  queryLanguages: ["ChineseSimplified", "English"],
  matchNames: true,
});
const clean = cleanDescription;
const imageCache = await readFile("public/data/image-cache.json", "utf8")
  .then(JSON.parse)
  .catch(() => ({}));
const parts = artifactParts;
const image = (images, slot = "icon") => resolveImage(images, slot, imageCache);
const entries = [],
  warnings = [];
const materialMap = new Map(
  db
    .materials("names", { matchCategories: true, verboseCategories: true })
    .map((m) => [m.id, m]),
);
const materialGroups = (costs, prefix = "突破") =>
  Object.entries(costs || {})
    .map(([key, items]) => ({
      type: prefix === "突破" ? "ascension" : "talent",
      level: Number(key.replace(/\D/g, "")),
      complete:
        items.length > 0 &&
        items.every((m) => Number.isFinite(m.count) && m.count >= 0),
      label: `${prefix} ${key.replace(/\D/g, "")}${prefix === "突破" ? " 阶" : " 级"}`,
      items: items
        .filter((m) => Number.isFinite(m.count) && m.count > 0)
        .map((m) => ({
          id: String(m.id),
          name: m.name,
          count: m.count,
          image: image(materialMap.get(m.id)?.images),
        })),
    }))
    .filter((group) => group.items.length);
const formatStat = (value, type) =>
  type &&
  ![
    "FIGHT_PROP_ELEMENT_MASTERY",
    "FIGHT_PROP_BASE_ATTACK",
    "FIGHT_PROP_BASE_HP",
    "FIGHT_PROP_BASE_DEFENSE",
  ].includes(type)
    ? statPercent(value)
    : String(Math.round(value));
function statRows(x, kind) {
  if (!x.stats) return [];
  const maxLevel = kind === "weapons" && x.rarity <= 2 ? 70 : 90;
  const rows = [
    [1, 0],
    [20, 0],
    [20, 1],
    [40, 1],
    [40, 2],
    [50, 2],
    [50, 3],
    [60, 3],
    [60, 4],
    [70, 4],
    [70, 5],
    [80, 5],
    [80, 6],
    [90, 6],
  ].filter(([lv, asc]) => lv <= maxLevel && (maxLevel > 70 || asc <= 4));
  return rows.map(([lv, asc]) => {
    const s = x.stats(lv, asc);
    const values =
      kind === "characters"
        ? [
            { label: "基础生命值", value: formatStat(s.hp) },
            { label: "基础攻击力", value: formatStat(s.attack) },
            { label: "基础防御力", value: formatStat(s.defense) },
          ]
        : [{ label: "基础攻击力", value: formatStat(s.attack) }];
    const label = x.substatText || x.mainStatText;
    if (label)
      values.push({
        label,
        value: formatStat(
          kind === "characters" && x.substatType === "FIGHT_PROP_CHARGE_EFFICIENCY"
            ? 1 + s.specialized
            : s.specialized,
          x.substatType || x.mainStatType,
        ),
      });
    return { label: `Lv.${lv} · 突破 ${asc} 阶`, values };
  });
}
const staging = "work/data-staging";
await rm(staging, { recursive: true, force: true });
for (const kind of ["characters", "weapons", "artifacts"]) {
  await mkdir(`${staging}/${kind}`, { recursive: true });
  const list = db[kind]("names", {
    matchCategories: true,
    verboseCategories: true,
  });
  for (const x of list) {
    const entry = {
      id: String(x.id),
      kind,
      name: x.name,
      releaseVersion: x.version || "",
      rarity: x.rarity || Math.max(...x.rarityList),
      element: x.elementText || "",
      weaponType: x.weaponText || "",
      secondary: x.mainStatText || "",
      description: clean(x.description || x.effect2Pc || x.effect1Pc),
      image: image(x.images, entryImageSlot(x, kind)),
      tags: [
        x.name,
        x.title,
        x.region,
        x.elementText,
        x.weaponText,
        x.mainStatText,
      ].filter(Boolean),
    };
    if (
      Object.values(x.costs || {}).some((items) =>
        items.some((m) => !Number.isFinite(m.count)),
      )
    )
      warnings.push(`${kind}/${x.id}: 来源缺少材料数量，已省略不完整材料`);
    const detail = {
      ...entry,
      subtitle: x.title || x.effectName || "时光中的遗物",
      info: [],
      stats: statRows(x, kind),
      sections: [],
      materials: materialGroups(x.costs),
    };
    const info = (label, value) => {
      if (value) detail.info.push({ label, value: String(value) });
    };
    info("登场版本", x.version);
    info(
      "稀有度",
      kind === "artifacts"
        ? x.rarityList.map((n) => `${n} 星`).join(" / ")
        : `${x.rarity} 星`,
    );
    if (kind === "characters") {
      info("元素", x.elementText);
      info("武器", x.weaponText);
      info("地区", x.region);
      info("所属", x.affiliation);
      info("生日", x.birthday);
      info("命之座", x.constellation);
      info("中文声优", x.cv?.chinese);
      const traveler = ["空", "荧"].includes(x.name);
      if (x.id === 10000149) entry.tags.push("冰之女皇", "至冬女皇");
      if (traveler) entry.tags.push("旅行者", "主角");
      const names = traveler
        ? db
            .talents("names", {
              matchCategories: true,
              verboseCategories: true,
            })
            .filter((t) => t.name.startsWith("旅行者 ("))
            .map((t) => t.name)
        : [x.name];
      const variants = names.map((name) => {
        const talents = db.talents(name, { matchCategories: false });
        const cons = db.constellations(name, { matchCategories: false });
        const sections = [];
        const blocks = Object.entries(talents || {})
          .filter(([key, v]) => /^(combat|passive)/.test(key) && v?.name)
          .map(([key, v]) => ({
            title: v.name,
            // Some special movement skills have no icon in the source.
            // Keep their existing numbered heading instead of a broken image.
            image: image(talents.images, key) || undefined,
            description: clean(v.descriptionRaw || v.description),
            descriptionTerms: descriptionTerms(
              v.descriptionRaw || v.description,
            ),
            attributes: attributes(v.attributes),
          }));
        if (blocks.length) sections.push({ title: "天赋与技能", blocks });
        else if (!isManekin(x.id)) warnings.push(`${kind}/${x.id}: 缺少天赋`);
        const constellationBlocks = Object.entries(cons || {})
          .filter(([key]) => /^c\d+$/.test(key))
          .map(([key, v]) => ({
            title: `${key.slice(1)} 命 · ${v.name}`,
            image: image(cons.images, key),
            description: clean(v.descriptionRaw || v.description),
            descriptionTerms: descriptionTerms(
              v.descriptionRaw || v.description,
            ),
          }));
        if (constellationBlocks.length)
          sections.push({ title: "命之座", blocks: constellationBlocks });
        else if (!isManekin(x.id)) warnings.push(`${kind}/${x.id}: 缺少命之座`);
        return {
          name,
          sections,
          growthTalents: ["combat1", "combat2", "combat3"]
            .filter((key) => talents?.[key])
            .map((key) => ({
              name: talents[key].name,
              costs: materialGroups(
                // Geo and Anemo travelers share normal-attack proud-skill groups 730/731.
                // Their skills/bursts use different regional material schedules.
                name === "旅行者 (岩元素)" && key === "combat1"
                  ? db.talents("旅行者 (风元素)", { matchCategories: false })
                      .costs
                  : talents.costs,
                "单个天赋升级至",
              ),
            })),
          materials: materialGroups(talents?.costs, "单个天赋升级至"),
        };
      });
      if (traveler) {
        detail.variants = variants;
        entry.variantElements = variants
          .map((variant) => variant.name.match(/([风岩雷草水火冰])元素/)?.[1])
          .filter(Boolean);
      }
      else if (variants[0]) {
        detail.growthTalents = variants[0].growthTalents;
        detail.sections.push(...variants[0].sections);
        detail.materials.push(...variants[0].materials);
      }
    }
    if (kind === "weapons") {
      detail.subtitle = x.effectName || "";
      info("武器类型", x.weaponText);
      info("副属性", x.mainStatText);
      const blocks = [1, 2, 3, 4, 5]
        .filter((n) => x[`r${n}`]?.description)
        .map((n) => ({
          title: `精炼 ${n} 阶 · ${x.effectName}`,
          description: clean(x[`r${n}`].description),
          descriptionTerms: descriptionTerms(x.effectTemplateRaw),
        }));
      detail.sections.push({
        title: "武器效果",
        blocks: blocks.length
          ? blocks
          : [{ title: "基础武器", description: "该武器没有精炼特效。" }],
      });
      if (x.story)
        detail.sections.push({
          title: "武器故事",
          blocks: [{ title: x.name, description: clean(x.story) }],
        });
      const refinementMaterialId = weaponSources[entry.id]?.refinementMaterialId;
      if (refinementMaterialId) {
        const material = materialMap.get(Number(refinementMaterialId));
        detail.refinementMaterial = {
          id: refinementMaterialId, name: material.name,
        };
      }
      applyWeaponArchive(detail);
    }
    if (kind === "artifacts") {
      for (const item of artifactRarityExceptions.filter((item) => item.id === entry.id)) {
        info("特殊星级", `${item.rarity} 星 · ${item.slot}「${item.piece}」（一次性赠礼）`);
      }
      detail.sections.push({
        title: "套装效果",
        blocks: [1, 2, 4]
          .filter((n) => x[`effect${n}Pc`])
          .map((n) => ({
            title: `${n} 件套`,
            description: clean(x[`effect${n}Pc`]),
          })),
      });
      detail.sections.push({
        title: "套装部件",
        blocks: parts
          .filter((p) => x[p])
          .map((p) => ({
            title: `${x[p].relicText} · ${x[p].name}`,
            description: clean(x[p].description),
            image: image(x.images, p),
          })),
      });
    }
    if (kind === "characters") {
      applyCharacterEnhancement(detail);
      applyCharacterHexereiTalent(detail);
      applyCharacterArchiveSupplement(detail, entry);
      orderCharacterTalents(detail);
    }
    if (!entry.image) warnings.push(`${kind}/${x.id}: 缺少图片引用`);
    await writeFile(
      `${staging}/${kind}/${entry.id}.json`,
      JSON.stringify(detail),
    );
    entries.push(entry);
  }
}
entries.sort((a, b) => Number(b.id) - Number(a.id));
const previous = await readFile("app/data/catalog.json", "utf8")
  .then(JSON.parse)
  .catch(() => null);
const before = new Map(
  (previous?.entries || []).map((e) => [`${e.kind}/${e.id}`, e]),
);
const after = new Map(entries.map((e) => [`${e.kind}/${e.id}`, e]));
const report = {
  added: [...after.keys()].filter((k) => !before.has(k)),
  removed: [...before.keys()].filter((k) => !after.has(k)),
  changedDetails: [],
  warnings,
};
for (const key of after.keys()) {
  const old = await readFile(`app/data/details/${key}.json`, "utf8").catch(
    () => "",
  );
  const next = await readFile(`${staging}/${key}.json`, "utf8");
  if (old && old !== next) report.changedDetails.push(key);
}
const meta = {
  source: "https://github.com/theBowja/genshin-db",
  sourceVersion: version,
  supplement: releaseSource,
  importedAt: new Date().toISOString(),
  coverage: "含 7.3 版本补充数据",
  counts: Object.fromEntries(
    ["characters", "weapons", "artifacts"].map((k) => [
      k,
      entries.filter((e) => e.kind === k).length,
    ]),
  ),
};
await mkdir("app/data", { recursive: true });
await mkdir("public", { recursive: true });
await rm("app/data/details", { recursive: true, force: true });
await rename(staging, "app/data/details");
await mkdir("public/data", { recursive: true });
await writeFile("app/data/catalog.json", JSON.stringify({ meta, entries }));
await writeFile(
  "public/data/sync-report.json",
  JSON.stringify(report, null, 2),
);
console.log(
  JSON.stringify(
    {
      ...meta,
      added: report.added.length,
      changed: report.changedDetails.length,
      warnings,
    },
    null,
    2,
  ),
);

const experience = JSON.parse(
  await readFile("scripts/data/progression-exp.json", "utf8"),
);
await writeFile(
  "app/data/progression.json",
  JSON.stringify({
    ...experience,
    materials: Object.fromEntries(
      [202, 104001, 104002, 104003, 104011, 104012, 104013].map((id) => {
        const m = materialMap.get(id);
        return [
          String(id),
          { id: String(id), name: m.name, image: image(m.images), count: 0 },
        ];
      }),
    ),
  }),
);

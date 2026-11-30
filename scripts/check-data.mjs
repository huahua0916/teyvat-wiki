import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import db from "./lib/source-db.mjs";
import { cleanDescription } from "./lib/description-terms.mjs";
import { artifactParts, resolveImage } from "./lib/images.mjs";
import rarityExceptions from "./data/artifact-rarity-exceptions.json" with { type: "json" };
const json = async (p) => JSON.parse(await readFile(p, "utf8"));
const { entries, meta } = await json("app/data/catalog.json");
const ids = new Set();
for (const kind of ["characters", "weapons", "artifacts"]) {
  const count = entries.filter((e) => e.kind === kind).length;
  assert.equal(
    count,
    db[kind]("names", { matchCategories: true }).length,
    `${kind}: source count`,
  );
  assert.equal(
    (await readdir(`app/data/details/${kind}`)).length,
    count,
    `${kind}: stale/missing files`,
  );
  assert.equal(meta.counts[kind], count);
}
for (const e of entries) {
  const key = `${e.kind}/${e.id}`;
  assert(!ids.has(key), `duplicate ID ${key}`);
  ids.add(key);
  const d = await json(`app/data/details/${key}.json`);
  assert.equal(d.name, e.name);
  assert.equal(d.id, e.id);
  assert.equal(d.kind, e.kind);
  assert(
    e.name && e.image && Number.isInteger(e.rarity),
    `incomplete entry ${key}`,
  );
  for (const row of d.stats)
    for (const stat of row.values)
      assert(
        !/NaN|undefined|Infinity/.test(stat.value),
        `${key}: invalid stat`,
      );
  for (const section of [
    ...d.sections,
    ...(d.variants || []).flatMap((v) => v.sections),
  ]) {
    assert(section.blocks.length > 0, `${key}: empty section`);
    for (const block of section.blocks)
      for (const attr of block.attributes || []) {
        assert(attr.values.length > 0);
        for (const value of attr.values)
          assert(
            !/\{param|NaN|undefined/.test(value),
            `${key}: unresolved talent`,
          );
      }
  }
  for (const group of [
    ...d.materials,
    ...(d.variants || []).flatMap((v) => v.materials),
  ])
    for (const material of group.items)
      assert(material.name && material.count > 0, `${key}: invalid material`);
}
const kazuha = await json("app/data/details/characters/10000047.json");
assert.equal(
  kazuha.stats.at(-1).values.find((v) => v.label === "基础生命值").value,
  "13348",
);
assert.equal(
  kazuha.stats.at(-1).values.find((v) => v.label === "元素精通").value,
  "115",
);
assert.notEqual(
  kazuha.stats[1].values[0].value,
  kazuha.stats[2].values[0].value,
  "ascension changes stats at same level",
);
const skill = kazuha.sections[0].blocks.find((b) => b.title === "千早振");
assert.equal(skill.attributes[0].values[0], "192%");
assert.equal(skill.attributes[0].values[9], "346%");
assert.equal(skill.attributes[1].values[0], "6.0秒");
const mist = await json("app/data/details/weapons/11509.json");
assert.equal(
  mist.stats.at(-1).values.find((v) => v.label === "暴击伤害").value,
  "44.1%",
);
assert.equal(mist.sections[0].blocks.length, 5);
assert(mist.sections[0].blocks[4].description.includes("24%"));
const traveler = await json("app/data/details/characters/10000005.json");
assert(traveler.variants.length >= 6);
assert(traveler.variants.every((v) => v.sections.length === 2));
const imageCache = await json("public/data/image-cache.json");
const artifactEntries = new Map(entries.filter((e) => e.kind === "artifacts").map((e) => [e.id, e]));
const artifactSets = db.artifacts("names", {
  matchCategories: true, verboseCategories: true, resultLanguage: "ChineseSimplified",
});
for (const set of artifactSets) {
  const id = String(set.id);
  const entry = artifactEntries.get(id);
  const detail = await json(`app/data/details/artifacts/${id}.json`);
  const info = (label) => detail.info.filter((item) => item.label === label).map((item) => item.value);
  const parts = artifactParts.filter((part) => set[part]);
  const cover = resolveImage(set.images, parts[0], imageCache);
  for (const view of [entry, detail]) {
    assert.equal(view.name, set.name, id);
    assert.equal(view.rarity, Math.max(...set.rarityList), set.name);
    assert.equal(view.releaseVersion, set.version, set.name);
    assert.equal(view.image, cover, set.name);
  }
  assert.deepEqual(info("登场版本"), [set.version], set.name);
  assert.deepEqual(info("稀有度"), [set.rarityList.map(n => `${n} 星`).join(" / ")], set.name);
  const effects = detail.sections.find((s) => s.title === "套装效果").blocks;
  const sourceEffects = [1, 2, 4].filter(n => set[`effect${n}Pc`]);
  assert.deepEqual(effects.map(b => [b.title, b.description]),
    sourceEffects.map(n => [`${n} 件套`, cleanDescription(set[`effect${n}Pc`])]), set.name);
  const pieces = detail.sections.find((s) => s.title === "套装部件").blocks;
  assert.deepEqual(pieces.map(b => [b.title, b.description, b.image]), parts.map(p => [
    `${set[p].relicText} · ${set[p].name}`,
    cleanDescription(set[p].description), resolveImage(set.images, p, imageCache),
  ]), set.name);
  const special = rarityExceptions.filter(item => item.id === id);
  for (const item of special) {
    assert.ok(pieces.some(b => b.title === `${item.slot} · ${item.piece}`), set.name);
    assert.ok(!set.rarityList.includes(item.rarity), set.name);
  }
  assert.deepEqual(info("特殊星级"),
    special.map(item => `${item.rarity} 星 · ${item.slot}「${item.piece}」（一次性赠礼）`), set.name);
}
console.log(
  `PASS: ${entries.length} entries, source counts, unique IDs, stat formatting, talent parameters, traveler variants, material integrity and ${artifactSets.length} complete artifact sets.`,
);

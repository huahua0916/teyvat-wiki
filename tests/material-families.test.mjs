import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isGradedMaterialFamily, materialExperience, materialGradeLabels } from "../app/utils/graded-materials.ts";
import {
  buildMaterialFamilies,
  classifyMaterial,
} from "../scripts/lib/material-families.mjs";
const catalog = JSON.parse(
  readFileSync(
    new URL("../app/data/resource-catalog.json", import.meta.url),
    "utf8",
  ),
);
const families = catalog.materialFamilies;
const family = (id) => families.find((f) => f.members.some((m) => m.id === id));

test("each original material belongs to exactly one searchable, classified family", () => {
  const entries = catalog.entries.filter((e) => e.kind === "materials");
  const members = families.flatMap((f) => f.members);
  assert.equal(members.length, entries.length);
  assert.equal(new Set(members.map((m) => m.id)).size, entries.length);
  for (const e of entries) {
    const f = family(e.id);
    assert(f);
    assert(f.tags.includes(e.name));
    assert.deepEqual(
      f.members.find((m) => m.id === e.id),
      {
        id: e.id,
        name: e.name,
        rarity: e.rarity,
        image: e.image,
        imageUnavailable: e.imageUnavailable,
      },
    );
  }
  for (const f of families)
    assert(
      catalog.materialTaxonomy
        .find((t) => t.name === f.category)
        ?.children.includes(f.subcategory),
    );
});

test("enemy drops, talent books, gems and XP items group across grades", () => {
  for (const ids of [
    ["112038", "112039", "112040"],
    ["112002", "112003", "112004"],
    ["104313", "104314", "104315"],
    ["104141", "104142", "104143", "104144"],
    ["104001", "104002", "104003"],
    ["104011", "104012", "104013"],
  ]) {
    assert.deepEqual(
      family(ids[0]).members.map((m) => m.id),
      ids,
    );
  }
});

test("different fish, woods and plants stay independent", () => {
  for (const [a, b] of [
    ["131000", "131001"],
    ["101301", "101308"],
    ["100031", "100034"],
  ]) {
    assert.notEqual(family(a).id, family(b).id);
    assert.equal(family(a).members.length, 1);
    assert.equal(family(b).members.length, 1);
  }
  assert.equal(family("113003").subcategory, "周本材料");
  assert.equal(family("100031").subcategory, "璃月");
});

test("XP families retain their full grade names and each item's distinct effect and lore", () => {
  for (const [firstId, label, unit, amounts] of [
    ["104001", "角色经验", "每本提供", [1000, 5000, 20000]],
    ["104011", "武器经验", "每块提供", [400, 2000, 10000]],
  ]) {
    const group = family(firstId);
    assert(isGradedMaterialFamily(group));
    assert.deepEqual(materialGradeLabels(group), group.members.map(m => m.name));
    for (const [i, member] of group.members.entries()) {
      const url = new URL(`../app/data/resources/materials/${member.id}.json`, import.meta.url);
      const detail = JSON.parse(readFileSync(url, "utf8"));
      assert.deepEqual(materialExperience(detail), {
        label, unit, amount: amounts[i], description: detail.description.split("\n").slice(1).join("\n"),
      });
    }
  }
});

test("weapon ascension pickers use the four distinct material names in source order", () => {
  for (const f of families.filter(f => f.subcategory === "武器突破")) {
    assert(isGradedMaterialFamily(f));
    const labels = materialGradeLabels(f);
    assert.equal(new Set(labels).size, 4);
    assert(f.members.every((m, i) => labels[i] && m.name.endsWith(labels[i])));
  }
  assert.deepEqual(materialGradeLabels(family("114004")), ["破瓦", "残垣", "断片", "碎梦"]);
  assert.deepEqual(materialGradeLabels(family("114033")), ["恶尉", "虎啮", "一角", "鬼人"]);
  assert.deepEqual(materialGradeLabels(family("114021")), ["一粒", "一片", "一角", "一块"]);
});

test("weekly materials group only by their shared boss and remain individually addressable", () => {
  const weekly = families.filter((f) => f.grouping === "weekly-boss");
  const materials = catalog.entries.filter((e) => e.subcategory === "周本材料");
  assert.equal(weekly.flatMap((f) => f.members).length, materials.length);
  assert.equal(weekly.length, 15);
  assert.deepEqual(weekly.find(f => f.weeklyBoss.id === "29170101").members.map(m => m.id),
    ["113094", "113095", "113096"]);
  for (const f of weekly) {
    assert.equal(f.members.length, 3);
    assert.equal(f.name, f.weeklyBoss.name);
    for (const member of f.members) {
      const detail = JSON.parse(
        readFileSync(
          new URL(
            `../app/data/resources/materials/${member.id}.json`,
            import.meta.url,
          ),
          "utf8",
        ),
      );
      assert(detail.enemies.some((e) => e.id === f.weeklyBoss.id));
      for (const character of detail.usedBy) {
        assert(
          character.talentUses?.length,
          `${member.name}: ${character.name} talent usages`,
        );
        for (const talent of character.talentUses)
          assert(talent.levels.every((n) => n >= 2 && n <= 10));
      }
    }
  }
  assert.equal(family("113013").id, family("113015").id);
  assert.notEqual(family("113003").id, family("113013").id);
});

test("matching sort ranks alone cannot merge materials without a valid grade recipe", () => {
  const raw = [
    {
      id: 1,
      name: "低阶",
      rarity: 1,
      typeText: "角色与武器培养素材",
      sortRank: 1,
    },
    {
      id: 2,
      name: "高阶",
      rarity: 2,
      typeText: "角色与武器培养素材",
      sortRank: 1,
    },
  ];
  const entries = raw.map((m) => ({
    ...m,
    id: String(m.id),
    kind: "materials",
    image: "/test.png",
    tags: [m.name],
  }));
  assert.equal(buildMaterialFamilies(raw, entries, []).length, 2);
  assert.equal(
    buildMaterialFamilies(raw, entries, [{ name: "高阶", recipe: [{ id: 1 }] }])
      .length,
    1,
  );
  const differentTypes = [raw[0], { ...raw[1], typeText: "武器突破素材" }];
  assert.equal(
    buildMaterialFamilies(differentTypes, entries, [
      { name: "高阶", recipe: [{ id: 1 }] },
    ]).length,
    2,
  );
  assert.deepEqual(
    classifyMaterial({ name: "测试", typeText: "角色培养素材" }, [
      { tier: "首领" },
    ]),
    { category: "养成材料", subcategory: "首领材料" },
  );
});

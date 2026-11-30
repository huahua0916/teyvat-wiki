import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { groupGrowthMaterials } from "../app/utils/growth-materials.ts";
import { indexMaterialFamilies, materialRouteForFamily } from "../app/utils/graded-materials.ts";
import { growthFamiliesFor } from "../server/lib/public-archive.ts";
import { calculateProgression } from "../app/utils/progression.ts";
import type { ResourceEntry, Material, Detail } from "../app/types.ts";
const read = (path: string) =>
  JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const catalog = read("../app/data/resource-catalog.json");
const families = new Map<string, ResourceEntry>(
  (catalog.materialFamilies as ResourceEntry[]).flatMap((f) =>
    (f.members || []).map((m) => [m.id, f] as const),
  ),
);
const exp = read("../app/data/progression.json");
const full = {
  enabled: true,
  from: { level: 1, ascension: 0 },
  to: { level: 90, ascension: 6 },
};
function result(kind: "characters" | "weapons", id: string) {
  const d: Detail = read(`../app/data/details/${kind}/${id}.json`);
  return calculateProgression(
    {
      kind,
      rarity: d.rarity,
      materials: d.materials,
      talents: d.growthTalents || [],
    },
    full,
    (d.growthTalents || []).map(() => ({ enabled: true, from: 1, to: 10 })),
    exp,
  );
}
function assertPreserved(items: Material[]) {
  const grouped = groupGrowthMaterials(items, families);
  const flatten = grouped.flatMap((c) => c.families.flatMap((f) => f.items));
  assert.deepEqual(
    [...flatten].sort((a, b) => a.id.localeCompare(b.id)),
    [...items].sort((a, b) => a.id.localeCompare(b.id)),
  );
  return grouped;
}
test("Ganyu totals preserve quantities and separate eight material categories", () => {
  const r = result("characters", "10000037");
  assert.deepEqual(r.issues, []);
  const groups = assertPreserved(r.items);
  assert.equal(groups.length, 8);
  assert.deepEqual(
    groups
      .find((c) => c.name === "突破宝石")!
      .families[0]!.items.map((m) => m.id),
    ["104161", "104162", "104163", "104164"],
  );
  assert.equal(
    groups.find((c) => c.name === "区域特产")!.families[0]!.items[0]!.count,
    168,
  );
});
test("Amos weapon separates domain materials from its two enemy drop families", () => {
  const r = result("weapons", "15502");
  assert.deepEqual(r.issues, []);
  const groups = assertPreserved(r.items);
  assert.deepEqual(
    groups.map((c) => c.name),
    ["经验与摩拉", "武器突破", "敌人掉落"],
  );
  assert.equal(groups[2]!.families.length, 2);
});
test("mixed talent book series stay separate; grades are ordered without mutating input", () => {
  const items = ["104303", "104304", "104301", "104302"].map((id) => ({
    id,
    name: id,
    image: "",
    count: 2,
  }));
  const before = structuredClone(items);
  const groups = assertPreserved(items);
  assert.equal(groups[0]!.families.length, 2);
  assert.deepEqual(
    groups[0]!.families[0]!.items.map((m) => m.id),
    ["104301", "104302", "104303"],
  );
  assert.deepEqual(items, before);
});
test("unknown materials remain visible and empty plans have no sections", () => {
  assert.deepEqual(groupGrowthMaterials([], families), []);
  const groups = assertPreserved([
    { id: "future", name: "New material", image: "", count: 9 },
  ]);
  assert.equal(groups[0]!.name, "其他材料");
});

test("detail family summaries preserve groups and grade links for weapons and every traveler element", () => {
  for (const [kind, id] of [["characters", "10000005"], ["characters", "10000002"], ["weapons", "15502"]]) {
    const detail: Detail = read(`../app/data/details/${kind}/${id}.json`);
    const local = indexMaterialFamilies(growthFamiliesFor(detail, families));
    const experience = exp.materials[kind === "characters" ? "104003" : "104013"];
    for (const plan of [detail, ...(detail.variants || [])]) {
      const costs = [...plan.materials, ...(plan.growthTalents || []).flatMap(talent => talent.costs)];
      const items: Material[] = [experience, exp.materials["202"], ...costs.flatMap(cost => cost.items)];
      assert.deepEqual(groupGrowthMaterials(items, local), groupGrowthMaterials(items, families));
      for (const item of items) {
        assert.deepEqual(materialRouteForFamily(item.id, local.get(item.id)), materialRouteForFamily(item.id, families.get(item.id)));
      }
    }
  }
});

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import type { ResourceDetail, ResourceEntry } from "../app/types.ts";
import { isEnemyDropFamily } from "../app/utils/enemy-drop-family.ts";
import { buildEnemyDropSeries } from "../server/lib/enemy-drop-series.ts";

const root = new URL("../app/data/", import.meta.url);
const catalog = JSON.parse(await readFile(new URL("resource-catalog.json", root), "utf8"));
const enemies = new Map((catalog.entries as ResourceEntry[]).filter(e => e.kind === "enemies").map(e => [e.id, e]));
const families = (catalog.materialFamilies as ResourceEntry[]).filter(isEnemyDropFamily);
const load = async (id: string) => JSON.parse(await readFile(new URL(`resources/materials/${id}.json`, root), "utf8")) as ResourceDetail;
const grouped = new Map([
  ["112005", [9, 4, 6, 5, 3]],
  ["112014", [5, 3]],
  ["112017", [5, 3]],
  ["112020", [4, 3]],
  ["112023", [1, 1, 1]],
  ["112032", [6, 1, 2]],
  ["112041", [1, 1, 1]],
  ["112146", [4, 9, 2]],
]);

test("each enemy-drop family retains its grade descriptions, exact enemy groups, maps and per-grade uses", async () => {
  assert.equal(families.length, 53);
  const covered = new Set<string>();
  for (const family of families) {
    const materials = await Promise.all(family.members!.map(m => load(m.id)));
    const series = buildEnemyDropSeries(materials, enemies);
    assert.equal(materials.length, 3);
    for (const [i, m] of materials.entries()) {
      assert(!covered.has(m.id));
      covered.add(m.id);
      assert.deepEqual(series.materials[i], { id: m.id, name: m.name, rarity: m.rarity, image: m.image, description: m.description });
      const useKey = (e: { kind: string; id: string }) => e.kind + "/" + e.id;
      assert.deepEqual(series.uses.filter(e => e.grades.includes(m.id)).map(useKey).sort(), m.usedBy!.map(useKey).sort());
      assert.deepEqual(series.groups.flatMap(g => g.enemies.map(e => e.id)).sort(), m.enemies!.map(e => e.id).sort());
    }
    assert.equal(series.groups.length, grouped.get(family.id)?.length || 1);
    if (grouped.has(family.id)) assert.deepEqual(series.groups.map(g => g.enemies.length), grouped.get(family.id));
    for (const group of series.groups) {
      assert(group.enemies.length && group.targets.length, group.name);
      assert.equal(new Set(group.targets.map(t => t.mapId + "/" + t.areaId)).size, group.targets.length);
      for (const target of group.targets) {
        const url = new URL(target.url);
        const [map, query] = url.hash.split("?");
        assert.equal(map, `#/map/${target.mapId}`);
        assert.equal(new URLSearchParams(query).get("shown_types"), String(group.labelId));
        assert(target.pointCount > 0 && new URLSearchParams(query).has("center"));
      }
      if (series.groups.length > 1) for (const { id } of group.enemies) {
        const enemy = enemies.get(id)!;
        if (enemy.location) assert.equal(group.labelId, enemy.location.labelId);
        else assert.equal(group.name, enemy.family);
      }
    }
    if (family.id === "112032") {
      assert.equal(series.groups[0]!.labelId, 54);
      assert.equal(series.groups[0]!.targets.length, 7);
      assert.deepEqual(series.groups.map(g => g.minor), [false, true, true]);
    }
    if (family.id === "112116") assert.deepEqual(series.groups[0]!.enemies.map(e => e.name), ["深邃拟覆叶"]);
    if (family.id === "112146") assert(series.groups.every(g => g.targets.length === 1));
    if (["112059", "112062"].includes(family.id)) assert.equal(series.conditions.length, 2);
  }
  assert.equal(covered.size, 159);
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { ResourceDetail } from "../app/types.ts";
import { materialAcquisitionSources, resourceMapLocations } from "../app/utils/resource-acquisition.ts";

const material = (id: string): ResourceDetail => JSON.parse(readFileSync(
  new URL(`../app/data/resources/materials/${id}.json`, import.meta.url), "utf8",
));

test("refinement materials distinguish event, fishing and quest exchange sources", () => {
  assert.deepEqual(materialAcquisitionSources(material("200108")), ["活动获取"]);
  for (const [id, region] of [["200107", "稻妻"], ["200111", "须弥"], ["200116", "枫丹"]])
    assert.match(materialAcquisitionSources(material(id!)).join(), new RegExp(`钓鱼兑换.*${region}`));
  assert.match(materialAcquisitionSources(material("200118")).join(), /枯竭之螺杯.*转化/);
});

test("all current refinement materials have acquisition text and no empty map section", () => {
  const catalog = JSON.parse(readFileSync(new URL("../app/data/resource-catalog.json", import.meta.url), "utf8"));
  for (const entry of catalog.materialFamilies.filter((e: ResourceDetail) => e.subcategory === "武器精炼")) {
    const detail = material(entry.id);
    assert(materialAcquisitionSources(detail).length, detail.name);
    assert.equal(resourceMapLocations(detail.location, detail.dropLocations).length, 0, detail.name);
  }
});

test("refinement materials link back to their weapon and special upgrades do not consume ordinary EXP", () => {
  const sources = JSON.parse(readFileSync(new URL("../scripts/data/weapon-acquisition-source.json", import.meta.url), "utf8"));
  for (const [weaponId, source] of Object.entries(sources) as [string, { refinementMaterialId?: string }][]) {
    if (!source.refinementMaterialId) continue;
    const uses = material(source.refinementMaterialId).usedBy ?? [];
    assert(uses.some((entry) => entry.id === weaponId && entry.uses?.includes("武器精炼")), weaponId);
  }
  for (const id of ["202", "104003", "104013"]) {
    const uses = material(id).usedBy ?? [];
    for (const special of ["11419", "11420", "11421", "11521", "10000117", "10000118"])
      assert(!uses.some((entry) => entry.id === special), `${id} / ${special}`);
  }
});

test("existing sources are preserved and unknown refinement items are not labeled as events", () => {
  const detail = material("200108");
  assert.deepEqual(materialAcquisitionSources({ ...detail, sources: [" 商店兑换 ", "商店兑换"] }), ["商店兑换"]);
  assert.deepEqual(materialAcquisitionSources({ ...detail, id: "unknown" }), []);
});

test("only real map targets are shown; valid enemy alternatives and domain entrances survive", () => {
  const boss = material("113001").location!;
  const domain = material("104301").location!;
  assert.equal(resourceMapLocations(boss).length, 1);
  assert.equal(resourceMapLocations(domain).length, 1);
  const empty = { ...boss, focusTargets: [] };
  const zero = { ...boss, focusTargets: boss.focusTargets.map(t => ({ ...t, pointCount: 0 })) };
  assert.deepEqual(resourceMapLocations(empty, [zero]), []);
  assert.deepEqual(resourceMapLocations(empty, [zero, boss]), [boss]);
});

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { statPercent } from "../scripts/lib/weapon-archive.mjs";

const json = (path) => JSON.parse(readFileSync(path, "utf8"));
const weapons = json("app/data/catalog.json").entries
  .filter((entry) => entry.kind === "weapons")
  .map((entry) => json(`app/data/details/weapons/${entry.id}.json`));
const find = (id) => weapons.find((weapon) => weapon.id === id);

test("level-40 percentage rounds half up on both sides of ascension", () => {
  assert.equal(statPercent(0.1545), "15.5%");
  const curve = weapons.filter((d) => d.stats[0].values[1]?.value === "6.0%");
  assert.ok(curve.length >= 33);
  for (const d of curve) {
    const level40 = d.stats.filter((row) => row.label.startsWith("Lv.40 ·"));
    assert.deepEqual(level40.map((row) => row.values[1].value), ["15.5%", "15.5%"], d.name);
  }
});

test("special weapons only expose obtainable progression and refinement states", () => {
  for (const id of ["11419", "11420", "11421"]) {
    assert.equal(find(id).weaponProgression, "temporary");
    assert.deepEqual(find(id).materials, []);
  }
  assert.match(find("11420").acquisition[0].description, /离开秘境.+天目优也/);
  assert.equal(find("11304").sections[0].blocks.length, 2);
  assert.match(find("11304").refinementNote, /快刀陈.+王山厅/);
  const sword = find("11521");
  assert.equal(sword.weaponProgression, "resonance");
  assert.deepEqual(sword.stats.map((row) => row.resonanceLevel), [0, 1, 2, 3, 4, 5, 6, 7]);
  assert.deepEqual(sword.stats.map((row) => row.values[0].value), ["46", "122", "235", "382", "532", "608", "608", "608"]);
  assert.deepEqual(sword.sections[0].blocks.map((b) => b.resonanceLevel), [1, 2, 4, 6, 7]);
});

test("published weapon stories and dedicated refinement items resolve to real data", () => {
  for (const [id, story] of Object.entries(json("scripts/data/weapon-stories.json"))) {
    const section = find(id).sections.find((s) => s.title === "武器故事");
    assert.deepEqual(section.blocks, story.blocks);
    assert.ok(section.blocks.every((b) => b.description.trim() && !/<br>|\{\{/.test(b.description)));
  }
  const itemIds = new Set();
  for (const weapon of weapons.filter((d) => d.refinementMaterial)) {
    const item = weapon.refinementMaterial;
    const record = json(`app/data/resources/materials/${item.id}.json`);
    assert.equal(item.name, record.name);
    assert.ok(record.description.split("\n")[0].includes(weapon.name.replace(/[「」]/g, "")));
    itemIds.add(item.id);
  }
  assert.ok(itemIds.size >= 27);
  assert.ok(weapons.filter((d) => d.rarity <= 2).every((d) => !d.subtitle));
});

test("7.2 phase II distinguishes the weapon event and the Natlan Chronicled Wish", () => {
  const periodLabels = (id) => (find(id).acquisition.find((a) => a.periods)?.periods || [])
    .filter((row) => row.values.some((v) => v.label === "7.2 第二期"))
    .map((row) => row.label);
  assert.deepEqual(periodLabels("11519"), ["后续复刻"]); // 朏魄含光
  assert.deepEqual(periodLabels("11430"), ["集录祈愿"]); // 弥坚骨
  assert.deepEqual(periodLabels("11403"), ["后续概率提升", "集录祈愿"]); // 祭礼剑
  assert.deepEqual(periodLabels("11501"), []); // 风鹰剑
});

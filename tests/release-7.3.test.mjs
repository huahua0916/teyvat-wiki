import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { normalizeShowcase } from "../app/domain/normalize-showcase.ts";
import { showcaseArtifacts } from "../app/domain/artifact-warehouse.ts";
import { showcaseProfile } from "../app/domain/showcase-score.ts";

const read = path => JSON.parse(readFileSync(`app/data/${path}.json`, "utf8"));
const heroes = [
  { id: 10000147, name: "达妮卡", weapon: 12517, set: 15050, skill: 11471, group: 14732,
    ascension: "破损的燧石", weekly: "扭曲的枯枝", energy: "60", atk: 337 },
  { id: 10000149, name: "安娜丝塔夏", weapon: 15517, set: 15049, skill: 11491, group: 14932,
    ascension: "破碎的稳定锚", weekly: "光溢幻象的冠冕", energy: "50", atk: 356 },
];

test("7.3 characters have complete scaling, ascension and per-talent costs", () => {
  for (const hero of heroes) {
    const d = read(`details/characters/${hero.id}`);
    assert.equal(d.name, hero.name);
    assert.equal(d.releaseVersion, "7.3");
    assert.equal(d.sections[1].blocks.length, 6);
    assert.equal(d.sections[0].blocks.length, 7);
    const combat = d.sections[0].blocks.slice(0, 3);
    assert.deepEqual(combat.map(b => b.title), d.growthTalents.map(t => t.name));
    for (const block of combat) {
      assert.ok(block.attributes.length);
      assert.ok(block.attributes.every(row => row.values.length === 15));
    }
    assert.equal(combat[2].attributes.find(r => r.label === "元素能量").values[0], hero.energy);
    const bossCost = d.materials.filter(g => g.type === "ascension")
      .flatMap(g => g.items).filter(item => item.name === hero.ascension);
    assert.equal(bossCost.reduce((sum, item) => sum + item.count, 0), 46);
    for (const talent of d.growthTalents) {
      assert.equal(talent.costs.length, 9);
      assert.ok(talent.costs.at(-1).items.some(item => item.name === hero.weekly && item.count === 2));
    }
  }
});

test("7.3 showcase recognizes skill order, constellation levels, weapons and both set identifiers", async () => {
  const uid = "123456789";
  const roster = normalizeShowcase({
    uid, playerInfo: {}, avatarInfoList: heroes.map(({ id, weapon, set, skill, group }, i) => ({
      avatarId: id, propMap: { 4001: { ival: "90" }, 1002: { ival: "6" } }, fightPropMap: {},
      skillLevelMap: { [skill + 4]: 8, [skill]: 6, [skill + 1]: 9 }, proudSkillExtraLevelMap: { [group]: 3 },
      equipList: [
        { itemId: weapon, weapon: { level: 90, promoteLevel: 6 }, flat: { equipType: "EQUIP_WEAPON", rankLevel: 5 } },
        { reliquary: { level: 21 }, flat: {
          ...(i ? { icon: `UI_RelicIcon_${set}_4` } : { setId: set }),
          equipType: "EQUIP_BRACER", rankLevel: 5,
          reliquaryMainstat: { mainPropId: "FIGHT_PROP_HP", statValue: 4780 },
          reliquarySubstats: [{ appendPropId: "FIGHT_PROP_CRITICAL", statValue: 7.8 }],
        } },
      ],
    })),
  }, uid);
  const bases = read("showcase-base-stats");
  const attacks = read("showcase-weapon-attack");
  for (const [i, hero] of heroes.entries()) {
    const { name, gear } = roster.members[i];
    assert.equal(name, hero.name);
    assert.ok(showcaseProfile(name));
    assert.equal(bases[hero.id].atk, hero.atk);
    assert.deepEqual(gear.talents, [6, 12, 8]);
    assert.equal(gear.weaponId, hero.weapon);
    assert.ok(attacks.curves[attacks.byId[gear.weaponId]]["90/6"] > 600);
  }
  assert.deepEqual((await showcaseArtifacts(roster)).map(a => a.set), ["15050", "15049"]);
});

test("7.3 domain locations, drops, alchemy and event refinement link to the correct entries", () => {
  const weekly = ["113094", "113095", "113096"];
  for (const id of weekly) {
    const item = read(`resources/materials/${id}`);
    assert.equal(item.location.pointId, 107933);
    assert.deepEqual(item.enemies.map(e => e.id), ["29170101"]);
    assert.deepEqual(item.recipes.map(r => r.items.map(i => i.id)),
      weekly.filter(other => other !== id).map(other => [other, "113021"]));
  }
  assert.equal(read("resources/materials/113097").location.focusTargets[0].pointId, 107936);
  assert.ok(read("resources/materials/100100").sources.includes("至冬杂货店购买"));
  assert.equal(read("details/weapons/12438").refinementMaterial.id, "200130");
  assert.equal(read("resources/materials/200130").usedBy[0].id, "12438");
  for (const { set, weapon } of heroes) {
    const artifact = read(`details/artifacts/${set}`);
    assert.ok(artifact.acquisition.some(a => a.title === "影蚀的遗伤" && a.url));
    const wish = read(`details/weapons/${weapon}`).acquisition[0];
    assert.equal(wish.periods[0].values[0].label, "7.3 第一期");
  }
});

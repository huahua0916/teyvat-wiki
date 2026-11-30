import { test } from "node:test";
import assert from "node:assert/strict";
import { scalingNumbers } from "../app/utils/scaling-numbers.ts";
import {
  damageTalentValues,
  talentValues,
} from "../app/calculator/talent-values.ts";
const marked = (value: string, variants: string[]) =>
  scalingNumbers(value, variants)
    .filter((p) => p.scales)
    .map((p) => p.text);

test("only refinement-dependent values are highlighted; fixed interval and cap remain plain", () => {
  const values = [
    "普通攻击伤害提升12%；每经过0.1秒提升8%，至多提升5次。",
    "普通攻击伤害提升15%；每经过0.1秒提升10%，至多提升5次。",
  ];
  assert.deepEqual(marked(values[0]!, values), ["12%", "8%"]);
  assert.equal(
    scalingNumbers(values[0]!, values)
      .map((p) => p.text)
      .join(""),
    values[0],
  );
  assert.deepEqual(
    scalingNumbers(values[1]!, values, values[0])
      .filter((p) => p.scales)
      .map((p) => [p.previous, p.direction]),
    [
      ["12%", "up"],
      ["8%", "up"],
    ],
  );
});
test("cooldown reductions get a downward marker while fixed energy does not", () => {
  const values = [
    "有60%的几率恢复6点元素能量，每12秒触发一次。",
    "有70%的几率恢复6点元素能量，每10.5秒触发一次。",
  ];
  assert.deepEqual(marked(values[1]!, values), ["70%", "10.5"]);
  assert.deepEqual(
    scalingNumbers(values[1]!, values, values[0])
      .filter((p) => p.scales)
      .map((p) => p.direction),
    ["up", "down"],
  );
});
test("new refinement clauses do not misalign fixed numbers in later clauses", () => {
  const values = [
    "旅行者装备时，命中敌人后，攻击力提升16%，持续8秒，并使旅行者恢复3点元素能量。该效果每5秒至多触发一次，角色处于队伍后台也能触发。",
    "旅行者装备时，每与一种元素共鸣过，旅行者的暴击伤害就会提升6%。此外，旅行者的攻击命中敌人后，攻击力提升20%，持续8秒，并使旅行者恢复3点元素能量。该效果每5秒至多触发一次，角色处于队伍后台也能触发。",
  ];
  assert.deepEqual(marked(values[1]!, values), ["6%", "20%"]);
  assert.deepEqual(marked(values[0]!, values), ["16%"]);
});
test("compound talent values highlight independently and preserve punctuation", () => {
  const values = ["120%/150% + 1,000", "130%/150% + 1,000"];
  assert.deepEqual(marked(values[1]!, values), ["130%"]);
  assert.equal(
    scalingNumbers(values[1]!, values)
      .map((p) => p.text)
      .join(""),
    values[1],
  );
  assert.deepEqual(marked("10.0秒", ["10.0秒", "10秒"]), []);
  assert.deepEqual(marked("伤害提升12%", ["伤害提升12%"]), []);
});
test("mixed talent formulas keep addition outside number badges", () => {
  const values = ["500%攻击力+1000%元素精通", "600.5%攻击力+1201.0%元素精通"];
  const parts = scalingNumbers(values[1]!, values, values[0], "talent");
  assert.deepEqual(parts.map(p => [p.text, p.numeric]), [
    ["600.5%", true], ["攻击力+", false], ["1201.0%", true], ["元素精通", false],
  ]);
  assert.deepEqual(parts.filter(p => p.scales).map(p => p.previous), ["500%", "1000%"]);
  const hits = scalingNumbers("+12%+34%+56%", [], undefined, "talent");
  assert.deepEqual(hits.map(p => p.text), ["+12%", "+", "34%", "+", "56%"]);
});
test("calculator talent previews use the raw calculation curve including level 13 and fixed effects", () => {
  assert.equal(damageTalentValues("arrow")[9], "230.4%");
  assert.equal(damageTalentValues("bloom")[9], "391.7%");
  assert.equal(damageTalentValues("skillCast")[12], "280.5%");
  assert.deepEqual(
    damageTalentValues("skillBloom"),
    damageTalentValues("skillCast"),
  );
  assert.equal(talentValues.burst[0]!.values[12], "149.3%");
  assert.deepEqual(
    marked(talentValues.skill[2]!.values[9]!, talentValues.skill[2]!.values),
    [],
  );
  assert.deepEqual(damageTalentValues("unknown"), []);
});

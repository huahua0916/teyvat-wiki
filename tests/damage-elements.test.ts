import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  talentDamageElement,
  talentDamageReactions,
  numberDamageElement,
  talentDamageTraits,
  specialDamageRows,
} from "../app/utils/damage-elements.ts";

function contextFor(id: string, title: string, label: string) {
  const data = JSON.parse(
    readFileSync(
      new URL(`../app/data/details/characters/${id}.json`, import.meta.url),
      "utf8",
    ),
  );
  const blocks = data.sections.find(
    (s: { title: string }) => s.title === "天赋与技能",
  ).blocks;
  const index = blocks.findIndex((b: { title: string }) => b.title === title);
  assert.ok(index >= 0);
  assert.ok(
    blocks[index].attributes.some((a: { label: string }) => a.label === label),
  );
  return {
    characterId: id,
    element: data.element,
    weaponType: data.weaponType,
    normal: index === 0,
    title,
    label,
    values: blocks[index].attributes.find(
      (a: { label: string }) => a.label === label,
    ).values,
  };
}
function resolve(id: string, title: string, label: string) {
  return talentDamageElement(contextFor(id, title, label));
}
test("Ganyu's normal attacks and charged cryo hits have separate colors", () => {
  assert.equal(resolve("10000037", "流天射术", "一段伤害"), "physical");
  assert.equal(resolve("10000037", "流天射术", "瞄准射击"), "physical");
  assert.equal(resolve("10000037", "流天射术", "一段蓄力瞄准射击"), "cryo");
  assert.equal(resolve("10000037", "流天射术", "霜华矢·霜华绽发伤害"), "cryo");
  assert.equal(
    resolve("10000037", "流天射术", "低空/高空坠地冲击伤害"),
    "physical",
  );
  assert.equal(resolve("10000037", "山泽麟迹", "技能伤害"), "cryo");
  assert.equal(resolve("10000037", "山泽麟迹", "继承生命"), undefined);
});
test("elemental attacks inside a burst and catalyst normals keep their actual element", () => {
  assert.equal(resolve("10000052", "源流", "一段伤害"), "physical");
  assert.equal(resolve("10000052", "奥义·梦想真说", "一段伤害"), "electro");
  assert.equal(resolve("10000041", "因果点破", "一段伤害"), "hydro");
});
test("Ayaka's burst bloom is a cryo attack, not the Bloom reaction", () => {
  const bloom = contextFor("10000002", "神里流·霜灭", "绽放伤害");
  assert.equal(talentDamageElement(bloom), "cryo");
  assert.deepEqual(talentDamageReactions(bloom.label, bloom), []);
  assert.equal(resolve("10000002", "神里流·霜灭", "切割伤害"), "cryo");
  assert.deepEqual(talentDamageReactions("绽放伤害"), ["绽放"]);
});
test("physical burst portions and explicit mixed-element suffixes override character element", () => {
  assert.equal(resolve("10000051", "凝浪之光剑", "技能伤害"), "cryo");
  assert.equal(
    resolve("10000051", "凝浪之光剑", "光降之剑基础伤害"),
    "physical",
  );
  assert.equal(resolve("10000044", "叛逆刮弦", "技能伤害"), "physical");
  assert.equal(resolve("10000044", "叛逆刮弦", "火元素持续伤害"), "pyro");
  assert.equal(resolve("10000085", "浮冰增压", "四阶高压粉碎伤害"), "physical");
  assert.equal(numberDamageElement("冰元素+", "cryo"), "cryo");
  assert.equal(numberDamageElement("物理", "cryo"), "physical");
});
test("healing, shields, damage buffs and timings stay neutral", () => {
  assert.equal(resolve("10000032", "美妙旅程", "持续治疗"), undefined);
  assert.equal(resolve("10000032", "美妙旅程", "攻击力加成比例"), undefined);
  assert.equal(resolve("10000041", "星命定轨", "伤害加成"), undefined);
  assert.equal(resolve("10000044", "热情拂扫", "一级护盾吸收量"), undefined);
  assert.equal(
    resolve("10000089", "独舞之邀", "灵息之刺/流涌之刃伤害间隔"),
    undefined,
  );
});

test("star reaction type is separate from damage element", () => {
  assert.equal(
    resolve("10000133", "事象数式·自明演绎", "重击冷凝射线星超导伤害"),
    "cryo",
  );
  assert.equal(
    resolve("10000133", "事象数式·自明演绎", "重击冷凝射线星扩散伤害"),
    "cryo",
  );
  assert.equal(
    resolve("10000133", "事象数式·自明演绎", "重击扫射伤害"),
    "cryo",
  );
  assert.equal(
    resolve("10000133", "事象数式·自明演绎", "一段伤害"),
    "physical",
  );
  assert.equal(
    resolve("10000143", "操典·制胜有道", "翔风剑二阶灵剑星扩散伤害"),
    "anemo",
  );
  assert.equal(
    resolve("10000150", "柔板·幻灵夜舞", "破晓终奏星超导/星扩散伤害"),
    "cryo",
  );
  assert.deepEqual(talentDamageReactions("破晓终奏星超导/星扩散伤害"), [
    "星超导",
    "星扩散",
  ]);
  assert.deepEqual(
    talentDamageReactions("每100点精通提升星扩散伤害百分比"),
    [],
  );
});

test("moon damage uses reaction element instead of the character element", () => {
  for (const [label, element] of [
    ["引力干涉·月感电伤害", "electro"],
    ["引力干涉·月绽放伤害", "dendro"],
    ["引力干涉·月结晶伤害", "geo"],
  ]) {
    assert.equal(resolve("10000125", "万古潮汐", label!), element);
  }
  const virtual = contextFor("10000122", "弈术·千夜一舞", "幻戏虚影一段");
  assert.equal(talentDamageElement(virtual), "dendro");
  assert.deepEqual(talentDamageReactions(virtual.label, virtual), ["月绽放"]);
  assert.deepEqual(
    talentDamageReactions(
      "幻戏自身一段伤害",
      contextFor("10000122", "弈术·千夜一舞", "幻戏自身一段伤害"),
    ),
    [],
  );
  assert.deepEqual(talentDamageReactions("月绽放伤害"), ["月绽放"]);
});
test("damage increases and resource costs must not become damage or reaction rows", () => {
  for (const label of ["月结晶反应伤害增加", "岩元素伤害增加"]) {
    assert.equal(resolve("10000127", "鉴照无影", label), undefined);
    assert.deepEqual(talentDamageReactions(label), []);
  }
  assert.equal(resolve("10000026", "靖妖傩舞", "生命流失"), undefined);
});
test("resource-triggered hits use their damage element while costs and bonuses stay neutral", () => {
  const hit = contextFor("10000136", "律定·变量侦测", "稳态炉心消耗递变信标伤害");
  assert.equal(talentDamageElement(hit), "electro");
  assert.equal(talentDamageElement({ ...hit, label: "消耗印记造成的火元素伤害" }), "pyro");
  for (const label of ["瞄准射击体力消耗", "消耗印记后雷元素伤害提升"]) {
    assert.equal(talentDamageElement({ ...hit, label }), undefined);
  }
});
test("only Valery's mortar charged attack and Mitya's two special core hits use their respective overrides", () => {
  assert.equal(resolve("10000137", "近卫战法·盾剑攻斥", "臼炮直射·抵近轰击伤害"), "electro");
  assert.equal(resolve("10000137", "近卫战法·盾剑攻斥", "重击伤害"), "physical");
  for (const label of ["稳态炉心消耗递变信标伤害", "稳态炉心引爆伤害", "稳态炉心伤害"]) {
    const row = contextFor("10000136", "律定·变量侦测", label);
    assert.equal(talentDamageElement(row), "electro");
    assert.deepEqual(talentDamageReactions(label, row), label === "稳态炉心伤害" ? [] : ["星超导"]);
  }
});
test("conditional hits show their element source while the initial hit keeps its element", () => {
  const cases = [
    ["10000059", "聚风蹴", "聚风真眼伤害", "随目标附着元素", "不动流·真空弹伤害", "anemo"],
    ["10000113", "复合镇静域", "镇静标记伤害", "随目标附着元素", "技能伤害", "anemo"],
    ["10000124", "奇策·财富分配方案", "猫猫球伤害", "随瓶内元素", "秘藏瓶装满伤害", "anemo"],
    ["10000124", "秘器·猎人的七道具", "猫型家用互助协调器伤害", "元素转化", "技能伤害", "anemo"],
    ["10000131", "圣言默示·天路历程", "奥迹造影伤害", "随场上角色元素", "技能伤害", "pyro"],
  ] as const;
  for (const [id, title, label, trait, baseLabel, baseElement] of cases) {
    const hit = contextFor(id, title, label);
    assert.equal(talentDamageElement(hit), undefined);
    assert.deepEqual(talentDamageTraits(hit).map(t => t.label), [trait]);
    assert.equal(resolve(id, title, baseLabel), baseElement);
  }
});
test("converted elements remain undecided until source or team conditions are chosen", () => {
  for (const [id, title, label] of [
    ["10000053", "呜呼流·风隐急进", "风风轮附带元素伤害"],
    ["10000104", "灵缰追影", "焕光追影弹伤害"],
    ["10000083", "魔术·运变惊奇", "彩练术弹伤害"],
    ["10000128", "我即朔风", "技能第一段伤害"],
  ]) {
    const context = contextFor(id!, title!, label!);
    assert.equal(talentDamageElement(context), undefined);
    assert.equal(talentDamageTraits(context)[0]?.label, "元素转化");
  }
  assert.equal(resolve("10000104", "灵缰追影", "追影弹伤害"), "anemo");
  assert.equal(resolve("10000128", "我即朔风", "技能第二段伤害"), "anemo");
});
test("Arkhe and mixed-hit traits do not replace their damage elements", () => {
  const arkhe = contextFor("10000089", "独舞之邀", "灵息之刺/流涌之刃伤害");
  assert.equal(talentDamageElement(arkhe), "hydro");
  assert.deepEqual(
    talentDamageTraits(arkhe).map((t) => t.label),
    ["芒性", "荒性"],
  );
  const mixed = contextFor("10000085", "浮冰增压", "一阶高压粉碎伤害");
  assert.deepEqual(
    talentDamageTraits(mixed).map((t) => t.label),
    ["混合伤害"],
  );
  assert.deepEqual(
    talentDamageTraits(
      contextFor("10000089", "独舞之邀", "灵息之刺/流涌之刃伤害间隔"),
    ),
    [],
  );
});
test("every curated rule points to an existing talent row, and reaction overrides are applied", () => {
  for (const [id, talents] of Object.entries(specialDamageRows)) {
    for (const [title, rows] of Object.entries(talents)) {
      for (const [label, rule] of Object.entries(rows)) {
        const context = contextFor(id, title, label);
        if (rule.reaction)
          assert.deepEqual(talentDamageReactions(label, context), [
            rule.reaction,
          ]);
        if (rule.variableElementLabel)
          assert.equal(talentDamageElement(context), undefined);
      }
    }
  }
});

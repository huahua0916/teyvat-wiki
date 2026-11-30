import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { applyCharacterEnhancement, enhancedCharacterIds } from "../scripts/lib/character-enhancements.mjs";
import { cleanDescription } from "../scripts/lib/description-terms.mjs";

const read = (path) => JSON.parse(readFileSync(path, "utf8"));
const snapshot = read("scripts/data/character-enhancements-7.2.json");

test("all enhanced descriptions and constellations survive repeated data synchronization", () => {
  assert.equal(enhancedCharacterIds.length, 16);
  for (const id of enhancedCharacterIds) {
    const detail = read(`app/data/details/characters/${id}.json`);
    const source = snapshot.characters[id];
    const skills = detail.sections.find((section) => section.title === "天赋与技能").blocks;
    const constellations = detail.sections.find((section) => section.title === "命之座").blocks;
    assert.deepEqual(skills.map((skill) => skill.title).sort(), source.talents.map((talent) => talent.name).sort(), detail.name);
    for (const talent of source.talents) {
      const skill = skills.find((item) => item.title === talent.name);
      assert.equal(skill.description, cleanDescription(talent.description), `${detail.name}: ${skill.title}`);
      if (skill.image?.startsWith("/images/")) assert(existsSync(`public${skill.image}`), skill.image);
    }
    for (let i = 0; i < 6; i++) assert.equal(constellations[i].description, cleanDescription(source.constellations[i].description));
    assert.deepEqual(applyCharacterEnhancement(structuredClone(detail)), detail, `${detail.name}: not idempotent`);
  }
});

test("Qiqi displays the enhanced skill, cooldown, extra talent and constellations", () => {
  const detail = read("app/data/details/characters/10000035.json");
  const skills = detail.sections[0].blocks;
  assert.equal(skills[0].attributes.find((row) => row.label === "五段伤害").values[9], "124.6%");
  const skill = skills.find((item) => item.title === "仙法·寒病鬼差");
  assert.match(skill.description, /协同攻击/);
  assert.deepEqual(skill.attributes.filter((row) => row.label === "冷却时间").map((row) => row.values[0]), ["15.0秒"]);
  assert.match(skills.find((item) => item.title === "七宝奉真").description, /星扩散/);
  assert.match(detail.sections[1].blocks[0].description, /恢复6点元素能量/);
});

test("a 7.0 reaction update includes Sandrone's Stellar Swirl scaling", () => {
  const detail = read("app/data/details/characters/10000133.json");
  const normalAttack = detail.sections[0].blocks[0];
  const scaling = normalAttack.attributes.find((row) => row.label === "重击冷凝射线星扩散伤害");
  assert(scaling && scaling.values.length === 15);
});

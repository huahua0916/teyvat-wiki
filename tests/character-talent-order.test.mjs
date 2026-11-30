import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { orderCharacterTalents } from "../scripts/lib/character-talent-order.mjs";

const cases = {
  10000002: ["神里流·霜灭", "神里流·霰步"],
  10000041: ["星命定轨", "虚实流动"],
  10000105: ["黯声回响", "特殊跳跃"],
  10000107: ["诸曜饬令", "茜特菈莉特殊跳跃"],
  10000143: ["致礼·献予女皇陛下", "薇斯纳闪避", "薇斯纳跳跃"],
};

test("movement actions follow the elemental burst, including after a fresh import", () => {
  for (const [id, [burst, ...moves]] of Object.entries(cases)) {
    const detail = JSON.parse(readFileSync(`app/data/details/characters/${id}.json`, "utf8"));
    const section = detail.sections.find((item) => item.title === "天赋与技能");
    const names = section.blocks.map((item) => item.title);
    assert.deepEqual(names.slice(2, 3 + moves.length), [burst, ...moves], detail.name);
    const old = section.blocks.splice(3, moves.length);
    section.blocks.splice(2, 0, ...old);
    orderCharacterTalents(detail);
    assert.deepEqual(section.blocks.map((item) => item.title), names, detail.name);
    const reordered = structuredClone(detail);
    orderCharacterTalents(detail);
    assert.deepEqual(detail, reordered, detail.name);
  }
});

import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { applyCharacterHexereiTalent, hexereiSupplementIds } from "../scripts/lib/character-hexerei-talents.mjs";

const readDetail = (id) => JSON.parse(readFileSync(`app/data/details/characters/${id}.json`, "utf8"));
const expected = {
  10000020: "魔女的前夜礼·苍雷奔涌",
  10000022: "魔女的前夜礼·颂时风若",
  10000029: "魔女的前夜礼·火花魔法",
  10000031: "魔女的前夜礼·宵世幻奏",
  10000038: "魔女的前夜礼·白芒之书",
  10000041: "魔女的前夜礼·天步真原",
  10000043: "魔女的前夜礼·七循之理",
  10000123: "魔女的前夜礼·升华赞歌",
  10000128: "魔女的前夜礼·重光临晨",
  10000129: "魔女的前夜礼·不愈之刺",
  10000131: "魔女的前夜礼·光自暗来",
  10000132: "魔女的前夜礼·寻魔之誓",
};

test("every known Hexerei character has its special talent", () => {
  for (const [id, title] of Object.entries(expected)) {
    const detail = readDetail(id);
    const matching = detail.sections[0].blocks.filter((block) => block.title === title);
    assert.equal(matching.length, 1, detail.name);
    assert.match(matching[0].description, /魔导·秘仪/, detail.name);
    assert(existsSync(`public${matching[0].image}`), detail.name);
  }
});

test("supplement is restored after sync and does not duplicate or replace upstream entries", () => {
  for (const id of hexereiSupplementIds) {
    const detail = readDetail(id);
    const title = expected[id];
    const section = detail.sections[0];
    section.blocks = section.blocks.filter((block) => block.title !== title);
    applyCharacterHexereiTalent(detail);
    const restored = structuredClone(detail);
    applyCharacterHexereiTalent(detail);
    assert.deepEqual(detail, restored);
    const talent = section.blocks.find((block) => block.title === title);
    talent.description = "upstream";
    applyCharacterHexereiTalent(detail);
    assert.equal(talent.description, "upstream");
  }
});

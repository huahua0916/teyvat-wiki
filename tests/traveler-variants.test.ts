import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { expandTravelerEntries, travelerMaterialElements, variantElement } from "../app/utils/traveler-variants.ts";
import type { Entry, Detail, ResourceDetail } from "../app/types.ts";

test("traveler catalog entries correspond to the available detail variants", () => {
  const catalog = JSON.parse(readFileSync(new URL("../app/data/catalog.json", import.meta.url), "utf8")) as { entries: Entry[] };
  const expanded = expandTravelerEntries(catalog.entries);
  for (const id of ["10000005", "10000007"]) {
    const detail = JSON.parse(readFileSync(new URL(`../app/data/details/characters/${id}.json`, import.meta.url), "utf8")) as Detail;
    const cards = expanded.filter((entry) => entry.id === id && entry.kind === "characters");
    assert.deepEqual(cards.map((card) => card.element), detail.variants!.map((variant) => variantElement(variant.name)));
    assert(cards.every((card) => card.variantElement === card.element && card.name.includes(`（${card.element}）`)));
    assert.equal(cards.find((card) => card.element === "冰")?.releaseVersion, "7.0");
    assert.equal(cards.find((card) => card.element === "火")?.releaseVersion, "5.3");
    assert.equal(detail.subtitle, "旅行者");
    for (const variant of detail.variants!) {
      const talents = variant.sections[0]!.blocks;
      assert.equal(talents.filter((block) => block.title.startsWith("异邦的")).length, 1);
      const charged = talents[0]!.attributes!.find((row) => row.label === "重击伤害")!;
      assert.equal(charged.values[0], id === "10000005" ? "55.9%+60.7%" : "55.9%+72.2%");
    }
  }
  assert(!expanded.some((entry) => ["10000005", "10000007"].includes(entry.id) && entry.element === "无"));
});

test("enemy drops distinguish shared ascension, elemental talents and Geo's shared normal attack", () => {
  for (const id of ["10000005", "10000007"]) {
    const detail = JSON.parse(readFileSync(new URL(`../app/data/details/characters/${id}.json`, import.meta.url), "utf8")) as Detail;
    assert.equal(travelerMaterialElements(detail, ["112005", "112006", "112007"]), "all");
    for (const [first, expected] of [
      [112008, ["风", "岩"]], [112011, ["岩"]], [112044, ["雷"]], [112059, ["草"]],
      [112080, ["水"]], [112104, ["火"]], [112149, ["冰"]], [112002, []],
    ] as const) {
      for (let grade = 0; grade < 3; grade++)
        assert.deepEqual(travelerMaterialElements(detail, [String(first + grade)]), expected);
    }
  }
});

test("talent book grades link only the traveler elements that consume that grade", () => {
  // The Traveler uses Freedom at all three grades, but only Guide and Philosophies of Resistance.
  for (const [id, expected] of [
    [104301, ["风", "岩"]], [104302, ["风", "岩"]], [104303, ["风", "岩"]],
    [104304, []], [104305, ["风", "岩"]], [104306, ["风", "岩"]],
  ] as const) {
    const book = JSON.parse(readFileSync(new URL(`../app/data/resources/materials/${id}.json`, import.meta.url), "utf8")) as ResourceDetail;
    for (const traveler of ["10000005", "10000007"]) {
      const usage = book.usedBy?.find(link => link.kind === "characters" && link.id === traveler);
      if (expected.length) assert.deepEqual(usage?.travelerElements, expected);
      else assert.equal(usage, undefined);
    }
  }
});

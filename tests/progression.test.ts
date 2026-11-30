import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import {
  calculateProgression,
  growthStates,
  mergeMaterials,
} from "../app/utils/progression.ts";
import type { Detail } from "../app/types.ts";
import type {
  ExperienceData,
  GrowthRange,
  GrowthSource,
} from "../app/utils/progression.ts";
const json = (path: string) =>
  JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const xp: ExperienceData = json("../app/data/progression.json");
const detail: Detail = json("../app/data/details/characters/10000037.json");
const ganyu: GrowthSource = {
  kind: "characters",
  rarity: 5,
  materials: detail.materials,
  talents: detail.growthTalents!,
};
const full: GrowthRange = {
  from: { level: 1, ascension: 0 },
  to: { level: 90, ascension: 6 },
  enabled: true,
};
const talents = () => [0, 1, 2].map(() => ({ from: 1, to: 10, enabled: true }));
const count = (result: ReturnType<typeof calculateProgression>, id: string) =>
  result.items.find((x) => x.id === id)?.count || 0;
test("Ganyu 1–90 and triple crown matches official HoYoLAB calculator totals", () => {
  const result = calculateProgression(ganyu, full, talents(), xp);
  assert.deepEqual(result.issues, []);
  assert.equal(result.exp, 8362650);
  for (const [id, value] of Object.entries({
    "202": 7050030,
    "104003": 419,
    "104319": 3,
    "100031": 168,
    "113010": 46,
    "113015": 18,
    "104313": 9,
    "104314": 63,
    "104315": 114,
    "112038": 36,
    "112039": 96,
    "112040": 129,
    "104161": 1,
    "104162": 9,
    "104163": 9,
    "104164": 6,
  }))
    assert.equal(count(result, id), value, id);
  assert.equal(result.items.length, 16);
});
test("same-level ascension includes only the uncompleted breakthrough", () => {
  const result = calculateProgression(
    ganyu,
    {
      from: { level: 80, ascension: 5 },
      to: { level: 80, ascension: 6 },
      enabled: true,
    },
    [],
    xp,
  );
  assert.equal(result.exp, 0);
  assert.equal(count(result, "202"), 120000);
  assert.equal(count(result, "113010"), 20);
  assert.equal(count(result, "104003"), 0);
});
test("80 ascended to 90 excludes already-paid breakthrough materials", () => {
  const result = calculateProgression(
    ganyu,
    {
      from: { level: 80, ascension: 6 },
      to: { level: 90, ascension: 6 },
      enabled: true,
    },
    [],
    xp,
  );
  assert.equal(result.exp, 3423125);
  assert.equal(count(result, "202"), 684625);
  assert.equal(count(result, "113010"), 0);
});
test("each talent has an independent start and end, and disabled ranges do not count", () => {
  const result = calculateProgression(
    ganyu,
    { ...full, from: { level: 90, ascension: 6 }, enabled: false },
    [
      { from: 9, to: 10, enabled: true },
      { from: 1, to: 10, enabled: false },
      { from: 8, to: 8, enabled: true },
    ],
    xp,
  );
  assert.equal(count(result, "202"), 700000);
  assert.equal(count(result, "104319"), 1);
  assert.equal(count(result, "113015"), 2);
  assert.equal(count(result, "104315"), 16);
  assert.equal(count(result, "104003"), 0);
});
test("equal states and equal talents return zero cost", () => {
  const result = calculateProgression(
    ganyu,
    { ...full, to: full.from },
    [{ from: 1, to: 1, enabled: true }],
    xp,
  );
  assert.deepEqual(result.items, []);
  assert.deepEqual(result.issues, []);
});
test("rank caps, backwards ranges and invalid breakthrough states are rejected", () => {
  assert(
    calculateProgression(
      ganyu,
      { ...full, to: { level: 80, ascension: 5 } },
      talents(),
      xp,
    ).issues.length,
  );
  for (const levels of [
    { ...full, from: full.to, to: full.from },
    { ...full, to: { level: 21, ascension: 0 } },
  ])
    assert(calculateProgression(ganyu, levels, [], xp).issues.length);
});
test("source gaps do not silently produce partial totals", () => {
  const result = calculateProgression(
    {
      ...ganyu,
      materials: ganyu.materials.filter(
        (x) => x.level !== 6 || x.type !== "ascension",
      ),
    },
    full,
    [],
    xp,
  );
  assert(result.issues.length);
  assert.deepEqual(result.items, []);
});
test("five-star weapon experience and low-rarity level caps", () => {
  const bow: Detail = json("../app/data/details/weapons/15502.json");
  const result = calculateProgression(
    { kind: "weapons", rarity: 5, materials: bow.materials, talents: [] },
    full,
    [],
    xp,
  );
  assert.deepEqual(result.issues, []);
  assert.equal(result.exp, 9064450);
  assert.equal(count(result, "104013"), 907);
  assert.equal(count(result, "202"), 1131445);
  const low = growthStates("weapons", 2);
  assert.equal(low.at(-1)?.value, "70:4");
  assert(!low.some((x) => x.value === "70:5"));
});
test("arbitrary level ranges and equivalent experience rounding", () => {
  const result = calculateProgression(
    ganyu,
    { ...full, to: { level: 2, ascension: 0 } },
    [],
    xp,
  );
  assert.equal(result.exp, 1000);
  assert.equal(count(result, "104003"), 1);
  assert.equal(count(result, "202"), 200);
});
test("material aggregation uses IDs, preserves source objects and rejects invalid counts", () => {
  const input = {
    id: "1",
    name: "material",
    image: "/images/example.png",
    count: 4,
  };
  assert.equal(mergeMaterials([input, input])[0]?.count, 8);
  assert.equal(input.count, 4);
  assert.throws(() => mergeMaterials([{ ...input, count: NaN }]));
});

test("Geo Traveler uses Anemo normal-attack costs and Liyue skill costs", () => {
  const traveler: Detail = json("../app/data/details/characters/10000005.json");
  const geo = traveler.variants!.find((v) => v.name === "旅行者 (岩元素)")!;
  const result = calculateProgression(
    {
      kind: "characters",
      rarity: 5,
      materials: traveler.materials,
      talents: geo.growthTalents!,
    },
    {
      from: { level: 40, ascension: 2 },
      to: { level: 40, ascension: 2 },
      enabled: false,
    },
    [
      { from: 1, to: 2, enabled: true },
      { from: 1, to: 2, enabled: true },
      { from: 1, to: 1, enabled: true },
    ],
    xp,
  );
  assert.deepEqual(result.issues, []);
  assert.equal(count(result, "104301"), 3);
  assert.equal(count(result, "104310"), 3);
  assert.equal(count(result, "202"), 25000);
});
test("Pyro Traveler uses four Cornerstones per talent, not six boss drops", () => {
  const traveler: Detail = json("../app/data/details/characters/10000005.json");
  const pyro = traveler.variants!.find((v) => v.name === "旅行者 (火元素)")!;
  const result = calculateProgression(
    {
      kind: "characters",
      rarity: 5,
      materials: traveler.materials,
      talents: pyro.growthTalents!,
    },
    { ...full, enabled: false },
    talents(),
    xp,
  );
  assert.equal(count(result, "113063"), 12);
  assert.equal(count(result, "104319"), 3);
});

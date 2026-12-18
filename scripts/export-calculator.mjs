import db from "./lib/source-db.mjs";
import { readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
const { version } = createRequire(import.meta.url)("genshin-db/package.json");
db.setOptions({
  resultLanguage: "ChineseSimplified",
  queryLanguages: ["ChineseSimplified", "English"],
});
const ranges = [
  [1, 20],
  [20, 40],
  [40, 50],
  [50, 60],
  [60, 70],
  [70, 80],
  [80, 90],
];
const states = (item, maxAscension = 6) =>
  ranges
    .slice(0, maxAscension + 1)
    .flatMap(([min, max], ascension) =>
      Array.from({ length: max - min + 1 }, (_, i) =>
        item.stats(min + i, ascension),
      ),
    );
const ganyu = db.characters("甘雨");
const talent = db.talents("甘雨");
const options = { matchCategories: true, verboseCategories: true };
const weapons = db.weapons("names", options);
const bows = weapons.filter((w) => w.weaponType === "WEAPON_BOW");
const legacySets = {
  15003: "wanderer",
  14001: "blizzard",
  15019: "shimenawa",
  15001: "gladiator",
  15007: "noblesse",
  15020: "emblem",
};
const clean = (text) => (text || "").replace(/<[^>]*>/g, "");
const archive = JSON.parse(await readFile(new URL("../app/data/catalog.json", import.meta.url), "utf8"));
const weaponImages = new Map(archive.entries.filter(entry => entry.kind === "weapons").map(entry => [Number(entry.id), entry.image]));
const data = {
  source: `genshin-db@${version}`,
  supplement: archive.meta.supplement,
  rulesVersion: 2,
  character: { id: ganyu.id, name: ganyu.name, states: [...states(ganyu), ...[95, 100].map(level => ganyu.stats(level, 6))] },
  talents: Object.fromEntries(
    ["combat1", "combat2", "combat3"].map((key) => [
      key,
      talent[key].attributes.parameters,
    ]),
  ),
  weapons: bows
    .sort((a, b) => b.rarity - a.rarity || a.id - b.id)
    .map((w) => ({
      id: w.id,
      name: w.name,
      image: weaponImages.get(w.id),
      passiveName: w.effectName || "",
      rarity: w.rarity,
      stat: w.mainStatType || "",
      maxAscension: w.rarity <= 2 ? 4 : 6,
      maxRefinement: w.r2 ? 5 : 1,
      states: states(w, w.rarity <= 2 ? 4 : 6),
      refinements: Array.from(
        { length: w.r2 ? 5 : 1 },
        (_, i) => clean(w[`r${i + 1}`]?.description) || "无武器被动。",
      ),
    })),
  sets: db
    .artifacts("names", options)
    .sort((a, b) => a.id - b.id)
    .map((s) => ({
      id: legacySets[s.id] || String(s.id),
      catalogId: s.id,
      name: s.name,
      rarity: Math.max(...s.rarityList),
      one: clean(s.effect1Pc),
      two: clean(s.effect2Pc),
      four: clean(s.effect4Pc),
      slots: ["flower", "plume", "sands", "goblet", "circlet"].flatMap(
        (slot, i) => (s[slot] ? [i] : []),
      ),
    })),
};
await writeFile(
  new URL("../app/calculator/data.json", import.meta.url),
  JSON.stringify(data),
);
console.log(
  `Calculator data: ${data.character.states.length} character states, ${data.weapons.length} bows, ${data.sets.length} artifact sets. Raw precision retained.`,
);

// The showcase also displays non-bow weapons. Many weapons share the same base attack curve.
const byId = {};
const curves = [];
const curveIds = new Map();
for (const weapon of weapons) {
  const curve = Object.fromEntries(states(weapon, weapon.rarity <= 2 ? 4 : 6).map(state =>
    [state.level + "/" + state.ascension, Number(state.attack.toFixed(1))]));
  const key = JSON.stringify(curve);
  if (!curveIds.has(key)) {
    curveIds.set(key, curves.length);
    curves.push(curve);
  }
  byId[weapon.id] = curveIds.get(key);
}
await writeFile(
  new URL("../app/data/showcase-weapon-attack.json", import.meta.url),
  JSON.stringify({byId, curves}) + "\n",
);

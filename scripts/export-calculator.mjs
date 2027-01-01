import db from "./lib/source-db.mjs";
import { exportCombatTalents } from "./lib/combat-talents.mjs";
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
await exportCombatTalents(archive);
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

// The loadout editor needs every level, including both sides of each ascension.
// Reuse identical growth curves across characters, weapons and secondary stats.
const growth = [];
const indices = new Map();
function curve(rows, key) {
  const values = rows.map(row => Number(row[key].toFixed(6)));
  const signature = JSON.stringify(values);
  if (!indices.has(signature)) {
    indices.set(signature, growth.length);
    growth.push(values);
  }
  return indices.get(signature);
}
function energyCost(name) {
  const burst = db.talents(name, { matchCategories: false })?.combat3?.attributes;
  const cost = burst?.labels.find(label => label.startsWith("元素能量|"))?.match(/\{(param\d+)/)?.[1];
  return cost ? burst.parameters[cost][0] : 0;
}
const travelerElements = archive.entries.find(entry => entry.kind === "characters" && entry.variantElements)?.variantElements || [];
const travelerEnergy = Object.fromEntries(travelerElements.map(element => [element, energyCost(`旅行者 (${element}元素)`)]));
const characters = {};
for (const character of db.characters("names", options)) {
  const rows = data.character.states.map(({ level, ascension }) => character.stats(level, ascension));
  characters[character.id] = {
    hp: curve(rows, "hp"), atk: curve(rows, "attack"), def: curve(rows, "defense"),
    stat: character.substatType, bonus: curve(rows, "specialized"),
    region: character.region || "", energy: energyCost(character.name),
  };
}
// Refinement tables are not always linear. Retain the exact values at each rank,
// flattening slash-separated tiers, e.g. "8/16/28%" becomes [8, 16, 28].
function passiveRank(weapon, rank) {
  const effect = weapon[`r${rank}`];
  const description = clean(effect.description);
  const numbers = effect.values?.length ? effect.values : description.match(/\d+(?:\.\d+)?%/g) || [];
  const values = numbers.flatMap(value => value.split("/").map(parseFloat));
  if (!values.every(Number.isFinite)) throw new Error(`Invalid passive values: ${weapon.name} R${rank}`);
  return { description, values };
}
const equipment = {};
for (const weapon of weapons) {
  const rows = states(weapon, weapon.rarity <= 2 ? 4 : 6);
  equipment[weapon.id] = {
    atk: curve(rows, "attack"), stat: weapon.mainStatType || "", bonus: curve(rows, "specialized"),
    maxRefinement: weapon.r2 ? 5 : 1,
    passiveName: weapon.effectName || "",
    ranks: weapon.r1 ? Array.from({ length: weapon.r2 ? 5 : 1 }, (_, i) => passiveRank(weapon, i + 1)) : [],
  };
}
await writeFile(
  new URL("../app/calculator/loadout-stats.json", import.meta.url),
  JSON.stringify({ characters, travelerEnergy, equipment, growth }) + "\n",
);

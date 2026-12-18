// Export the pinned game tables used by the enemy archive from ExcelBinOutput.
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import db from "./lib/source-db.mjs";

const root = process.argv[2];
if (!root) throw new Error("Pass a 7.3 ExcelBinOutput directory");
const read = async name => JSON.parse(await readFile(join(root, name + "ExcelConfigData.json"), "utf8"));
const [monsters, codex, growth, dungeons] = await Promise.all(["Monster", "AnimalCodex", "MonsterCurve", "Dungeon"].map(read));
const actors = new Map(monsters.map(row => [row.id, row]));
const descriptions = new Map(codex.filter(row => row.type === "CODEX_MONSTER" && !row.isDisuse).map(row => [row.id, row.describeId]));
db.setOptions({ resultLanguage: "ChineseSimplified" });
const entries = db.enemies("names", { matchCategories: true, verboseCategories: true });
// Same-name wildlife models share one page in the source encyclopedia.
const alternateModels = new Map([
  [26151101, 26151001], [26152201, 26152101], [26154201, 26154101],
  [26155201, 26155101], [26155301, 26155101], [26156201, 26156101], [26157201, 26157101],
]);
const published = new Set(entries.map(enemy => enemy.id));
for (const id of descriptions.keys()) {
  if (!published.has(id) && !published.has(alternateModels.get(id))) throw new Error("Missing source enemy for codex ID " + id);
}
const elements = { 物理: "physical", 火: "fire", 水: "water", 雷: "elec", 冰: "ice", 风: "wind", 岩: "rock", 草: "grass" };
const stats = { hp: ["hpBase", "FIGHT_PROP_BASE_HP"], attack: ["attackBase", "FIGHT_PROP_BASE_ATTACK"], defense: ["defenseBase", "FIGHT_PROP_BASE_DEFENSE"] };
const records = {}, curves = {};
function attributesOf(actor) {
  const attributes = {};
  for (const [key, [base, property]] of Object.entries(stats)) {
    const curve = actor.propGrowCurves.find(row => row.type === property)?.growCurve;
    if (!curve || !Number.isFinite(actor[base])) throw new Error("Missing attribute " + actor.id + "/" + key);
    attributes[key] = [actor[base], curve];
    if (!curves[curve]) curves[curve] = growth.filter(row => row.level <= 104).map((row, index) => {
      const item = row.curveInfos.find(info => info.type === curve);
      if (row.level !== index + 1 || item?.arith !== "ARITH_MULTI" || !Number.isFinite(item.value)) throw new Error("Invalid curve " + curve);
      return item.value;
    });
  }
  return attributes;
}
for (const enemy of entries) {
  // An archive ID may match a summon, another monster, or no actor at all.
  const actor = [actors.get(enemy.id), actors.get(enemy.monsterId)].find(row =>
    row && row.describeId === descriptions.get(enemy.id) && row.hpBase > 0 &&
    Object.values(stats).every(([, prop]) => row.propGrowCurves?.some(item => item.type === prop && item.growCurve))
  );
  if (!actor) throw new Error("Missing monster template for " + enemy.name);
  records[enemy.id] = { actorId: actor.id, attributes: attributesOf(actor), resistances: Object.fromEntries(Object.entries(elements)
    .map(([element, field]) => [element, Math.round(100 * (actor[field + "SubHurt"] ?? 0))])) };
}
// Playable weekly encounters. The codex and the domain preview sometimes point to
// a story actor or just the last health bar. Each entry below is a separate boss HP bar.
const weeklyEncounters = [
  [29010101, 1001, [[29010104, "本体"]]],
  [29030101, 1003, [[29030104, "第一阶段"], [29030105, "第二阶段"], [29030106, "第三阶段"]]],
  [29040101, 1004, [[29040101, "本体"]]],
  [29050101, 1005, [[29050103, "第一阶段"], [29050104, "第二阶段"]]],
  [29060201, 1006, [[29060203, "本体"]]],
  [29070101, 1007, [[29070103, "第一阶段"], [29070104, "第二阶段"]]],
  [29080101, 1008, [[29080103, "第一阶段"], [29080104, "第三阶段"]]],
  [29090101, 1009, [[29090101, "巨鲸本体"]]],
  [29091001, 1010, [[29100102, "第一阶段"], [29100104, "第二阶段"]]],
  [29091101, 1011, [[29110101, "本体"]]],
  [29122000, 1012, [[29120101, "王棋"], [29120201, "后棋"], [29121101, "升扬之王"], [29121201, "升华之后"]]],
  [29130201, 1013, [[29130202, "本体"]]],
  [29150101, 1014, [[29150101, "第一阶段"], [29150102, "第二阶段"]]],
  [29170101, 1015, [[29170103, "本体"]]],
];
const bossDomains = Map.groupBy(dungeons.filter(row =>
  row.type === "DUNGEON_BOSS" && row.stateType === "DUNGEON_STATE_RELEASE"), row => row.serialId);
for (const [id, serialId, bars] of weeklyEncounters) {
  const domains = bossDomains.get(serialId);
  if (!domains?.length) throw new Error("Missing weekly domain " + serialId);
  // Weekly Azhdaha rotations have the same difficulties and stats.
  const levels = [...new Set(domains.map(row => {
    const level = 1 + row.levelRevise;
    if (level !== row.showLevel) throw new Error("Unexpected monster level in domain " + row.id);
    return level;
  }))].sort((a, b) => a - b);
  records[id].trounce = {
    serialId, levels,
    forms: bars.map(([actorId, name]) => ({ name, actorId, attributes: attributesOf(actors.get(actorId)) })),
  };
}
const source = "https://gitlab.com/Dimbreath/animegamedata2/-/tree/6e217d1791464f5ed4b1d821aa4ab61018dbb3ce/ExcelBinOutput";
await writeFile("scripts/data/enemy-templates-7.3.json", JSON.stringify({ source, curves, records }));

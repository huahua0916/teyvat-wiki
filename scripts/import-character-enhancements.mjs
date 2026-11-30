// Convert a reviewed Project Amber 7.2 snapshot into the small, offline
// supplement consumed by sync-data. Input files are named <character-id>.json.
import { readdir, readFile, writeFile } from "node:fs/promises";

const input = process.argv[2];
if (!input) throw new Error("Usage: node scripts/import-character-enhancements.mjs <snapshot-directory>");
const files = (await readdir(input)).filter((name) => /^\d+\.json$/.test(name));
const characters = {};
for (const file of files.sort()) {
  const response = JSON.parse(await readFile(`${input}/${file}`, "utf8"));
  const data = response.data;
  if (response.response !== 200 || String(data?.id) !== file.replace(".json", ""))
    throw new Error(`Invalid character response: ${file}`);
  const talents = Object.values(data.talent).map((talent) => ({
    name: talent.name,
    icon: talent.icon,
    description: talent.descriptionBuff || talent.description,
    ...(talent.promote ? { promote: Object.values(talent.promote)
      .filter((level) => level.level <= 15)
      .sort((a, b) => a.level - b.level)
      .map(({ level, description, params }) => ({ level, description, params })) } : {}),
  }));
  const constellations = Object.values(data.constellation).map((item) => ({
    name: item.name,
    description: item.descriptionBuff || item.description,
  }));
  if (!talents.length || constellations.length !== 6)
    throw new Error(`Incomplete character response: ${data.name}`);
  characters[data.id] = { name: data.name, unlockRequired: data.buff === true, talents, constellations };
}
await writeFile("scripts/data/character-enhancements-7.2.json", JSON.stringify({
  source: "https://gi.yatta.moe/api/v2/chs/avatar/",
  version: "7.2 (72F1)",
  characters,
}));
console.log(`Imported ${Object.keys(characters).length} character snapshots.`);

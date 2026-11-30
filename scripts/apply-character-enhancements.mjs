import { readFile, writeFile } from "node:fs/promises";
import { applyCharacterEnhancement, enhancedCharacterIds } from "./lib/character-enhancements.mjs";

for (const id of enhancedCharacterIds) {
  const path = `app/data/details/characters/${id}.json`;
  const detail = JSON.parse(await readFile(path, "utf8"));
  await writeFile(path, JSON.stringify(applyCharacterEnhancement(detail)));
}
console.log(`Updated ${enhancedCharacterIds.length} character details.`);

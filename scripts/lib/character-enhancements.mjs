import snapshot from "../data/character-enhancements-7.2.json" with { type: "json" };
import { cleanDescription, descriptionTerms } from "./description-terms.mjs";
import { orderCharacterTalents } from "./character-talent-order.mjs";

function formatAttributes(talent, characterId) {
  const levels = talent.promote;
  if (!levels?.length) return undefined;
  return levels[0].description.flatMap((raw, index) => {
    if (!raw) return [];
    // The source contains both the original and enhanced cooldown for Qiqi.
    if (characterId === "10000035" && talent.name === "仙法·寒病鬼差" && raw.includes("{param7:")) return [];
    const [label] = raw.split("|");
    return [{
      label: cleanDescription(label),
      values: levels.map((level) => {
        const row = level.description[index];
        if (!row || row.split("|")[0] !== label) throw new Error(`Talent attribute mismatch: ${talent.name} ${label}`);
        // The source sometimes drops decimal places at higher levels; retain
        // the first-level template so the displayed scaling stays precise.
        const template = raw.slice(raw.indexOf("|") + 1);
        return cleanDescription(template.replace(/\{param(\d+):([A-Z0-9]+)\}/g, (_, number, format) => {
          const value = level.params[Number(number) - 1];
          if (!Number.isFinite(value)) throw new Error(`Missing ${talent.name} ${number} at level ${level.level}`);
          const percent = format.endsWith("P");
          const decimals = Number(format.match(/F(\d+)/)?.[1] ?? 0);
          return `${(value * (percent ? 100 : 1)).toFixed(decimals)}${percent ? "%" : ""}`;
        }));
      }),
    }];
  });
}

/** Apply only the reviewed character snapshot; retain growth costs and metadata. */
export function applyCharacterEnhancement(detail) {
  const source = snapshot.characters[String(detail.id)];
  if (detail.kind !== "characters" || !source) return detail;
  if (detail.name !== source.name) throw new Error(`Character identity mismatch: ${detail.id}`);
  detail.enhancement = {
    unlockRequired: source.unlockRequired,
    source: `${snapshot.source}${detail.id}`,
    version: snapshot.version,
  };
  const talentSection = detail.sections.find((section) => section.title === "天赋与技能");
  const constellationSection = detail.sections.find((section) => section.title === "命之座");
  if (!talentSection || !constellationSection) throw new Error(`Missing sections: ${detail.name}`);
  const oldTalents = new Map(talentSection.blocks.map((block) => [block.title, block]));
  for (const old of oldTalents.keys()) {
    if (!source.talents.some((talent) => talent.name === old)) throw new Error(`Unmatched talent: ${detail.name} ${old}`);
  }
  talentSection.blocks = source.talents.map((talent) => {
    const old = oldTalents.get(talent.name);
    const attributes = formatAttributes(talent, String(detail.id));
    return {
      ...old,
      title: talent.name,
      ...(!old && talent.icon ? { image: `/images/assets/${talent.icon}.png` } : {}),
      description: cleanDescription(talent.description),
      descriptionTerms: descriptionTerms(talent.description),
      ...(attributes ? { attributes } : {}),
    };
  });
  if (constellationSection.blocks.length !== source.constellations.length) throw new Error(`Constellation count mismatch: ${detail.name}`);
  constellationSection.blocks = source.constellations.map((item, index) => {
    const old = constellationSection.blocks[index];
    if (old.title !== `${index + 1} 命 · ${item.name}`) throw new Error(`Constellation mismatch: ${detail.name} ${item.name}`);
    return { ...old, description: cleanDescription(item.description), descriptionTerms: descriptionTerms(item.description) };
  });
  return orderCharacterTalents(detail);
}

export const enhancedCharacterIds = Object.keys(snapshot.characters);

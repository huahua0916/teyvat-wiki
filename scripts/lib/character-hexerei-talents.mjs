import supplement from "../data/character-hexerei-talents.json" with { type: "json" };

// Keep reviewed special talents through future imports without replacing
// an upstream talent that is already present.
export function applyCharacterHexereiTalent(detail) {
  const extra = supplement.characters[String(detail.id)];
  if (detail.kind !== "characters" || !extra) return detail;
  if (detail.name !== extra.name) throw new Error(`Character identity mismatch: ${detail.id}`);
  const section = detail.sections.find((item) => item.title === "天赋与技能");
  if (!section) throw new Error(`Missing talent section: ${detail.name}`);
  const image = `/images/assets/${extra.icon}.png`;
  const existing = section.blocks.find((block) => block.title === extra.title);
  if (existing) existing.image ||= image;
  else section.blocks.push({ title: extra.title, image, description: extra.description, descriptionTerms: [] });
  return detail;
}

export const hexereiSupplementIds = Object.keys(supplement.characters);

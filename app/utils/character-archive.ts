import type { Detail, Entry, Variant } from "../types";

type Sections = Detail["sections"];
type OtherSection = { index: number; section: Sections[number] };
type Growth = Pick<Variant, "materials" | "growthTalents"> & { otherSections?: OtherSection[] };

export type CharacterCore = Pick<Detail, "subtitle" | "info" | "stats" | "enhancement" | "talentSprite" | "sections"> & {
  variants?: Pick<Variant, "name" | "sections">[];
};
export type CharacterGrowth = Growth & Pick<Detail, "growthFamilies"> & {
  variants?: (Growth & Pick<Variant, "name">)[];
};

function isCoreSection(section: Sections[number]) {
  return section.title === "天赋与技能" || section.title === "命之座";
}

export function characterCore(detail: Detail): CharacterCore {
  const { subtitle, info, stats, talentSprite, enhancement, sections, variants } = detail;
  return {
    subtitle, info, stats, talentSprite, enhancement, sections: sections.filter(isCoreSection),
    variants: variants?.map(v => ({ name: v.name, sections: v.sections.filter(isCoreSection) })),
  };
}

function growthFields({ materials, growthTalents, sections }: Pick<Detail, "materials" | "growthTalents" | "sections">): Growth {
  const otherSections = sections.flatMap((section, index) => isCoreSection(section) ? [] : [{ index, section }]);
  return { materials, growthTalents, otherSections: otherSections.length ? otherSections : undefined };
}

export function characterGrowth(detail: Detail): CharacterGrowth {
  return {
    ...growthFields(detail), growthFamilies: detail.growthFamilies,
    variants: detail.variants?.map(v => ({ name: v.name, ...growthFields(v) })),
  };
}

function withGrowth(sections: Sections, growth?: Growth) {
  if (growth?.otherSections?.length) {
    sections = [...sections];
    for (const { index, section } of growth.otherSections) sections.splice(index, 0, section);
  }
  return { sections, materials: growth?.materials ?? [], growthTalents: growth?.growthTalents };
}

export function assembleCharacter(entry: Entry, core: CharacterCore, growth?: CharacterGrowth): Detail {
  return {
    ...entry, ...core, ...withGrowth(core.sections, growth), growthFamilies: growth?.growthFamilies,
    variants: core.variants?.map(v => ({
      name: v.name, ...withGrowth(v.sections, growth?.variants?.find(item => item.name === v.name)),
    })),
  };
}

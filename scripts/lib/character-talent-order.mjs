// Some source records put alternative sprint/jump actions ahead of the burst.
// The growth data identifies the three main combat talents without relying on
// translated action names, so keep movement actions immediately after them.
export function orderCharacterTalents(detail) {
  const variants = detail.variants?.length ? detail.variants : [detail];
  for (const variant of variants) {
    const [normal, skill, burst] = (variant.growthTalents || []).map((talent) => talent.name);
    const section = variant.sections?.find((item) => item.title === "天赋与技能");
    if (!normal || !skill || !burst || !section) continue;
    const blocks = section.blocks;
    const burstIndex = blocks.findIndex((block) => block.title === burst);
    const normalIndex = blocks.findIndex((block) => block.title === normal);
    const skillIndex = blocks.findIndex((block) => block.title === skill);
    if (normalIndex < 0 || skillIndex < 0 || burstIndex < 0 || normalIndex > burstIndex || skillIndex > burstIndex) continue;
    const extra = blocks.slice(0, burstIndex).filter((block) => block.title !== normal && block.title !== skill);
    if (!extra.length) continue;
    section.blocks = [
      ...blocks.slice(0, burstIndex).filter((block) => block.title === normal || block.title === skill),
      blocks[burstIndex],
      ...extra,
      ...blocks.slice(burstIndex + 1),
    ];
  }
  return detail;
}

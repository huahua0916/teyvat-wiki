import supplement from "../data/character-archive-supplement-7.2.json" with { type: "json" };
import { cleanDescription, descriptionTerms } from "./description-terms.mjs";
import { attributes } from "./talent-attributes.mjs";

const skillBlock = (talent, description = talent.description) => ({
  title: talent.name,
  image: `/images/assets/${talent.icon}.png`,
  description: cleanDescription(description),
  descriptionTerms: descriptionTerms(description),
  ...(talent.attributes ? { attributes: attributes(talent.attributes) } : {}),
});

function completeTraveler(detail) {
  detail.subtitle = "旅行者";
  for (const variant of detail.variants) {
    const element = variant.name.match(/([风岩雷草水火冰])元素/)?.[1];
    const passive = supplement.travelerPassives[element];
    if (!passive) throw new Error(`Missing traveler talent for ${variant.name}`);
    const talents = variant.sections.find((section) => section.title === "天赋与技能").blocks;
    if (!talents.some((talent) => talent.title === passive.name)) {
      const description = [
        "完成魔神任务「空月之歌」第八幕后解锁。",
        passive.description,
        supplement.travelerResonance,
      ].join("\n\n");
      talents.push(skillBlock(passive, description));
    }
    if (detail.id === "10000005") {
      const charged = talents[0].attributes.find((row) => row.label === "重击伤害");
      if (!charged) throw new Error(`Missing charged attack for ${variant.name}`);
      charged.values = supplement.aetherChargedAttack.map((hits) =>
        hits.map((value) => `${(value * 100).toFixed(1)}%`).join("+"),
      );
    }
  }
}

export const isManekin = (id) => ["10000117", "10000118"].includes(String(id));

export function applyCharacterArchiveSupplement(detail, entry) {
  if (detail.kind !== "characters") return;
  if (detail.variants?.length) completeTraveler(detail);
  const constellation = supplement.constellationNames[detail.id];
  if (constellation) {
    detail.info.find((info) => info.label === "命之座").value = constellation;
  }
  if (isManekin(detail.id)) {
    entry.hidden = detail.hidden = true;
    detail.subtitle = "千星奇域";
    detail.element = entry.element = "";
    entry.tags = detail.tags = detail.tags.filter((tag) => tag !== "无");
    detail.info = detail.info.filter((info) =>
      !["元素", "元素属性", "命之座"].includes(info.label) && info.value !== "——",
    );
    detail.info.push(
      { label: "元素属性", value: "与旅行者当前元素一致" },
      { label: "命之座", value: "无" },
    );
    detail.sections = [
      { title: "天赋与技能", blocks: supplement.manekinTalents.map((talent) => skillBlock(talent)) },
      { title: "养成方式", blocks: [{
        title: "突破与等级",
        description: "奇偶使用「突破且升级」提升等级。首次提升需要千星奇域达到 10 级；满足对应条件后可直接升至该突破阶段的等级上限。完成第 2 阶突破后，天赋等级随突破提升，无需消耗普通角色的突破或天赋材料。",
      }] },
    ];
  }
}

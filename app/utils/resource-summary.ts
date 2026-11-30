import type { ResourceEntry } from "../types";

// Reuse source text already in the catalog so cards need no detail-page requests.
const materialTypes: Record<string, string> = {
  角色与武器培养素材: "角色·武器养成",
  角色培养素材: "角色养成",
  角色突破素材: "角色突破",
  角色天赋素材: "天赋升级",
  角色经验素材: "角色经验",
  武器强化素材: "武器经验",
  武器突破素材: "武器突破",
  精炼材料: "武器精炼",
  好感成长: "好感提升",
  锻造用矿石: "锻造矿石",
  普通兑换券: "商城兑换",
  高级兑换券: "商城兑换",
  功能开启凭证: "功能凭证",
};

function primaryDropEnemy(entry: ResourceEntry): string | undefined {
  const sources = entry.tags
    .filter((tag) => tag !== "敌人掉落" && tag.endsWith("掉落") && !tag.includes("少量掉落"))
    .map((tag) => tag.replace(/^\d+级以上/, "").replace(/掉落$/, ""));
  // Activated/scorched fungi drop a different material family from normal fungi.
  if (sources.includes("活化状态下蕈兽") && sources.includes("枯焦状态下蕈兽"))
    return "活化／枯焦蕈兽";
  return sources[0] || entry.location?.name;
}

export function resourceCardSummary(entry: ResourceEntry): string {
  if (entry.kind === "enemies") {
    if (entry.tier === "首领" || entry.tier === "征讨强敌") {
      // 吞雷与啮冰共用渊下宫的「深海龙蜥之群」挑战点位。
      return entry.location?.regions.join("、") || (entry.id === "26050801" ? "渊下宫" : "");
    }
    return entry.category;
  }

  if (entry.grouping === "weekly-boss" || entry.subcategory === "周本材料")
    return "周本天赋材料";
  if (entry.subcategory === "敌人掉落" || entry.subcategory === "首领材料") {
    const enemy = primaryDropEnemy(entry);
    if (enemy) return enemy;
  }
  if (entry.subcategory === "天赋书" || entry.subcategory === "武器突破") {
    const region = entry.location?.regions.join("／");
    if (region) return `${region}·${entry.subcategory === "天赋书" ? "天赋" : "突破"}`;
  }
  if (entry.subcategory === "武器精炼") {
    const weapon = entry.description.match(/^「([^」]+)」(?:专用|专属)?的精炼(?:道具|材料)/)?.[1];
    if (weapon) return weapon;
  }
  if (entry.typeText?.endsWith("区域特产"))
    return entry.typeText.replace("区域特产", "特产");

  // These source types are too generic to explain what the item is for.
  if (entry.name === "冒险阅历") return "冒险等阶经验";
  if (entry.name === "异梦溶媒") return "周本材料转化";
  if (entry.name === "祝圣之霜") return "圣遗物定义";
  if (entry.typeText && entry.typeText !== "素材")
    return materialTypes[entry.typeText] || entry.typeText;

  return entry.subcategory || "采集素材";
}

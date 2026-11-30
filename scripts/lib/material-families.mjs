// Only known graded cultivation types can share a family. A shared sortRank alone
// is not enough: food, local specialties, boss trophies and event items reuse it.
export const materialTaxonomy = [
  {
    name: "养成材料",
    description: "突破、天赋与装备强化",
    children: [
      "敌人掉落",
      "首领材料",
      "周本材料",
      "突破宝石",
      "天赋书",
      "武器突破",
      "经验与强化",
      "武器精炼",
      "锻造原胚",
      "特殊养成",
    ],
  },
  {
    name: "区域特产",
    description: "按采集地区查找",
    children: [
      "蒙德",
      "璃月",
      "稻妻",
      "须弥",
      "枫丹",
      "纳塔",
      "挪德卡莱",
      "至冬",
    ],
  },
  {
    name: "采集与加工",
    description: "矿石、木材、食材与鱼类",
    children: [
      "矿石",
      "木材",
      "食材与加工",
      "鱼类",
      "鱼饵",
      "炼金素材",
      "其他采集",
    ],
  },
  {
    name: "道具与消耗品",
    description: "货币、冒险与活动物品",
    children: [
      "货币与祈愿",
      "食物与药剂",
      "冒险与任务",
      "小道具与图纸",
      "其他物品",
    ],
  },
];
export function classifyMaterial(m, enemies = []) {
  const type = m.typeText || "";
  const pair = (category, subcategory) => ({ category, subcategory });
  const growth = (sub) => pair("养成材料", sub);
  if (/区域特产/.test(type))
    return pair("区域特产", type.replace("区域特产", ""));
  if (m.typeText === "角色与武器培养素材") return growth("敌人掉落");
  if (m.typeText === "角色突破素材") return growth("突破宝石");
  if (m.typeText === "武器突破素材") return growth("武器突破");
  if (m.typeText === "角色天赋素材")
    return growth(
      m.dropDomainId || /^「.+」的(教导|指引|哲学)$/.test(m.name)
        ? "天赋书"
        : "特殊养成",
    );
  if (m.typeText === "角色培养素材")
    return growth(
      enemies.some((e) => e.tier === "征讨强敌")
        ? "周本材料"
        : enemies.some((e) => e.tier === "首领")
          ? "首领材料"
          : "特殊养成",
    );
  if (/角色经验|武器强化/.test(type))
    return growth("经验与强化");
  if (type === "精炼材料") return growth("武器精炼");
  if (/原胚$/.test(m.name)) return growth("锻造原胚");
  if (["异梦溶媒", "祝圣之霜", "启圣之尘", "嬗变之尘"].includes(m.name))
    return growth("特殊养成");
  if (type === "锻造用矿石") return pair("采集与加工", "矿石");
  if (type === "素材" && m.sortRank === 330) return pair("采集与加工", "木材");
  if (m.id === 100618 || m.id === 100619) return pair("道具与消耗品", "冒险与任务");
  if (type === "食材" || m.id === 101246) return pair("采集与加工", "食材与加工");
  if (type === "鱼") return pair("采集与加工", "鱼类");
  if (type === "鱼饵") return pair("采集与加工", "鱼饵");
  // Cloth and the three dyes are used to make furnishings in the Serenitea Pot.
  if (m.sortRank === 331 && type === "素材") return pair("道具与消耗品", "其他物品");
  // These are field pickups without an alchemy recipe in the 7.2 Combine table.
  if ([100090, 101228, 101229, 101259, 101262, 101282].includes(m.id))
    return pair("采集与加工", "其他采集");
  if (type === "素材") return pair("采集与加工", "炼金素材");
  if (/货币|祈愿|徽印|兑换券/.test(type) || m.id === 107021)
    return pair("道具与消耗品", "货币与祈愿");
  if (type === "合成产物") return pair("道具与消耗品", "其他物品");
  if (type === "食物")
    return pair("道具与消耗品", "食物与药剂");
  if (/小道具|图纸|鱼竿/.test(type))
    return pair("道具与消耗品", "小道具与图纸");
  if (/冒险|消耗品|贵重|雪山|海灯节/.test(type) || m.category === "CONSUME")
    return pair("道具与消耗品", "冒险与任务");
  return pair("道具与消耗品", "其他物品");
}
const groupedTypes = new Set([
  "角色与武器培养素材",
  "武器突破素材",
  "角色突破素材",
  "角色天赋素材",
  "角色经验素材",
  "武器强化素材",
]);
function familyName(members) {
  const first = members[0];
  if (first.typeText === "角色经验素材") return "角色经验书";
  if (first.typeText === "武器强化素材") return "武器强化矿";
  if (first.typeText === "角色突破素材") return members.at(-1).name;
  if (first.typeText === "角色天赋素材")
    return `${first.name.split("的")[0]}天赋书`;
  if (first.typeText === "武器突破素材")
    return `${first.name.split("的")[0]}系列`;
  let prefix = first.name;
  for (const member of members)
    while (prefix && !member.name.startsWith(prefix))
      prefix = prefix.slice(0, -1);
  prefix = prefix.replace(/的$/, "");
  return `${prefix.length >= 2 ? prefix : first.name}系列`;
}
export function buildMaterialFamilies(
  rawMaterials,
  entries,
  crafts,
  details = [],
) {
  const byId = new Map(
    entries.filter((e) => e.kind === "materials").map((e) => [String(e.id), e]),
  );
  const weeklyBossByMaterial = new Map();
  for (const detail of details) {
    if (detail.kind !== "materials" || detail.subcategory !== "周本材料")
      continue;
    const bosses = (detail.enemies || []).filter((enemy) =>
      entries.some(
        (entry) =>
          entry.kind === "enemies" &&
          entry.id === enemy.id &&
          entry.tier === "征讨强敌",
      ),
    );
    // Group only an unambiguous shared boss, never material names or sort ranks.
    if (bosses.length === 1) weeklyBossByMaterial.set(detail.id, bosses[0]);
  }
  const buckets = new Map();
  for (const m of rawMaterials) {
    const boss = weeklyBossByMaterial.get(String(m.id));
    const key = boss
      ? `weekly:${boss.id}`
      : groupedTypes.has(m.typeText)
        ? `${m.typeText}:${m.sortRank}`
        : `id:${m.id}`;
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(m);
  }
  const families = [];
  for (const bucket of buckets.values()) {
    const weeklyBoss = weeklyBossByMaterial.get(String(bucket[0].id));
    bucket.sort((a, b) => (a.rarity || 0) - (b.rarity || 0) || a.id - b.id);
    const uniqueRanks =
      new Set(bucket.map((m) => m.rarity)).size === bucket.length;
    // XP items and the traveler's diamond share tiers but cannot be synthesized.
    const nonCraftFamily =
      ["角色经验素材", "武器强化素材"].includes(bucket[0].typeText) ||
      bucket.every((m) => /^璀璨原钻/.test(m.name));
    const linked = bucket
      .slice(1)
      .every((m, i) =>
        crafts.some(
          (c) =>
            c.name === m.name &&
            c.recipe?.length === 1 &&
            c.recipe[0].id === bucket[i].id &&
            m.rarity === bucket[i].rarity + 1,
        ),
      );
    const groups =
      weeklyBoss ||
      (bucket.length > 1 && uniqueRanks && (nonCraftFamily || linked))
        ? [bucket]
        : bucket.map((m) => [m]);
    for (const group of groups) {
      const members = group.map((m) => {
        const e = byId.get(String(m.id));
        return {
          id: e.id,
          name: e.name,
          rarity: e.rarity,
          image: e.image,
          imageUnavailable: e.imageUnavailable,
        };
      });
      const items = group.map((m) => byId.get(String(m.id)));
      const first = items[0];
      const name = weeklyBoss
        ? weeklyBoss.name
        : group.length > 1
          ? familyName(group)
          : first.name;
      families.push({
        ...first,
        name,
        familyName: name,
        ...(weeklyBoss ? { grouping: "weekly-boss", weeklyBoss } : {}),
        members,
        grouped: group.length > 1,
        sortRank: group[0].sortRank,
        tags: [
          ...new Set([
            name,
            ...(weeklyBoss ? [weeklyBoss.name] : []),
            ...items.flatMap((m) => m.tags),
          ]),
        ],
        hasMap: items.some((m) => m.location || m.hasMap),
      });
    }
  }
  const enemyFamilies = families.filter(family => family.subcategory === "敌人掉落");
  const byName = Map.groupBy(enemyFamilies, family => family.name);
  const materialDetails = new Map(details.filter(d => d.kind === "materials").map(d => [d.id, d]));
  for (const family of enemyFamilies) {
    const locations = new Set(family.members.flatMap(member =>
      (materialDetails.get(member.id)?.dropLocations || []).map(location => location.labelId)));
    if (byName.get(family.name).length > 1 || locations.size > 1) {
      const title = family.members[0].name + "系列";
      family.name = family.familyName = title;
      if (!family.tags.includes(title)) family.tags.push(title);
    }
  }
  return families;
}

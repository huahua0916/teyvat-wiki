import stories from "../data/weapon-stories.json" with { type: "json" };

const percent = new Intl.NumberFormat("en-US", {
  style: "percent",
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
  useGrouping: false,
});
export const statPercent = (fraction) => percent.format(fraction);

// At resonance 6 and 7 only the passive changes. Both still use the Lv.90 stats.
// https://wiki.biligame.com/ys/index.php?oldid=694280
const resonanceStats = [[1, 0], [20, 0], [40, 1], [60, 3], [80, 5], [90, 6], [90, 6], [90, 6]];
const effectUnlocks = [1, 2, 4, 6, 7];
export const temporaryBladeForms = {
  11419: "任务形态 · 妖刀",
  11420: "任务形态 · 破损",
  11421: "任务形态 · 力量减弱",
};

export function applyWeaponArchive(detail) {
  const story = stories[detail.id];
  if (story && !detail.sections.some((section) => section.title === "武器故事")) {
    detail.sections.push({ title: "武器故事", blocks: story.blocks });
  }

  if (temporaryBladeForms[detail.id]) {
    detail.weaponProgression = "temporary";
    detail.materials = [];
  }

  const effects = detail.sections.find((section) => section.title === "武器效果");
  if (detail.id === "11304") {
    effects.blocks = effects.blocks.slice(0, 2);
    detail.refinementNote = "快刀陈的赠礼与王山厅的宝箱各提供一把暗铁剑，目前最高可精炼至 2 阶。";
  }

  if (detail.id === "11521") {
    detail.weaponProgression = "resonance";
    detail.materials = [];
    detail.refinementNote = "用冰元素唤起至冬的七天神像并与其连接，即可强化星锋剑。共鸣 1、2、4、6、7 级分别解锁「旅者之路」的五档效果。";
    detail.stats = resonanceStats.map(([level, ascension], rank) => ({
      label: (rank ? `共鸣 ${rank} 级` : "初始") + ` · Lv.${level}`,
      resonanceLevel: rank,
      values: detail.stats.find((row) => row.label === `Lv.${level} · 突破 ${ascension} 阶`).values,
    }));
    effects.blocks.forEach((block, index) => {
      block.resonanceLevel = effectUnlocks[index];
      block.title = `共鸣 ${effectUnlocks[index]} 级 · 旅者之路`;
    });
  }
}

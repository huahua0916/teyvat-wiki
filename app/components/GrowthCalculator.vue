<script setup lang="ts">
import type { GrowthFamily, GrowthTalent, MaterialGroup } from "~/types";
import experience from "~/data/progression.json";
import { groupGrowthMaterials } from "~/utils/growth-materials";
import {
  calculateProgression,
  growthStates,
  talentCap,
} from "~/utils/progression";
const props = defineProps<{
  kind: "characters" | "weapons";
  entryId: string;
  variantElement?: string;
  rarity: number;
  name: string;
  materials: MaterialGroup[];
  talents: GrowthTalent[];
  families: GrowthFamily[];
}>();
const states = computed(() => growthStates(props.kind, props.rarity));
const growthKey = `growth:${props.kind}:${props.entryId}:${props.variantElement ?? ""}`;
const from = useState(`${growthKey}:from`, () => states.value[0]!.value);
const to = useState(`${growthKey}:to`, () => states.value.at(-1)!.value);
const includeLevels = props.kind === "weapons"
  ? ref(true)
  : useState(`${growthKey}:levels`, () => true);
const talentRanges = useState(`${growthKey}:talents`, () =>
  props.talents.map(() => ({ from: 1, to: 10, enabled: true })),
);
const start = computed(
  () => states.value.find((state) => state.value === from.value)!,
);
const end = computed(
  () => states.value.find((state) => state.value === to.value)!,
);
const endOptions = computed(() =>
  states.value.slice(
    states.value.findIndex((state) => state.value === from.value),
  ),
);
const talentLabels = ["普通攻击", "元素战技", "元素爆发"];
const levelOptions = (min: number, max: number) =>
  Array.from({ length: max - min + 1 }, (_, index) => ({
    value: min + index,
    label: `${min + index} 级`,
  }));
watch(
  [from, to],
  () => {
    if (!endOptions.value.some((state) => state.value === to.value))
      to.value = from.value;
    for (const range of talentRanges.value) {
      range.from = Math.min(range.from, talentCap(start.value.ascension));
      range.to = Math.max(
        range.from,
        Math.min(range.to, talentCap(end.value.ascension)),
      );
    }
  },
  { flush: "sync" },
);
function setTalentStart(index: number, value: number) {
  const range = talentRanges.value[index]!;
  range.from = value;
  range.to = Math.max(value, range.to);
}
const result = computed(() =>
  calculateProgression(
    {
      kind: props.kind,
      rarity: props.rarity,
      materials: props.materials,
      talents: props.talents,
    },
    { from: start.value, to: end.value, enabled: includeLevels.value },
    talentRanges.value,
    experience,
  ),
);
const familyByMaterialId = computed(() => indexMaterialFamilies(props.families));
const materialCategories = computed(() => {
  const categories = groupGrowthMaterials(result.value.items, familyByMaterialId.value);
  if (props.kind !== "characters") return categories;
  const isSingle = (category: (typeof categories)[number]) =>
    category.families.length === 1 && category.families[0]!.items.length === 1;
  const isLast = (category: (typeof categories)[number]) =>
    category.name === "周本材料" || category.name === "特殊养成";
  return [
    ...categories.filter((category) => category.name === "经验与摩拉"),
    ...categories.filter((category) => category.name !== "经验与摩拉" && !isLast(category) && isSingle(category)),
    ...categories.filter((category) => category.name !== "经验与摩拉" && !isLast(category) && !isSingle(category)),
    ...categories.filter(isLast),
  ];
});
function materialLink(id: string, count: number) {
  const family = familyByMaterialId.value.get(id);
  const target = materialRouteForFamily(id, family);
  return {
    path: target.path,
    hash: family?.grouping === "weekly-boss" ? `#material-${id}` : undefined,
    query: {
      ...target.query,
      from: `${props.kind}/${props.entryId}`,
      fromElement: props.variantElement,
      needed: String(count),
    },
  };
}
const format = (value: number) => value.toLocaleString("zh-CN");
const mora = computed(
  () => result.value.items.find((item) => item.id === "202")?.count || 0,
);
const active = computed(
  () =>
    includeLevels.value || talentRanges.value.some((range) => range.enabled),
);
function reset() {
  from.value = states.value[0]!.value;
  to.value = states.value.at(-1)!.value;
  includeLevels.value = true;
  talentRanges.value = props.talents.map(() => ({
    from: 1,
    to: 10,
    enabled: true,
  }));
}
</script>
<template>
  <div class="growth-calculator" :data-kind="kind">
    <div class="growth-plan">
      <p class="growth-eyebrow">养成计划</p>
      <div class="growth-range-table" :class="{ 'weapon-level-range': kind === 'weapons' }">
        <div class="growth-table-head">
          <span v-if="kind === 'characters'" class="growth-project-heading">计算项目</span>
          <span>{{ kind === 'weapons' ? '当前等级' : '当前状态' }}</span>
          <span aria-hidden="true"></span>
          <span>{{ kind === 'weapons' ? '目标等级' : '目标状态' }}</span>
        </div>
        <div class="growth-range-row">
          <label v-if="kind === 'characters'" class="growth-project"
            ><input
              type="checkbox"
              v-model="includeLevels"
              aria-label="计算角色等级与突破"
            /><span
              ><strong>角色等级与突破</strong
              ><small
                >{{ name }} · 最高 {{ states.at(-1)?.level }} 级</small
              ></span
            ></label
          >
          <span class="growth-field-caption" aria-hidden="true">当前</span>
          <AppSelect
            :label="`当前${kind === 'characters' ? '角色' : '武器'}等级与突破`"
            archive-menu="responsive"
            :min-menu-width="148"
            search-mode="off"
            compact
            v-model="from"
            :options="states"
          />
          <span class="growth-arrow" aria-hidden="true">→</span>
          <span class="growth-field-caption" aria-hidden="true">目标</span>
          <AppSelect
            :label="`目标${kind === 'characters' ? '角色' : '武器'}等级与突破`"
            archive-menu="responsive"
            :min-menu-width="148"
            search-mode="off"
            compact
            v-model="to"
            :options="endOptions"
          />
        </div>
        <div
          v-for="(talent, index) in talents"
          :key="index"
          class="growth-range-row"
        >
          <label class="growth-project"
            ><input
              type="checkbox"
              v-model="talentRanges[index]!.enabled"
              :aria-label="`计算${talentLabels[index]}`"
            /><span
              ><strong>{{ talentLabels[index] }}</strong
              ><small>{{ talent.name }}</small></span
            ></label
          >
          <span class="growth-field-caption" aria-hidden="true">当前</span>
          <AppSelect
            :label="`${talentLabels[index]}当前等级`"
            archive-menu="responsive"
            search-mode="off"
            compact
            :model-value="talentRanges[index]!.from"
            @update:model-value="setTalentStart(index, $event)"
            :options="levelOptions(1, talentCap(start.ascension))"
            :disabled="!talentRanges[index]!.enabled"
          />
          <span class="growth-arrow" aria-hidden="true">→</span>
          <span class="growth-field-caption" aria-hidden="true">目标</span>
          <AppSelect
            :label="`${talentLabels[index]}目标等级`"
            archive-menu="responsive"
            search-mode="off"
            compact
            v-model="talentRanges[index]!.to"
            :options="
              levelOptions(talentRanges[index]!.from, talentCap(end.ascension))
            "
            :disabled="!talentRanges[index]!.enabled"
          />
        </div>
      </div>
      <button type="button" class="growth-reset" @click="reset">
        恢复满级目标
      </button>
    </div>
    <div v-if="result.issues.length" class="growth-alert" role="status">
      <strong>暂时无法汇总</strong>
      <p v-for="issue in result.issues" :key="issue">{{ issue }}</p>
    </div>
    <template v-else>
      <div class="growth-total-heading">
        <div>
          <h3>所需材料总计</h3>
          <p v-if="!result.items.length" aria-live="polite">
            {{ active ? "当前与目标相同，无需消耗材料" : "请勾选需要计算的项目" }}
          </p>
        </div>
        <div v-if="result.items.length" class="growth-mora">
          <span>摩拉合计</span><strong>{{ format(mora) }}</strong>
        </div>
      </div>
      <div v-if="result.items.length" class="growth-categories">
        <section
          v-for="category in materialCategories"
          :key="category.name"
          class="growth-category"
          :class="{ 'growth-category-single': category.families.length === 1 && category.families[0]?.items.length === 1 }"
          :aria-label="category.name"
        >
          <div class="growth-category-heading">
            <h4>{{ category.name }}</h4>
            <span v-if="category.families.length === 1 && category.families[0]?.graded" class="growth-category-family">
              {{ category.families[0].name }}
            </span>
          </div>
          <div class="growth-category-content">
            <div
              v-for="family in category.families"
              :key="family.id"
              class="growth-family"
              :class="{
                'growth-family-graded': family.graded,
                'growth-family-three': family.items.length === 3,
                'growth-family-single': category.families.length === 1 && family.items.length === 1,
              }"
            >
              <h5 v-if="family.graded && category.families.length > 1">
                {{ family.name }}
              </h5>
              <div class="growth-family-items">
                <NuxtLink
                  v-for="material in family.items"
                  :key="material.id"
                  :to="materialLink(material.id, material.count)"
                  class="growth-material-link"
                >
                  <MaterialSpriteImage
                    class="material-icon"
                    :src="material.image"
                    :alt="material.name"
                  />
                  <div class="growth-material-copy">
                    <h6>{{ material.name }}</h6>
                    <p>
                      <span>×</span>
                      <strong>{{ format(material.count) }}</strong
                      ><small v-if="['104003', '104013'].includes(material.id)"
                        >等效</small
                      >
                    </p>
                  </div>
                  <span class="growth-material-arrow" aria-hidden="true"
                    >↗</span
                  >
                </NuxtLink>
              </div>
            </div>
          </div>
        </section>
      </div>
      <details v-if="result.items.length" class="growth-breakdown">
        <summary>查看消耗明细</summary>
        <section
          v-for="part in result.parts"
          :key="part.label"
          class="growth-part"
        >
          <h4>{{ part.label }}</h4>
          <ul v-if="part.items.length">
            <li v-for="item in part.items" :key="item.id">
              <span>{{ item.name }}</span><strong>× {{ format(item.count) }}</strong>
            </li>
          </ul>
          <p v-else>无需消耗材料</p>
        </section>
      </details>
    </template>
    <p class="growth-footnote">
      <a
        href="https://act.hoyolab.com/ys/event/calculator-sea/index.html?lang=zh-cn"
        target="_blank"
        rel="noopener noreferrer"
        >官方养成计算器 ↗</a
      >
    </p>
  </div>
</template>

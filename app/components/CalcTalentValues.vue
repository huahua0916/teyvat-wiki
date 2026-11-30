<script setup lang="ts">
import { talentValues } from "~/calculator/talent-values";
import type { TalentKey } from "~/calculator/talent-values";
const props = defineProps<{
  talents: Record<TalentKey, number>;
  constellation: number;
}>();
const expanded = ref(false);
const active = ref<TalentKey>("normal");
const groups = [
  { key: "normal", label: "普通攻击" },
  { key: "skill", label: "元素战技" },
  { key: "burst", label: "元素爆发" },
] as const;
const levels = computed(() => ({
  normal: props.talents.normal,
  skill: props.talents.skill + (props.constellation >= 5 ? 3 : 0),
  burst: props.talents.burst + (props.constellation >= 3 ? 3 : 0),
}));
const previous = ref<Partial<Record<TalentKey, number>>>({});
watch(levels, (value, old) => {
  const changed = groups.filter((group) => value[group.key] !== old[group.key]);
  for (const group of changed) previous.value[group.key] = old[group.key];
  if (changed.length) {
    active.value = changed[0]!.key;
    expanded.value = true;
  }
});
</script>
<template>
  <details
    class="talent-preview"
    :open="expanded"
    @toggle="expanded = ($event.target as HTMLDetailsElement).open"
  >
    <summary>天赋倍率与效果 <span>查看当前数值</span></summary>
    <ScalingLegend
      kind="talent"
      :elements="active === 'normal' ? ['physical', 'cryo'] : ['cryo']"
    />
    <div class="talent-preview-tabs" aria-label="查看天赋数值">
      <button
        v-for="group in groups"
        :key="group.key"
        type="button"
        :aria-pressed="active === group.key"
        @click="active = group.key"
      >
        {{ group.label }}<small>Lv.{{ levels[group.key] }}</small>
      </button>
    </div>
    <p class="talent-preview-hint">
      含命座等级加成，与伤害计算采用的倍率一致。
    </p>
    <dl>
      <div v-for="item in talentValues[active]" :key="`${active}:${item.id}`">
        <dt>{{ item.label }}</dt>
        <dd>
          <ScalingText
            :value="item.values[levels[active] - 1] ?? '—'"
            :variants="item.values"
            :previous="
              previous[active] === undefined
                ? undefined
                : item.values[previous[active]! - 1]
            "
            :element="
              ['charge1', 'arrow', 'bloom', 'skillCast', 'burst'].includes(
                item.id,
              )
                ? 'cryo'
                : active === 'normal'
                  ? 'physical'
                  : undefined
            "
            kind="talent"
            :context="item.id"
          />
        </dd>
      </div>
    </dl>
  </details>
</template>
<style scoped>
.talent-preview {
  margin: 18px 0;
  border: 1px solid #dce5df;
  border-radius: 9px;
  background: #fafcf9;
  padding: 14px;
}
.talent-preview summary {
  cursor: pointer;
  color: #4e6a60;
  font-size: 12px;
  font-weight: 600;
  line-height: 1.7;
}
.talent-preview summary > span {
  font-size: 10px;
  color: #889a8d;
  font-weight: 400;
  margin-left: 8px;
}
.talent-preview-tabs {
  display: flex;
  gap: 4px;
  border-radius: 7px;
  background: #edf2ee;
  padding: 4px;
}
.talent-preview-tabs button {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  padding: 9px 3px;
  border-radius: 5px;
  background: transparent;
  font-size: 11px;
  color: #6a8174;
  cursor: pointer;
}
.talent-preview-tabs button[aria-pressed="true"] {
  background: #fff;
  box-shadow: 0 1px 5px #354a3912;
  color: #356888;
}
.talent-preview-tabs small {
  font-size: 10px;
  opacity: 0.8;
}
.talent-preview-hint {
  font-size: 10px;
  line-height: 1.7;
  color: #8b998e;
  margin: 12px 0 5px;
}
.talent-preview dl {
  margin: 0;
}
.talent-preview dl > div {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
  padding: 9px 0;
  border-bottom: 1px solid #e7ede5;
  font-size: 11px;
  line-height: 1.7;
}
.talent-preview dl > div:last-child {
  border-bottom: 0;
}
.talent-preview dt {
  color: #7e8d7e;
}
.talent-preview dd {
  margin: 0;
  text-align: right;
  color: #687c68;
  white-space: nowrap;
}
</style>

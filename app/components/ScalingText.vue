<script setup lang="ts">
import type { DescriptionTerm } from "~/types";
import { scalingNumbers } from "~/utils/scaling-numbers";
import {
  damageElementLabels,
  numberDamageElement,
} from "~/utils/damage-elements";
import type { DamageElement, DamageReaction } from "~/utils/damage-elements";
const props = defineProps<{
  value: string;
  rich?: boolean;
  descriptionTerms?: readonly DescriptionTerm[];
  variants: readonly string[];
  kind: "talent" | "refinement";
  levelLabel?: string;
  context?: string | number;
  previous?: string;
  element?: DamageElement;
  reactions?: DamageReaction[];
  traits?: { label: string; note: string }[];
  showDirection?: boolean;
}>();
const previousValue = ref<string>();
watch(
  () => [props.value, props.context] as const,
  ([, context], [oldValue, oldContext]) => {
    previousValue.value = context === oldContext ? oldValue : undefined;
  },
);
const parts = computed(() =>
  scalingNumbers(
    props.value,
    props.variants,
    props.showDirection === false ? undefined : props.previous ?? previousValue.value,
    props.kind,
  ),
);
const source = computed(() =>
  props.levelLabel ?? (props.kind === "talent" ? "天赋等级" : "武器精炼"),
);
function partElement(index: number) {
  return props.element
    ? numberDamageElement(parts.value[index + 1]?.text ?? "", props.element)
    : undefined;
}
function hint(part: (typeof parts.value)[number], index: number) {
  const element = partElement(index);
  const prefix = `${element ? `${damageElementLabels[element]}伤害；` : ""}${props.reactions?.length ? `${props.reactions.join(" / ")}；` : ""}`;
  if (!part.scales) return `${prefix}固定数值`;
  return `${prefix}随${source.value}变化${part.direction ? (part.previous === undefined ? "；本次新增数值" : `；上次 ${part.previous} → 当前 ${part.text}`) : ""}`;
}
</script>
<template>
  <span class="scaling-text"
    ><template v-for="(part, i) in parts" :key="i"
      ><mark
        v-if="part.scales || (element && part.numeric)"
        class="scaling-number"
        :class="kind"
        :title="hint(part, i)"
        :data-damage-element="partElement(i)"
        :data-direction="part.direction"
        >{{ part.text
        }}<sup
          v-if="part.direction"
          :aria-label="
            part.direction === 'new'
              ? '本次新增'
              : part.direction === 'up'
                ? '较上次增加'
                : '较上次减少'
          "
          >{{
            part.direction === "new" ? "+" : part.direction === "up" ? "↑" : "↓"
          }}</sup
        ></mark
      ><DescriptionText
        v-else-if="rich"
        :value="part.text"
        :terms="descriptionTerms"
      /><template v-else>{{ part.text }}</template></template
    >
    <small
      v-if="reactions?.length"
      class="scaling-reaction"
      :title="`反应类型：${reactions.join(' / ')}；底色表示伤害元素`"
      >✦ {{ reactions.join(" / ") }}</small
    >
    <small
      v-for="trait in traits"
      :key="trait.label"
      class="scaling-trait"
      :title="trait.note"
      >◇ {{ trait.label }}</small
    >
  </span>
</template>
<style scoped>
.scaling-text {
  white-space: inherit;
}
.scaling-number {
  font: inherit;
  font-weight: 650;
  padding: 2px 5px;
  border-radius: 5px;
  box-shadow: inset 0 0 0 1px var(--damage-border, #e0e5df);
  box-decoration-break: clone;
  -webkit-box-decoration-break: clone;
}
.scaling-number.talent {
  color: var(--damage-ink, #57665d);
  background: var(--damage-bg, #eef1ed);
}
.scaling-number.talent[data-damage-element="physical"] {
  --damage-bg: #fdfdf8;
  --damage-border: #cbd2d6;
}
.scaling-number.refinement {
  color: #88632e;
  background: linear-gradient(135deg, #fbf4e7, #f4e6cc);
  box-shadow: inset 0 0 0 1px #e8d5b0;
}
.scaling-number sup {
  font-size: 9px;
  line-height: 0;
  vertical-align: super;
  margin-left: 2px;
  font-weight: 700;
}
.scaling-reaction,
.scaling-trait {
  display: inline-block;
  margin-left: 6px;
  padding: 1px 5px;
  border: 1px solid #cbd9df;
  border-radius: 4px;
  color: #56717f;
  background: #f5f8fa;
  font-size: 10px;
  font-weight: 500;
  line-height: 1.5;
  white-space: normal;
  vertical-align: baseline;
}
</style>

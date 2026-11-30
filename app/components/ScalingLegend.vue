<script setup lang="ts">
import { damageElementLabels } from "~/utils/damage-elements";
import type { DamageElement } from "~/utils/damage-elements";
defineProps<{ kind: "talent" | "refinement"; elements?: DamageElement[]; compact?: boolean }>();
</script>
<template>
  <div class="scaling-legend" :class="{ compact }" :aria-label="compact ? '伤害类型颜色图例' : undefined">
    <template v-if="kind === 'talent'">
      <div v-if="elements?.length" class="scaling-swatches">
        <span
          v-for="element in elements"
          :key="element"
          :data-damage-element="element"
          >{{ damageElementLabels[element] }}伤害</span
        >
      </div>
      <p v-if="!compact">
        深金色正文标识专有名词；伤害数值按元素着色，其他等级变化值用灰底 · ✦
        标识反应，◇ 标识伤害性质 · ↑↓ 表示较上次增减
      </p>
    </template>
    <p v-else>
      <span class="refinement">精炼数值</span
      >金底标识随精炼变化的效果，深金色正文标识专有名词 · ↑↓ 表示较上次增减
    </p>
  </div>
</template>
<style scoped>
.scaling-legend {
  font-size: 11px;
  color: #849081;
  line-height: 1.8;
  margin: 12px 0;
}
.scaling-legend p {
  margin: 5px 0 0;
}
.scaling-swatches {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}
.scaling-legend.compact {
  margin: 0;
  min-width: 0;
  transform: translateY(2px);
}
.compact .scaling-swatches {
  gap: 4px;
}
.compact span {
  margin-right: 0;
}
.scaling-legend span {
  display: inline-block;
  font-weight: 500;
  padding: 2px 6px;
  border-radius: 5px;
  margin-right: 4px;
  color: var(--damage-ink);
  background: var(--damage-bg);
  box-shadow: inset 0 0 0 1px var(--damage-border);
}
.scaling-legend .scaling-swatches span {
  box-sizing: border-box;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 2em;
  min-width: calc(4em + 12px);
  padding: 0 6px;
  margin-right: 0;
  border: 1px solid var(--damage-border);
  box-shadow: none;
  line-height: 1;
  text-align: center;
}
.scaling-legend .scaling-swatches [data-damage-element="physical"] {
  background: #fdfdf8;
  border-color: #cbd2d6;
}
.scaling-legend .refinement {
  color: #88632e;
  background: linear-gradient(135deg, #fbf4e7, #f4e6cc);
  box-shadow: inset 0 0 0 1px #e8d5b0;
}
</style>

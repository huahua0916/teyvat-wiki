<script setup lang="ts">
import type { RouteLocationRaw } from "vue-router";
import type { SpecialGrowthContent } from "~/data/special-growth-materials";
import type { ResourceDetail } from "~/types";

const props = defineProps<{
  material: ResourceDetail;
  content: SpecialGrowthContent;
  sourcePlan?: { name: string; to: RouteLocationRaw };
  needed: number;
}>();
const description = computed(() => props.content.hasIntroEffect
  ? props.material.description.replace(/^[^\n]*\n/u, "")
  : props.material.description);
</script>

<template>
  <GrowthMaterialLayout class="special-growth-detail" :material="material" :title="material.name"
    :description="description" :usage-title="content.usageTitle" :usage-kind="content.showCharacters ? 'characters' : undefined"
    :source-plan="sourcePlan" :needed="needed">
    <template #sources>
      <dl class="special-sources">
        <div v-for="source in content.sources" :key="source.label">
          <dt>{{ source.label }}</dt><dd>{{ source.text }}</dd>
        </div>
      </dl>
    </template>
    <template #usage-details>
      <div class="special-uses" :class="{ 'with-portraits': content.showCharacters }">
        <div v-for="use in content.uses" :key="use.label">
          <h3>{{ use.label }}</h3><p>{{ use.text }}</p>
        </div>
      </div>
      <dl v-if="content.conversionCosts" class="special-costs" aria-label="各品阶宝石转化所需嬗变之尘">
        <div v-for="cost in content.conversionCosts" :key="cost.grade">
          <dt>{{ cost.grade }}</dt><dd>{{ cost.count }} 个</dd>
        </div>
      </dl>
    </template>
  </GrowthMaterialLayout>
</template>

<style scoped>
.special-sources, .special-sources dd, .special-costs dd { margin: 0; }
.special-sources > div { display: grid; grid-template-columns: 5.2em minmax(0, 1fr); gap: 8px; font-size: 13px; line-height: 1.6; }
.special-sources > div + div, .special-uses > div + div { border-top: 1px solid var(--line); margin-top: 8px; padding-top: 8px; }
.special-sources dt, .special-uses h3 { margin: 0; font: inherit; font-size: 13px; font-weight: 600; color: var(--green); }
.special-uses p { margin: 3px 0 0; font-size: 13px; line-height: 1.65; }
.special-uses.with-portraits { margin-bottom: 10px; }
.special-costs {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  margin: 10px 0 0;
  border-top: 1px solid var(--line);
  padding-top: 8px;
  text-align: center;
  font-size: 12px;
  color: var(--drop-muted);
}
.special-costs dd { margin-top: 2px; font-size: 15px; font-weight: 600; color: var(--green); }
</style>

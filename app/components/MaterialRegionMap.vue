<script setup lang="ts">
import type { ResourceLocation } from "~/types";

type Target = Pick<ResourceLocation["focusTargets"][number], "mapId" | "areaId" | "region" | "pointCount" | "url">;
const props = withDefaults(defineProps<{ targets: Target[]; name: string; stateKey: string; label?: string }>(), {
  label: "分布地区",
});
const keyOf = (target: Target) => `${target.mapId}/${target.areaId}`;
const options = computed(() => props.targets.map(target => ({
  value: keyOf(target), label: `${target.region} · ${target.pointCount} 处`,
})));
const region = useArchiveView(props.stateKey, () => options.value[0]?.value || "");
const target = computed(() => props.targets.find(item => keyOf(item) === region.value) || props.targets[0]);
</script>
<template>
  <div v-if="target" class="drop-map">
    <span class="drop-map-label">{{ label }}</span>
    <AppSelect :model-value="keyOf(target)" :options="options" :label="`${name}${label}`"
      search-mode="off" archive-menu="region" :min-menu-width="216" @update:model-value="region = String($event)" />
    <a :href="target.url" target="_blank" rel="noopener noreferrer"
      :aria-label="`打开${name}在${target.region}的点位地图`">打开地图 ↗</a>
    <slot :region-key="keyOf(target)" :region="target.region" />
  </div>
</template>

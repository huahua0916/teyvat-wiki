<script setup lang="ts">
import type { ResourceDetail, ResourceLocation } from "~/types";

const props = defineProps<{ material: ResourceDetail; location?: ResourceLocation; label?: string; stateKey: string }>();
const location = computed(() => props.location || props.material.location);
const targets = computed(() => location.value?.focusTargets.filter(target => target.pointCount > 0 && target.url) || []);
const routes = computed(() => location.value?.routes || []);
</script>

<template>
  <MaterialRegionMap id="locations" class="specialty-map" :targets="targets"
    :name="material.name" :label="label" :state-key="stateKey" />
  <div v-if="routes.length" class="specialty-routes">
    <h3 class="drop-title">采集路线</h3>
    <a v-for="route in routes" :key="route.url" :href="route.url" target="_blank" rel="noopener noreferrer">
      {{ route.name }} <span aria-hidden="true">↗</span>
    </a>
  </div>
</template>

<style scoped>
.specialty-map.drop-map {
  grid-template-columns: minmax(0, 220px) auto;
  gap: 5px 7px;
  margin: 0;
  padding: 0;
  border: 0;
}
.specialty-map :deep(.drop-map-label) { grid-column: 1 / -1; color: var(--green); font-size: 13px; font-weight: 600; }
.specialty-map + .specialty-routes { margin-top: 10px; padding-top: 9px; border-top: 1px solid var(--line); }
.specialty-routes .drop-title { margin-bottom: 3px; font-size: 13px; }
.specialty-routes a { display: flex; justify-content: space-between; align-items: center; gap: 8px; padding: 4px 0; color: var(--green); font-size: 13px; }
.specialty-routes a:is(:hover, :focus-visible) { text-decoration: underline; }
@media (max-width: 760px) {
  .specialty-map.drop-map { grid-template-columns: minmax(0, 1fr) auto; }
}
</style>

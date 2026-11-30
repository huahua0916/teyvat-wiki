<script setup lang="ts">
import type { ResourceDetail } from "~/types";

const props = defineProps<{ material: ResourceDetail; label: string }>();
const domain = computed(() => props.material.domain);
const challenge = computed(() => [
  domain.value?.region,
  domain.value?.challenge.replace(/^(?:精通|炼武)秘境[：:]/, ""),
].filter(Boolean).join(" · "));
const map = computed(() => props.material.location?.url);
</script>

<template>
  <div id="locations">
    <h3 class="drop-title">{{ label }}</h3>
    <div v-if="domain" class="boss-source-row">
      <div class="material-domain">
        <strong>{{ domain.name }}</strong><small>{{ challenge }}</small>
      </div>
      <a v-if="map" :href="map" class="boss-map-link" target="_blank" rel="noopener noreferrer"
        :aria-label="`打开${domain.name}的地图`">打开地图 ↗</a>
    </div>
    <dl v-if="material.days?.length" class="domain-days"><dt>开放日</dt><dd>{{ material.days.join("、") }}</dd></dl>
  </div>
</template>

<style scoped>
.material-domain strong { display: block; color: var(--ink); font-size: 15px; font-weight: 600; }
.material-domain small { display: block; margin-top: 2px; color: var(--drop-muted); font-size: 12px; }
.domain-days { display: flex; align-items: baseline; gap: 12px; margin: 9px 0 0; padding-top: 8px; border-top: 1px solid var(--line); font-size: 13px; }
.domain-days dt { color: var(--drop-muted); }
.domain-days dd { margin: 0; color: var(--ink); }
</style>

<script setup lang="ts">
import type { ResourceDetail } from "~/types";
import { materialAcquisitionSources } from "~/utils/resource-acquisition";

defineProps<{ material: ResourceDetail }>();
const icons: Record<string, string> = {
  "冒险与探索奖励": "M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM16 8l-3 5-5 3 3-5Z",
  "洞天百宝兑换": "M3 9l2-5h14l2 5M3 9h18v2a3 3 0 0 1-5 2 3 3 0 0 1-4 0 3 3 0 0 1-4 0 3 3 0 0 1-5-2ZM5 14v6h14v-6M9 20v-5h5v5",
  "激活启示之花奖励": "M12 20v-7m0 4q-5 0-6-4m6 6q5 0 6-4M12 4c-3-4-7 0-5 3-5 1-3 6 1 5 1 4 6 4 7 0 5 1 7-4 2-5 2-3-2-7-5-3Z",
  "解决事件报酬": "M6 4h11a2 2 0 0 1 2 2v12m-13-8H3V6a2 2 0 0 1 4 0v12a2 2 0 0 0 2 2h9a3 3 0 0 0 3-3H10m0-9h6m-6 4h5",
  "锻造获得": "m12 9 3 3-9 9-3-3Zm-3-3 4-4 3 1 5 5-4 4-4-4-2 2-3-3Z",
};
</script>

<template>
  <ul class="experience-sources">
    <li v-for="source in materialAcquisitionSources(material)" :key="source">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"
        stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path v-if="icons[source]" :d="icons[source]" />
        <circle v-else cx="12" cy="12" r="3" />
      </svg>
      {{ source }}
    </li>
  </ul>
</template>

<style scoped>
.experience-sources { list-style: none; padding: 0; margin: 0; }
.experience-sources li { display: flex; align-items: center; gap: 9px; font-size: 14px; }
.experience-sources li + li { margin-top: 9px; padding-top: 9px; border-top: 1px solid var(--line); }
.experience-sources svg { flex: 0 0 15px; width: 15px; height: 15px; color: var(--drop-muted); }
</style>

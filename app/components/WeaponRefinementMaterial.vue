<script setup lang="ts">
import type { RouteLocationRaw } from "vue-router";
import type { ResourceDetail } from "~/types";
import { materialAcquisitionSources } from "~/utils/resource-acquisition";

const props = defineProps<{
  material: ResourceDetail;
  sourcePlan?: { name: string; to: RouteLocationRaw };
  needed: number;
}>();
const { entries } = useCatalog();
const weapons = computed(() => {
  const ids = new Set(props.material.usedBy?.filter(use => use.kind === "weapons" && use.uses?.includes("武器精炼")).map(use => use.id));
  return entries.filter(entry => entry.kind === "weapons" && ids.has(entry.id));
});
const lore = computed(() => props.material.description.replace(/^「[^\n]+」(?:专[用属]的精炼道具|的精炼材料)。\r?\n/u, ""));
const sources = computed(() => materialAcquisitionSources(props.material).map(source => {
  const [title, ...parts] = source.split(" · ");
  if (title === "活动获取") {
    const note = props.material.acquisitionNote || "";
    const event = note.match(/^([\d.]+)\s*版本(「.+」)活动奖励。$/u);
    return { title: "限时活动", note: event ? `${event[2]} · ${event[1]} 版本` : note };
  }
  return { title, note: parts.join(" · ") };
}));
</script>

<template>
  <GrowthMaterialLayout class="refinement-material-detail" :material="material" :title="material.name"
    :type-label="material.typeText" :description="lore" :usage-title="weapons.length ? '适用武器' : undefined"
    :source-plan="sourcePlan" :needed="needed">
    <template #sources>
      <div v-for="source in sources" :key="source.title + source.note" class="refinement-source">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <template v-if="source.title === '限时活动'">
            <rect x="3" y="5" width="18" height="16" rx="2" /><path d="M7 3v4m10-4v4M3 10h18m-14 4h2m3 0h2" />
          </template>
          <template v-else-if="source.title === '钓鱼兑换'">
            <path d="M3 12c3-5 7-7 11-6 2 1 3 3 4 5l4-4-1 5 1 5-4-4c-1 2-2 4-4 5-4 1-8-1-11-6Z" /><circle cx="8" cy="11" r=".7" />
          </template>
          <path v-else d="M6 4h11a2 2 0 0 1 2 2v11M7 8H3V6a2 2 0 0 1 4 0v12a2 2 0 0 0 2 2h9a3 3 0 0 0 3-3H10m0-9h6m-6 4h5" />
        </svg>
        <div><h3>{{ source.title }}</h3><p v-if="source.note">{{ source.note }}</p></div>
      </div>
    </template>
    <template #usage>
      <NuxtLink v-for="weapon in weapons" :key="weapon.id" :to="`/weapons/${weapon.id}`"
        class="series-box refinement-weapon" :class="`rarity-${weapon.rarity}`" :aria-label="`查看武器图鉴：${weapon.name}`">
        <ArchiveImage :src="weapon.image" alt="" eager />
        <div><h3>{{ weapon.name }}</h3><small>{{ weapon.rarity }} 星 · {{ weapon.weaponType }}</small></div>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="m9 5 7 7-7 7" /></svg>
      </NuxtLink>
    </template>
  </GrowthMaterialLayout>
</template>

<style scoped>
.refinement-source, .refinement-weapon { display: grid; }
.refinement-source { grid-template-columns: 19px minmax(0, 1fr); gap: 8px; }
.refinement-source + .refinement-source { border-top: 1px solid var(--line); margin-top: 9px; padding-top: 9px; }
.refinement-source svg { width: 18px; height: 18px; margin-top: 2px; color: var(--green); }
.refinement-source h3, .refinement-weapon h3 { margin: 0; color: var(--green); font-family: inherit; font-weight: 600; font-size: 14px; line-height: 1.45; }
.refinement-source p { margin: 3px 0 0; font-size: 13px; line-height: 1.65; color: var(--drop-muted); }
.refinement-weapon { grid-template-columns: 64px minmax(0, 1fr) 18px; align-items: center; gap: 12px; color: var(--green); }
.refinement-weapon img { width: 64px; height: 64px; object-fit: contain; border-radius: 5px; background: var(--archive-art-background); }
.refinement-weapon h3 { font-size: 15px; overflow-wrap: anywhere; }
.refinement-weapon small { display: block; margin-top: 3px; font-size: 12px; color: var(--drop-muted); }
.refinement-weapon svg { width: 16px; height: 16px; }
.refinement-weapon:is(:hover, :focus-visible) h3 { text-decoration: underline; }
</style>

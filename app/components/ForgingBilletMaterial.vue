<script setup lang="ts">
import enemies from "#build/enemy-list.json";
import type { RouteLocationRaw } from "vue-router";
import type { ResourceDetail, ResourceEntry } from "~/types";
import recipes from "~/data/billet-weapons.json";
import { compareCatalogEntries, defaultCatalogSort } from "~/utils/catalog-sort";

const props = defineProps<{
  material: ResourceDetail;
  sourcePlan?: { name: string; to: RouteLocationRaw };
  needed: number;
}>();
const resources = enemies as ResourceEntry[];
const { entries: catalog } = useCatalog();
const regionOrder = ["蒙德", "璃月", "稻妻", "须弥", "枫丹", "纳塔", "挪德卡莱", "至冬"];
const regionRanks = new Map(regionOrder.map((region, index) => [region, index]));
const bosses = computed(() => {
  const ids = new Set(props.material.enemies?.map(enemy => enemy.id));
  return resources.filter(enemy => enemy.kind === "enemies" && enemy.tier === "征讨强敌" && ids.has(enemy.id))
    .map(enemy => ({ ...enemy, region: enemy.location?.regions[0] || "" }))
    .sort((a, b) => (regionRanks.get(a.region) ?? Infinity) - (regionRanks.get(b.region) ?? Infinity) || Number(a.id) - Number(b.id));
});
const weaponIdsByBillet: Record<string, string[]> = recipes.byBillet;
const weapons = computed(() => {
  const ids = new Set(weaponIdsByBillet[props.material.id]);
  return catalog.filter(entry => entry.kind === "weapons" && ids.has(entry.id))
    .sort((a, b) => compareCatalogEntries(a, b, defaultCatalogSort));
});
const lore = computed(() => props.material.description.replace(/^生产武器的原材料。[^\n]*\r?\n/u, ""));
</script>

<template>
  <GrowthMaterialLayout class="forging-billet-detail" :material="material" :title="material.name" :description="lore"
    usage-title="可锻造武器" :usage-count="`${weapons.length} 把`" :source-plan="sourcePlan" :needed="needed">
    <template #sources>
      <div class="drop-subhead"><h3>周本掉落</h3><span>{{ bosses.length }} 个</span></div>
      <div class="series-portraits">
        <NuxtLink v-for="boss in bosses" :key="boss.id" :to="`/enemies/${boss.id}#drops`"
          :title="[boss.region, boss.name].filter(Boolean).join(' · ')" :aria-label="`查看${boss.name}的掉落`">
          <ArchiveImage :src="boss.image" alt="" /><span>{{ boss.name }}</span>
        </NuxtLink>
      </div>
    </template>
    <template #usage>
      <div class="series-box series-portraits">
        <NuxtLink v-for="weapon in weapons" :key="weapon.id" :to="`/weapons/${weapon.id}`" :class="`rarity-${weapon.rarity}`">
          <ArchiveImage :src="weapon.image" alt="" /><span>{{ weapon.name }}</span>
        </NuxtLink>
      </div>
    </template>
  </GrowthMaterialLayout>
</template>

<script setup lang="ts">
import type { RouteLocationRaw } from "vue-router";
import type { ResourceDetail } from "~/types";
import { resourceMapLocations } from "~/utils/resource-acquisition";

const props = defineProps<{
  material: ResourceDetail;
  weeklyBoss?: ResourceDetail;
  planMaterialName?: string;
  sourcePlan?: { name: string; to: RouteLocationRaw };
  needed: number;
}>();
const location = computed(() => resourceMapLocations(props.weeklyBoss?.location)[0]
  ?? resourceMapLocations(props.material.location, props.material.dropLocations)[0]);
const mapTarget = computed(() => location.value?.focusTargets.find(target => target.pointCount > 0 && target.url));
const enemies = computed(() => props.weeklyBoss ? [props.weeklyBoss] : props.material.enemies || []);
const dropCondition = computed(() => {
  if (props.weeklyBoss) {
    const challenge = props.material.sources?.find(source => source.endsWith("挑战奖励")) || "";
    const level = challenge.match(/^(\d+)级以上/)?.[1];
    return level ? `${level} 级及以上挑战奖励` : challenge;
  }
  const source = props.material.sources?.[0] || "";
  const level = source.match(/^(\d+)级以上.+掉落$/)?.[1];
  return level ? `${level} 级及以上掉落` : source;
});
</script>

<template>
  <GrowthMaterialLayout :class="weeklyBoss ? 'weekly-boss-detail' : 'boss-material-detail'"
    :material="material" :title="weeklyBoss?.name || material.name" :source-plan="sourcePlan" :needed="needed"
    :plan-material-name="planMaterialName" :usage-label="weeklyBoss ? '天赋升级' : '角色突破'"
    :picker="weeklyBoss ? { id: 'weekly-materials', label: '掉落材料' } : undefined">
    <template #picker><slot name="drops" /></template>
    <template #sources>
      <h3 class="drop-title">{{ weeklyBoss ? '周本挑战' : '首领掉落' }}</h3>
      <p v-if="enemies.length > 1" class="boss-condition">{{ [location?.name, dropCondition].filter(Boolean).join(" · ") }}</p>
      <div class="boss-source-row">
        <div class="boss-enemies">
          <NuxtLink v-for="enemy in enemies" :key="enemy.id" class="boss-link" :to="`/enemies/${enemy.id}`"
            :aria-label="`查看${enemy.name}的敌人图鉴`">
            <ArchiveImage :src="enemy.image" alt="" />
            <span>
              <strong>{{ enemy.name }}</strong>
              <small v-if="weeklyBoss && location">{{ location.kind === "entrance" ? location.name : mapTarget?.region }}</small>
              <small v-if="enemies.length === 1 && dropCondition">{{ dropCondition }}</small>
            </span>
          </NuxtLink>
        </div>
        <a v-if="mapTarget" id="locations" class="boss-map-link" :href="mapTarget.url" target="_blank" rel="noopener noreferrer"
          :aria-label="`打开${location?.name}点位地图`">打开地图 ↗</a>
      </div>
    </template>
  </GrowthMaterialLayout>
</template>

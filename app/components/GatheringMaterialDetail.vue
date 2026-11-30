<script setup lang="ts">
import type { RouteLocationRaw } from "vue-router";
import type { ResourceDetail } from "~/types";
import { gatheringRecipes, materialShopPrice } from "~/utils/gathering-recipes";

const props = defineProps<{
  material: ResourceDetail;
  sourcePlan?: { name: string; to: RouteLocationRaw };
  needed: number;
}>();
const production = computed(() => gatheringRecipes.filter(recipe => recipe.outputs.some(part => part.id === props.material.id)));
const uses = computed(() => gatheringRecipes.filter(recipe => recipe.inputs.some(part => part.id === props.material.id)));
const usageHeadings: Record<string, string> = {
  "烹饪加工": "加工用途", "铁匠铺锻造": "锻造用途", "合成台合成": "合成用途", "合成台拆解": "拆解用途",
};
const usageTitle = computed(() => {
  const methods = new Set(uses.value.map(recipe => recipe.method));
  if (!methods.size) return "";
  return methods.size === 1 ? usageHeadings[uses.value[0]!.method] || "制作用途" : "制作用途";
});
const mapLabels: Record<string, string> = { "鱼类": "垂钓地区", "矿石": "矿点分布", "木材": "砍伐地区" };
const hasMap = computed(() => props.material.location?.focusTargets.some(target => target.pointCount > 0 && target.url));
const shopPrice = computed(() => {
  if (props.material.sources?.some(source => source.includes("购买"))) return "";
  return materialShopPrice(props.material.id);
});
const otherSources = computed(() => {
  const methods = new Set(production.value.map(recipe => recipe.method));
  const sources = (props.material.sources || []).filter(source => {
    if (hasMap.value && (["野外采集", "前往采集", "钓鱼获得"].includes(source) || source.startsWith("推荐："))) return false;
    if (source === "烹饪加工获得" && methods.has("烹饪加工")) return false;
    if (source === "合成获得" && methods.has("合成台合成")) return false;
    return true;
  }).map(source => source === "洞天百宝·木材购买获取" ? "洞天百宝购买" : source);
  return props.material.subcategory === "木材" && sources.length ? [sources.join("、")] : sources;
});
const sourcesTitle = computed(() => {
  if (props.material.acquisitionNote) return "来源记载";
  if (props.material.subcategory === "木材") return "其他获取";
  if (otherSources.value.every(source => source.includes("购买"))) return "商店购买";
  if (otherSources.value.every(source => source.includes("采集"))) return "采集方式";
  return "获取方式";
});
</script>

<template>
  <GrowthMaterialLayout class="gathering-material-detail" :material="material" :title="material.name"
    :usage-title="usageTitle" hide-rarity :source-plan="sourcePlan" :needed="needed">
    <template #sources>
      <div class="gathering-sources">
        <MaterialCollectionMap v-if="hasMap || material.location?.routes.length" :material="material"
          :label="mapLabels[material.subcategory || '']" state-key="gathering-region" />
        <GatheringRecipeList v-if="production.length" id="recipes" class="gathering-block" :recipes="production"
          :material-id="material.id" state-key="production-expanded" />
        <div v-if="otherSources.length || material.acquisitionNote" class="gathering-block gathering-extra">
          <h3 class="drop-title">{{ sourcesTitle }}</h3>
          <p v-for="source in otherSources" :key="source">{{ source }}</p>
          <p v-if="material.acquisitionNote" class="source-note">{{ material.acquisitionNote }}</p>
        </div>
        <div v-if="shopPrice" class="gathering-block gathering-extra">
          <h3 class="drop-title">商店购买</h3>
          <p>单件基础售价 {{ shopPrice }} 摩拉</p>
        </div>
        <div v-if="material.enemies?.length" class="gathering-block">
          <h3 class="drop-title">敌人掉落</h3>
          <div class="series-portraits">
            <NuxtLink v-for="enemy in material.enemies" :key="enemy.id" :to="`/enemies/${enemy.id}`">
              <ArchiveImage :src="enemy.image" alt="" /><span>{{ enemy.name }}</span>
            </NuxtLink>
          </div>
        </div>
      </div>
    </template>
    <template #usage>
      <GatheringRecipeList class="series-box" :recipes="uses" :material-id="material.id" state-key="uses-expanded" />
    </template>
  </GrowthMaterialLayout>
</template>

<style scoped>
.gathering-sources > * + .gathering-block { margin-top: 10px; padding-top: 9px; border-top: 1px solid var(--line); }
.gathering-extra .drop-title { margin-bottom: 4px; }
.gathering-extra p { margin: 0; font-size: 13px; line-height: 1.65; }
.gathering-extra .source-note { margin-top: 4px; color: var(--drop-muted); }
</style>

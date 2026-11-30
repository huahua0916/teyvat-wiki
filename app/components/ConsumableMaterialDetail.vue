<script setup lang="ts">
import type { RouteLocationRaw } from "vue-router";
import type { ResourceDetail, ResourceLocation } from "~/types";
import { consumableCraftingRecipes, materialShopPrice, type GatheringRecipe } from "~/utils/gathering-recipes";

const props = defineProps<{ material: ResourceDetail; sourcePlan?: { name: string; to: RouteLocationRaw }; needed: number }>();
const { entries } = useCatalog();
const blueprint = computed(() => props.material.id === "221018" ? entries.find(e => e.kind === "weapons" && e.id === "14414") : undefined);
const fate = computed(() => ["223", "224"].includes(props.material.id));
const wishCurrency = computed(() => ["201", "221", "222"].includes(props.material.id));
const description = computed(() => {
  const text = props.material.description;
  if (text.startsWith("test ")) return "";
  return rodEffect.value ? text.slice(rodEffect.value.length).trim() : text;
});
const rodEffect = computed(() => props.material.typeText === "鱼竿" && props.material.description.startsWith("钓鱼过程中，")
  ? props.material.description.split("\n")[0] : undefined);
const effect = computed(() => props.material.effect || rodEffect.value);
const production = computed<GatheringRecipe[]>(() => (props.material.recipes || []).map(r => ({
  key: r.id, method: r.method || "合成台合成", inputs: r.items, outputs: [{ id: props.material.id, count: r.count }],
  rank: r.rank, mora: r.mora,
})));
const craftingUses = computed(() => consumableCraftingRecipes.filter(r => r.inputs.some(i => i.id === props.material.id)));
const shopPrice = computed(() => materialShopPrice(props.material.id));
const mapKey = (l: ResourceLocation) => `${l.mapId}/${l.labelId}/${l.pointId || ""}`;
const locations = computed(() => {
  const all = [props.material.location, ...(props.material.dropLocations || [])]
    .filter((l): l is ResourceLocation => !!l && l.focusTargets.some(t => t.url && t.pointCount > 0));
  return [...new Map(all.map(l => [mapKey(l), l])).values()];
});
const selectedMap = useArchiveView("item-map", () => "");
const location = computed(() => locations.value.find(l => mapKey(l) === selectedMap.value) || locations.value[0]);
const sources = computed(() => (props.material.sources || []).filter(source => {
  if (location.value && source === "野外采集") return false;
  if (production.value.length && source === "合成获得") return false;
  return !(fate.value && source.startsWith("商城「尘辉兑换」"));
}));
const enemyExpanded = useArchiveView("item-enemies-expanded", () => false);
const usageKind = useArchiveView<"characters" | "weapons">("item-usage-kind", () => "characters");
const usageExpanded = useArchiveView("item-uses-expanded", () => false);
const usageGroups = computed(() => (["characters", "weapons"] as const).map(kind => ({
  kind, label: kind === "characters" ? "角色" : "武器", count: props.material.usedBy?.filter(e => e.kind === kind).length || 0,
})).filter(g => g.count));
const activeKind = computed(() => usageGroups.value.find(g => g.kind === usageKind.value)?.kind || usageGroups.value[0]?.kind);
const usageTitle = computed(() => {
  if (activeKind.value) return "养成用途";
  if (wishCurrency.value) return "祈愿兑换";
  if (blueprint.value) return "解锁武器";
  return craftingUses.value.length ? "制作用途" : "";
});
</script>
<template>
  <GrowthMaterialLayout class="consumable-detail" :material="material" :title="material.name" overview-title="道具简介"
    :type-label="material.typeText" :description="description" :usage-title="usageTitle" :usage-kind="activeKind"
    :source-plan="sourcePlan" :needed="needed">
    <template #intro-details>
      <p v-if="material.recordNote" class="item-note">{{ material.recordNote }}</p>
      <div v-if="effect" class="item-effect">
        <h3 class="drop-title">{{ material.typeText === '食物' ? '食用效果' : '使用效果' }}</h3>
        <p>{{ effect }}</p>
      </div>
    </template>
    <template #sources>
      <div class="item-sources">
        <div v-if="location">
          <label v-if="locations.length > 1" class="item-map-picker">地图来源
            <AppSelect :model-value="mapKey(location)" :options="locations.map(l => ({ value: mapKey(l), label: l.name }))"
              label="选择地图来源" archive-menu="region" search-mode="off" @update:model-value="selectedMap = String($event)" />
          </label>
          <MaterialCollectionMap :key="mapKey(location)" :material="material" :location="location"
            :state-key="`item-region-${mapKey(location)}`" />
        </div>
        <div v-if="sources.length || material.acquisitionNote" class="item-source-copy">
          <p v-for="line in sources" :key="line">{{ line }}</p>
          <p v-if="material.acquisitionNote" class="item-note">{{ material.acquisitionNote }}</p>
        </div>
        <div v-if="fate"><h3 class="drop-title">尘辉兑换</h3><WishExchange :material-id="material.id" /></div>
        <div v-if="shopPrice" class="item-source-copy">
          <h3 class="drop-title">商店购买</h3><p>单件基础售价 {{ shopPrice }} 摩拉</p>
        </div>
        <GatheringRecipeList v-if="production.length" id="recipes" :material-id="material.id" :recipes="production" state-key="item-recipes" />
        <div v-if="material.enemies?.length">
          <div class="drop-subhead"><h3>{{ ['102', '105'].includes(material.id) ? '首领讨伐奖励' : '敌人掉落' }}</h3>
            <button v-if="material.enemies.length > 4" type="button" class="drop-more" :aria-expanded="enemyExpanded"
              @click="enemyExpanded = !enemyExpanded">{{ enemyExpanded ? '收起名单' : `查看全部 ${material.enemies.length} 种敌人` }}</button>
          </div>
          <div class="series-portraits"><NuxtLink v-for="enemy in (enemyExpanded ? material.enemies : material.enemies.slice(0, 4))"
            :key="enemy.id" :to="`/enemies/${enemy.id}`"><ArchiveImage :src="enemy.image" alt="" /><span>{{ enemy.name }}</span></NuxtLink></div>
        </div>
      </div>
    </template>
    <template #usage="{ portraits }">
      <div v-if="activeKind" class="series-box">
        <div class="series-tabs usage-tabs" role="group" aria-label="养成用途">
          <button v-for="group in usageGroups" :key="group.kind" type="button" :aria-pressed="activeKind === group.kind"
            @click="usageKind = group.kind; usageExpanded = false">{{ group.label }} <small>{{ group.count }}</small></button>
        </div>
        <div class="series-portraits" :data-kind="activeKind">
          <NuxtLink v-for="entry in (usageExpanded ? portraits : portraits.slice(0, 16))" :key="entry.key" :to="entry.to"
            :class="entry.position && `rarity-${entry.position.rarity}`"><ArchiveImage :src="entry.image" alt="" /><span>{{ entry.name }}</span></NuxtLink>
        </div>
        <button v-if="portraits.length > 16" type="button" class="drop-more item-more" :aria-expanded="usageExpanded"
          @click="usageExpanded = !usageExpanded">{{ usageExpanded ? '收起名单' : `查看全部${activeKind === 'characters' ? '角色' : '武器'}` }}</button>
      </div>
      <WishExchange v-else-if="wishCurrency" class="series-box" :material-id="material.id" />
      <div v-else-if="blueprint" class="series-box"><div class="series-portraits" data-kind="weapons">
        <NuxtLink :to="`/weapons/${blueprint.id}`" :class="`rarity-${blueprint.rarity}`"><ArchiveImage :src="blueprint.image" alt="" /><span>{{ blueprint.name }}</span></NuxtLink>
      </div></div>
      <GatheringRecipeList v-else-if="craftingUses.length" class="series-box" :material-id="material.id" :recipes="craftingUses" state-key="item-crafting-uses" />
    </template>
  </GrowthMaterialLayout>
</template>
<style scoped>
.item-effect, .item-note { grid-column:1 / -1; }
.item-effect, .item-sources > * + * { border-top:1px solid var(--line); margin-top:10px; padding-top:9px; }
.item-effect .drop-title { margin:0 0 3px; font:600 13px/1.5 var(--sans,sans-serif); color:var(--green); }
.item-effect p, .item-source-copy p { margin:0; font-size:13px; line-height:1.65; color:var(--ink); }
.item-source-copy p + p { margin-top:5px; }
.item-note, .item-source-copy .item-note { color:var(--drop-muted); }
.item-map-picker { display:grid; gap:4px; max-width:320px; margin:0 0 9px; font-size:13px; color:var(--green); }
@media (max-width: 760px) {
  .item-map-picker { grid-template-columns: auto minmax(0, 1fr); align-items: center; gap: 7px; }
}
.item-more { margin-top:10px; }
.series-tabs button[aria-pressed="true"] { background:var(--drop-soft); border-color:var(--green); font-weight:600; }
</style>

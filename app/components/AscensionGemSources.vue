<script setup lang="ts">
import enemies from "#build/enemy-list.json";
import type { ResourceDetail, ResourceEntry } from "~/types";

const props = defineProps<{ family: ResourceEntry; material: ResourceDetail }>();
const entries = enemies as ResourceEntry[];
const enemyCatalog = new Map(entries.filter(e => e.kind === "enemies").map(e => [e.id, e]));
const bosses = computed(() => {
  const rows = (props.material.enemies || []).map(enemy => {
    const record = enemyCatalog.get(enemy.id);
    // The Bolteater and Rimebiter share a challenge. Only the latter has an individual map record.
    const location = record?.location ?? (enemy.id === "26050801"
      ? props.material.dropLocations?.find(l => l.name === "深海龙蜥之群") : undefined);
    const target = location?.focusTargets.find(t => t.pointCount > 0 && t.url);
    return {
      ...enemy, type: record?.tier === "征讨强敌" ? "weekly" : "world",
      place: location?.kind === "entrance" ? location.name : target?.region, map: target?.url,
    };
  });
  if (props.family.name === "燃愿玛瑙") {
    const first: Record<string, number> = { "26020201": 0, "20040601": 1, "29040101": 0, "29050101": 1 };
    rows.sort((a, b) => (first[a.id] ?? 2) - (first[b.id] ?? 2));
  }
  return rows;
});
const groups = computed(() => [
  { value: "world", label: "世界首领" },
  { value: "weekly", label: "周本挑战" },
].map(group => ({ ...group, bosses: bosses.value.filter(b => b.type === group.value) }))
  .filter(group => group.bosses.length));
const groupType = useState(`gem-source-type:${props.family.id}`, () => "world");
const active = computed(() => groups.value.find(g => g.value === groupType.value) || groups.value[0]);
const expanded = useArchiveView("gem-expanded", () => false);
watch([groupType, () => props.material.id], () => { expanded.value = false; });
</script>

<template>
  <div v-if="active" id="locations">
    <div class="gem-source-head">
      <h3 class="drop-title">首领掉落</h3>
      <button v-if="active.bosses.length > 2" type="button" class="drop-more"
        :aria-expanded="expanded" :aria-controls="`gem-panel-${active.value}`" @click="expanded = !expanded">
        {{ expanded ? "收起" : `查看全部 ${active.bosses.length} 个` }}
      </button>
    </div>
    <EnemySeriesTabs v-if="groups.length > 1" v-model="groupType" label="首领类型" section="gem" :options="groups" />
    <div v-for="group in groups" v-show="group.value === active.value" :id="`gem-panel-${group.value}`" :key="group.value"
      class="gem-boss-list" :role="groups.length > 1 ? 'tabpanel' : undefined"
      :aria-labelledby="groups.length > 1 ? `gem-tab-${group.value}` : undefined">
      <div v-for="boss in (expanded && group.value === active.value ? group.bosses : group.bosses.slice(0, 2))"
        :key="boss.id" class="boss-source-row">
        <NuxtLink :to="`/enemies/${boss.id}`" class="boss-link" :aria-label="`查看${boss.name}的敌人图鉴`">
          <ArchiveImage :src="boss.image" alt="" />
          <span><strong>{{ boss.name }}</strong><small v-if="boss.place">{{ boss.place }}</small></span>
        </NuxtLink>
        <a v-if="boss.map" :href="boss.map" class="boss-map-link" target="_blank" rel="noopener noreferrer"
          :aria-label="`打开${boss.name}点位地图`">打开地图 ↗</a>
      </div>
    </div>
  </div>
  <div v-if="material.sources?.includes('冒险等阶奖励')" class="gem-adventure">
    <h3 class="drop-title">冒险等阶奖励</h3><span>冒险家协会领取</span>
  </div>
</template>

<style scoped>
.gem-source-head, .gem-adventure { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.gem-source-head { min-height: 28px; margin-bottom: 5px; }
.gem-source-head h3, .gem-adventure h3 { margin: 0; }
.gem-adventure span { font-size: 13px; }
.gem-boss-list { display: grid; gap: 7px; }
.gem-boss-list .boss-link { grid-template-columns: 42px minmax(0, 1fr); gap: 8px; }
.gem-boss-list .boss-link img { width: 42px; height: 42px; }
.gem-boss-list .boss-link strong { font-size: 14px; }
</style>

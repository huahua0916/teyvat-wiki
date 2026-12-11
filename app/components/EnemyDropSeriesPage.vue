<script setup lang="ts">
import type { EnemyDropSeries, ResourceEntry } from "~/types";

const props = defineProps<{ family: ResourceEntry }>();
const route = useRoute();
const router = useRouter();
const entryId = String(route.params.id);
const { defaultCatalogPositions } = useCatalog();
const request = useArchiveData<EnemyDropSeries>("enemy-drop-series", props.family.id);
if (import.meta.server) await request;
const { data, status, refresh } = request;
// Existing static consumers can still request the individual material records.
prerenderRoutes(`/api/archive/materials/${entryId}`);
if (import.meta.server && !data.value) setResponseStatus(503);
const title = computed(() => props.family.familyName || props.family.name);
const requestedId = computed(() => props.family.members?.find(m => m.id === route.query.material)?.id || entryId);
// A statically rendered path can be opened with a grade or plan in its query string.
const hydrated = ref(!useNuxtApp().isHydrating);
const initialId = useState(`drop-initial-grade:${props.family.id}`, () => requestedId.value);
const selectedId = computed(() => hydrated.value ? requestedId.value : initialId.value);
const material = computed(() => data.value?.materials.find(m => m.id === selectedId.value) || data.value?.materials[0]);
const { sourcePlan, needed } = useResourcePlanContext(selectedId);
const initialPlan = useState(`drop-initial-plan:${props.family.id}`, () => Boolean(sourcePlan.value));
function selectGrade(id: string) {
  return router.replace({
    path: `/materials/${props.family.id}`,
    query: {
      ...route.query,
      material: id === props.family.id ? undefined : id,
      neededFor: route.query.needed ? route.query.neededFor || selectedId.value : route.query.neededFor,
    },
    hash: route.hash,
  });
}
onMounted(() => {
  hydrated.value = true;
  if (entryId !== props.family.id) selectGrade(requestedId.value);
});

const anchors = [
  { id: "resource-overview", label: "系列概览" },
  { id: "material-intro", label: "素材简介" },
  { id: "sources", label: "获取途径" },
  { id: "uses", label: "养成用途" },
];
const groupOptions = computed(() => data.value?.groups.map(g => ({
  value: String(g.labelId), label: g.name.replace(/^愚人众·/, ""),
})) || []);
const groupId = useArchiveView("drop-group", () => groupOptions.value[0]?.value || "");
const uses = computed(() => ([
  { value: "characters", label: "角色", unit: "位" },
  { value: "weapons", label: "武器", unit: "把" },
] as const).map(group => {
  const members = (data.value?.uses || []).filter(entry => entry.kind === group.value);
  const entries = members
    .flatMap(entry => {
      const variants = entry.travelerElements;
      const elements = Array.isArray(variants) && variants.length ? variants : [undefined];
      const baseKey = `${entry.kind}/${entry.id}`;
      return elements.map(element => {
        const key = element ? `${baseKey}/${element}` : baseKey;
        const position = defaultCatalogPositions.value.get(key);
        const label = element || (variants === "all" ? "全元素" : "");
        return {
          key, name: label ? `${entry.name}（${label}）` : entry.name, image: entry.image,
          to: { path: `/${baseKey}`, query: { element }, hash: "#materials" },
          rarity: position?.rarity, order: position?.index ?? Number.MAX_SAFE_INTEGER,
        };
      });
    })
    .sort((a, b) => a.order - b.order);
  return { ...group, entries, count: `${members.length} ${group.unit}` };
}).filter(group => group.entries.length));
const usageKind = useArchiveView("drop-uses", (): string => uses.value[0]?.value || "");
// The first load may have failed. Pick the first available tab after a successful retry.
watch(data, () => {
  if (!groupOptions.value.some(g => g.value === groupId.value)) groupId.value = groupOptions.value[0]?.value || "";
  if (!uses.value.some(g => g.value === usageKind.value)) usageKind.value = uses.value[0]?.value || "";
}, { immediate: true });
useSeoMeta({ title: () => `${title.value} · 素材图鉴`, description: () => material.value?.description });
useHead({ link: [{ rel: "canonical", href: router.resolve(`/materials/${props.family.id}`).href }] });
</script>
<template>
  <ArchiveEntryState v-if="!data || !material" kind="materials" :name="title" :image="family.image" :pending="status === 'pending'" @retry="refresh()" />
  <article v-else class="enemy-drop-series detail-page resource-detail material-detail has-quick-nav">
    <DetailQuickNav kind="materials" :title="title" />
    <div class="detail-layout">
      <DetailAnchorNav :items="anchors" />
      <div class="detail-content series-content">
        <div v-if="sourcePlan && (hydrated || initialPlan)" class="resource-context">
          <span>来自 {{ sourcePlan.name }} 的养成计算<span v-if="needed"> · 本次需要 <strong>{{ needed.toLocaleString("zh-CN") }}</strong></span></span>
          <NuxtLink :to="sourcePlan.to">返回养成计划 ↗</NuxtLink>
        </div>
        <section id="resource-overview" class="series-picker">
          <h1>{{ title }}</h1>
          <div class="series-grades" role="group" aria-label="选择素材品阶">
            <button v-for="m in data.materials" :key="m.id" type="button" :aria-pressed="m.id === material.id" @click="selectGrade(m.id)">
              <MaterialSpriteImage :src="m.image" alt="" eager />
              <strong>{{ m.name }}</strong><small :aria-label="`${m.rarity}星`">{{ "✦".repeat(m.rarity) }}</small>
            </button>
          </div>
        </section>
        <section id="material-intro">
          <h2>素材简介</h2>
          <div class="series-box series-intro" aria-live="polite">
            <MaterialSpriteImage :src="material.image" alt="" eager />
            <h3>{{ material.name }}</h3><p>{{ material.description }}</p>
          </div>
        </section>
        <section id="sources">
          <h2>获取途径</h2>
          <div id="drops-from" class="series-box">
            <template v-if="data.groups.length > 1">
              <h3 class="drop-title">敌人掉落</h3>
              <EnemySeriesTabs v-model="groupId" section="drop" label="掉落敌人分类" :options="groupOptions" />
            </template>
            <div :id="data.groups.length > 1 ? 'locations' : undefined">
              <EnemyDropGroupPanel v-for="group in data.groups" v-show="String(group.labelId) === groupId"
                :id="`drop-panel-${group.labelId}`" :key="group.labelId" :group="group" :grouped="data.groups.length > 1"
                :role="data.groups.length > 1 ? 'tabpanel' : undefined"
                :aria-labelledby="data.groups.length > 1 ? `drop-tab-${group.labelId}` : undefined">
                <p v-if="data.conditions.length" class="drop-condition">{{ data.conditions.join("。") }}。</p>
              </EnemyDropGroupPanel>
            </div>
          </div>
        </section>
        <section id="uses">
          <h2>养成用途</h2>
          <div class="series-box">
            <EnemySeriesTabs v-if="uses.length > 1" v-model="usageKind" section="usage" label="养成用途分类" :options="uses" class="usage-tabs" />
            <div v-for="group in uses" v-show="group.value === usageKind" :id="`usage-panel-${group.value}`" :key="group.value"
              :role="uses.length > 1 ? 'tabpanel' : undefined" :aria-labelledby="uses.length > 1 ? `usage-tab-${group.value}` : undefined">
              <h3 v-if="uses.length === 1" class="drop-title">{{ group.label }} <small>{{ group.count }}</small></h3>
              <div class="series-portraits" :data-kind="group.value">
                <NuxtLink v-for="entry in group.entries" :key="entry.key" :to="entry.to"
                  :class="entry.rarity ? `rarity-${entry.rarity}` : undefined">
                  <ArchiveImage :src="entry.image" alt="" /><span>{{ entry.name }}</span>
                </NuxtLink>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  </article>
</template>
<style src="~/assets/enemy-drop-series.css"></style>

<script setup lang="ts">
import taxonomy from "#build/material-taxonomy.json";
import type { ResourceKind, ResourceEntry } from "~/types";
import {
  enemyCatalogSections,
  enemyMatchesQuery,
  enemyTierChoices,
  orderEnemies,
  weeklyBossCategory,
} from "~/utils/enemy-catalog";
const props = defineProps<{ kind: ResourceKind }>();
const { archiveCounts } = useAppConfig();
const entries = shallowRef<ResourceEntry[]>();
const listFailed = ref(false);
async function loadList() {
  listFailed.value = false;
  try {
    const source = props.kind === "materials" ? await import("#build/material-list.json") : await import("#build/enemy-list.json");
    entries.value = source.default as ResourceEntry[];
  } catch {
    listFailed.value = true;
  }
}
const loading = loadList();
if (import.meta.server || useNuxtApp().isHydrating) await loading;
if (import.meta.server && listFailed.value) setResponseStatus(503);
const route = useRoute();
const router = useRouter();
const labels = { materials: "素材", enemies: "敌人" };
const query = computed({
  get: () => (typeof route.query.q === "string" ? route.query.q : ""),
  set: (q: string) => setFilter("q", q),
});
const category = computed(() =>
  route.query.category === "all"
    ? ""
    : typeof route.query.category === "string"
      ? route.query.category
      : props.kind === "materials"
        ? "养成材料"
        : "",
);
const subcategory = computed(() =>
  typeof route.query.type === "string" ? route.query.type : "",
);
const tier = computed(() => {
  if (typeof route.query.tier === "string") return route.query.tier;
  // Older bookmarks used this category to show all weekly bosses.
  return props.kind === "enemies" && category.value === weeklyBossCategory ? "征讨强敌" : "";
});
useArchiveBrowse(props.kind);
const all = computed(() =>
  props.kind === "materials" ? entries.value ?? [] : orderEnemies(entries.value ?? []),
);
const enemyCategories = computed(() => [...new Set(
  all.value.filter((e) => (!tier.value || (e.tier || "其他") === tier.value) && e.category !== weeklyBossCategory)
    .map((e) => e.category),
)]);
const subcategories = computed(
  () =>
    taxonomy
      .find((t) => t.name === category.value)
      ?.children.filter((c) =>
        all.value.some(
          (e) => e.category === category.value && e.subcategory === c,
        ),
      ) || [],
);
const materialScope = computed(() => category.value || "全部素材");
const primaryChoices = computed(() => props.kind === "materials"
  ? taxonomy.map(({ name }) => ({ value: name, label: name }))
  : enemyTierChoices(all.value));
const primaryKey = computed(() => props.kind === "materials" ? "category" : "tier");
const primaryValue = computed(() => props.kind === "materials" ? category.value : tier.value);
const secondaryValue = computed(() => props.kind === "materials" ? subcategory.value : category.value);
const secondaryOptions = computed(() => props.kind === "materials" ? subcategories.value : enemyCategories.value);
const showSecondary = computed(() => {
  if (props.kind === "materials" || !tier.value) return !!category.value;
  return enemyCategories.value.length > 1;
});
const secondaryLabel = computed(() => props.kind === "enemies" ? "族属" : category.value === "区域特产" ? "地区" : "类型");
function setFilter(key: string, value: string, hash?: string) {
  const next = { ...route.query, [key]: value || undefined };
  if (key === "category") {
    next.type = undefined;
    next.category =
      props.kind === "materials" ? value || "all" : value || undefined;
  }
  if (key === "tier" && props.kind === "enemies") next.category = undefined;
  router.replace({ query: next, hash });
}
const categoryOrder = (e: ResourceEntry) =>
  taxonomy.findIndex((t) => t.name === e.category);
const subtypeOrder = (e: ResourceEntry) =>
  taxonomy
    .find((t) => t.name === e.category)
    ?.children.indexOf(e.subcategory || "") ?? 0;
const filtered = computed(() => {
  const q = query.value.trim().toLocaleLowerCase();
  if (props.kind === "enemies") {
    return all.value.filter((e) =>
      (!tier.value || (e.tier || "其他") === tier.value) &&
      (!category.value || e.category === category.value) &&
      (!q || enemyMatchesQuery(e, q)),
    );
  }
  return all.value
    .filter(
      (e) =>
        (!q || e.tags.join(" ").toLocaleLowerCase().includes(q)) &&
        (!category.value || e.category === category.value) &&
        (!subcategory.value || e.subcategory === subcategory.value) &&
        (!tier.value || e.tier === tier.value),
    )
    .sort((a, b) =>
      categoryOrder(a) - categoryOrder(b) ||
      subtypeOrder(a) - subtypeOrder(b) ||
      (a.subcategory === "敌人掉落" ? 0 : b.rarity - a.rarity) ||
      Number(a.id) - Number(b.id),
    );
});
const enemyOverview = computed(() => !tier.value && !category.value && !query.value.trim());
const enemySections = computed(() => enemyCatalogSections(filtered.value, tier.value, enemyOverview.value));
const sections = computed(() => {
  const groups = new Map<
    string,
    {
      key: string;
      title: string;
      category: string;
      subcategory: string;
      items: ResourceEntry[];
    }
  >();
  for (const e of filtered.value) {
    const key = `${e.category}/${e.subcategory}`;
    if (!groups.has(key))
      groups.set(key, {
        key,
        title: category.value
          ? e.subcategory || e.category
          : `${e.category} · ${e.subcategory}`,
        category: e.category,
        subcategory: e.subcategory || "",
        items: [],
      });
    groups.get(key)!.items.push(e);
  }
  return [...groups.values()];
});
function viewSection(section: { category: string; subcategory: string }) {
  router.replace({
    hash: "#catalog-results",
    query: {
      ...route.query,
      category: section.category,
      type: section.subcategory,
    },
  });
}
useSeoMeta({
  title: () => `${labels[props.kind]}图鉴 · 月海亭`,
  description: () =>
    props.kind === "materials"
      ? "按用途和素材系列查找；同系列品阶集中展示，查询获取来源与养成用途。"
      : "查询敌人资料、掉落物与米游社地图分布。",
});
</script>
<template>
  <div class="catalog-page resource-catalog has-quick-nav" :data-page-pending="!entries && !listFailed ? '' : undefined">
    <DetailQuickNav :title="`${labels[kind]}图鉴`" />
    <div class="catalog-heading">
      <div>
        <div class="eyebrow">
          {{ kind === "materials" ? "MATERIAL ARCHIVE" : "ENEMY ARCHIVE" }}
        </div>
        <h1>
          {{ labels[kind] }}图鉴<span>
            / {{ archiveCounts[kind] }}{{ kind === "materials" ? " 组" : "" }}</span
          >
        </h1>
        <p>{{ kind === "materials" ? "把沿途的山海装进行囊。" : "荒野深处，谁的足音渐近？" }}</p>
      </div>
    </div>
    <div v-if="entries" class="filter-panel" :class="{ 'material-filter-panel': kind === 'materials' }">
      <div class="filter-top">
        <div class="search-box">
          <span aria-hidden="true">⌕</span>
          <input
            :value="query"
            @input="query = ($event.target as HTMLInputElement).value"
            type="search"
            :aria-label="`搜索${labels[kind]}`"
            :placeholder="
              kind === 'materials'
                ? `在${materialScope}中搜索名称、系列或来源…`
                : '搜索敌人名称、族属或地区…'
            "
          />
        </div>
        <button
          v-if="query || subcategory || tier || category !== (kind === 'materials' ? '养成材料' : '')"
          type="button"
          class="text-button"
          @click="router.replace({ query: {} })"
        >重置筛选 ↺</button>
      </div>
      <div
        class="filter-row"
        :class="{ 'material-primary-row': kind === 'materials' }"
        role="group"
        :aria-label="kind === 'materials' ? '素材分类' : '敌人类型'"
      >
        <span class="filter-label">{{ kind === 'materials' ? '分类' : '类型' }}</span>
        <div class="filter-options">
          <button
            :class="{ selected: !primaryValue }"
            :aria-pressed="!primaryValue"
            @click="setFilter(primaryKey, '')"
          >全部</button>
          <button
            v-for="choice in primaryChoices"
            :key="choice.value"
            :class="{ selected: primaryValue === choice.value }"
            :aria-pressed="primaryValue === choice.value"
            @click="setFilter(primaryKey, choice.value)"
          >{{ choice.label }}</button>
        </div>
      </div>
      <div
        v-if="showSecondary"
        class="filter-row material-secondary-row"
        role="group"
        :aria-label="kind === 'materials' ? `${category}细分` : '敌人族属'"
      >
        <span class="filter-label">{{ secondaryLabel }}</span>
        <div class="filter-options">
          <button
            :class="{ selected: !secondaryValue }"
            :aria-pressed="!secondaryValue"
            @click="setFilter(kind === 'materials' ? 'type' : 'category', '')"
          >全部</button>
          <button
            v-for="name in secondaryOptions"
            :key="name"
            :class="{ selected: secondaryValue === name }"
            :aria-pressed="secondaryValue === name"
            @click="setFilter(kind === 'materials' ? 'type' : 'category', name)"
          >{{ name }}</button>
        </div>
      </div>
      <div v-if="kind === 'materials' && query.trim() && category" class="material-search-scope">
        <span>正在搜索：{{ materialScope }}{{ subcategory ? ` / ${subcategory}` : "" }}</span>
        <button class="text-button" @click="setFilter('category', '')">在全部素材中搜索 ↗</button>
      </div>
      <span class="visually-hidden" role="status">
        {{ filtered.length }}{{ kind === "materials" ? " 组匹配素材" : " 条匹配资料" }}
      </span>
    </div>
    <div :id="entries ? 'catalog-results' : undefined">
      <div v-if="!entries" class="data-hint" role="status">
        <template v-if="listFailed">列表暂时无法读取。<button class="secondary-button" @click="loadList">重新加载</button></template>
        <template v-else>正在加载{{ labels[kind] }}列表…</template>
      </div>
      <template v-else-if="filtered.length && kind === 'materials'">
        <div v-if="query.trim() && sections.length > 1" class="material-category-section">
          <div class="section-heading">
            <h2>搜索结果 <small>· {{ filtered.length }} 组</small></h2>
          </div>
        </div>
        <section
          v-for="(section, sectionIndex) in sections"
          :key="section.key"
          class="material-category-section"
        >
          <div class="section-heading">
            <h2>
              {{ section.title }} <small>· {{ section.items.length }} 组</small>
            </h2>
            <button
              v-if="!subcategory && section.items.length > 12"
              class="text-button"
              :aria-label="`查看全部${section.title}`"
              @click="viewSection(section)"
            >
              查看全部 ↗
            </button>
          </div>
          <div class="entry-grid">
            <ResourceCard
              v-for="(entry, index) in subcategory ? section.items : section.items.slice(0, 12)"
              :first="sectionIndex === 0 && index === 0"
              :key="entry.id"
              :entry="entry"
            />
          </div>
        </section>
      </template>
      <template v-else-if="filtered.length">
        <div v-if="query.trim() && enemySections.length > 1" class="material-category-section">
          <div class="section-heading">
            <h2>搜索结果 <small>· {{ filtered.length }} 个</small></h2>
          </div>
        </div>
        <section v-for="(section, sectionIndex) in enemySections" :key="section.title" class="material-category-section">
          <div class="section-heading">
            <h2>{{ section.title }} <small>· {{ section.total }} 个</small></h2>
            <button
              v-if="section.total > section.items.length"
              class="text-button"
              :aria-label="`查看全部${section.title}`"
              @click="setFilter('tier', section.tier, '#catalog-results')"
            >查看全部 ↗</button>
          </div>
          <div class="entry-grid" :class="{ 'enemy-overview-grid': enemyOverview }">
            <ResourceCard v-for="(entry, index) in section.items" :key="entry.id" :entry="entry" :first="sectionIndex === 0 && index === 0" />
          </div>
        </section>
      </template>
      <template v-else>
        <div v-if="kind === 'materials'" class="material-category-section">
          <div class="section-heading">
            <h2>{{ subcategory || (query.trim() ? '搜索结果' : materialScope) }} <small>· 0 组</small></h2>
          </div>
        </div>
        <div class="empty-state">
          <span>✧</span>
          <h2>没有找到对应资料</h2>
          <p>{{ kind === 'enemies' ? '试试其他敌人名称，或清除筛选查看全部敌人。' : '试试其他品阶名称，或者放宽筛选条件。' }}</p>
          <button class="secondary-button" @click="router.replace({ query: {} })">
            清除筛选
          </button>
        </div>
      </template>
    </div>
  </div>
</template>
<style scoped>
@media (min-width: 761px) {
  .enemy-overview-grid { grid-template-columns: repeat(4, minmax(0, 1fr)); }
}
@media (min-width: 1100px) {
  .enemy-overview-grid { grid-template-columns: repeat(8, minmax(0, 1fr)); gap: 12px; }
}
</style>

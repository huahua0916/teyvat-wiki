<script setup lang="ts">
import type { Kind } from "~/types";
import { type CatalogSort, compareCatalogEntries, defaultCatalogSort } from "~/utils/catalog-sort";
const props = defineProps<{ kind: Kind }>();
const { browseEntries } = useCatalog();
const route = useRoute();
const router = useRouter();
const resolveElement = (value: unknown) =>
  typeof value === "string" && value !== "无" ? value : "";
const query = ref(typeof route.query.q === "string" ? route.query.q : "");
const element = ref(resolveElement(route.query.element));
const rarity = ref(
  typeof route.query.rarity === "string" ? route.query.rarity : "",
);
const weapon = ref(
  typeof route.query.weapon === "string" ? route.query.weapon : "",
);
const resolveSort = (value: unknown): CatalogSort =>
  value === "name" ? "name" : defaultCatalogSort;
const sort = ref<CatalogSort>(resolveSort(route.query.sort));
const sortOptions = computed(() => [
  { value: defaultCatalogSort, label: "默认排序" },
  { value: "name", label: "名称排序" },
]);
useArchiveBrowse(props.kind);
const all = computed(() => browseEntries.filter((entry) => entry.kind === props.kind));
const elements = computed(() =>
  [...new Set(all.value.map((e) => e.element).filter(Boolean))].sort(),
);
const weapons = computed(() => [
  ...new Set(all.value.map((e) => e.weaponType).filter(Boolean)),
]);
const rarities = computed(() =>
  [...new Set(all.value.map((e) => e.rarity))].sort((a, b) => b - a),
);
const filtered = computed(() => {
  const q = query.value.trim().toLocaleLowerCase();
  const result = all.value.filter(
    (e) =>
      (!q || `${e.name} ${e.tags.join(" ")}`.toLocaleLowerCase().includes(q)) &&
      (!element.value || e.element === element.value) &&
      (!rarity.value || e.rarity === Number(rarity.value)) &&
      (!weapon.value || e.weaponType === weapon.value),
  );
  return result.sort((a, b) => compareCatalogEntries(a, b, sort.value));
});
const titles = {
  characters: ["CHARACTER ARCHIVE", "每一次相遇，都是旅途的意义。"],
  weapons: ["WEAPON ARCHIVE", "锋芒所向，皆有故事。"],
  artifacts: ["ARTIFACT ARCHIVE", "拾起时光散落的回响。"],
};
let syncingRoute = false;
watch(
  () => route.query,
  (q) => {
    syncingRoute = true;
    query.value = typeof q.q === "string" ? q.q : "";
    element.value = resolveElement(q.element);
    rarity.value = typeof q.rarity === "string" ? q.rarity : "";
    weapon.value = typeof q.weapon === "string" ? q.weapon : "";
    sort.value = resolveSort(q.sort);
    nextTick(() => {
      syncingRoute = false;
    });
  },
);
onMounted(() => {
  if (route.query.element === "无") {
    const { element: _element, ...query } = route.query;
    router.replace({ query });
  }
});
watch([query, element, rarity, weapon, sort], () => {
  if (!syncingRoute)
    router.replace({
      query: {
        q: query.value || undefined,
        element: element.value || undefined,
        rarity: rarity.value || undefined,
        weapon: weapon.value || undefined,
        sort: sort.value === defaultCatalogSort ? undefined : sort.value,
      },
    });
});
function reset() {
  query.value = "";
  element.value = "";
  rarity.value = "";
  weapon.value = "";
  sort.value = defaultCatalogSort;
}
useSeoMeta({
  title: () => `${kindLabels[props.kind]}图鉴 · 提瓦特图鉴`,
  description: () => titles[props.kind][1],
});
</script>
<template>
  <div class="catalog-page has-quick-nav" :data-archive-kind="kind" :class="{ 'artifact-catalog': kind === 'artifacts' }">
    <DetailQuickNav :title="`${kindLabels[kind]}图鉴`" />
    <div class="catalog-heading">
      <div>
        <div class="eyebrow">{{ titles[kind][0] }}</div>
        <h1>
          {{ kindLabels[kind] }}图鉴<span> / {{ all.length }}</span>
        </h1>
        <p>{{ titles[kind][1] }}</p>
      </div>
    </div>
    <div class="filter-panel">
      <div class="filter-top">
        <div class="search-box">
          <span aria-hidden="true">⌕</span
          ><input
            :value="query"
            @input="query = ($event.target as HTMLInputElement).value"
            type="search"
            :placeholder="`搜索${kindLabels[kind]}名称…`"
            :aria-label="`搜索${kindLabels[kind]}`"
          />
        </div>
        <label class="sort-label"
          >排序<AppSelect :archive-menu="kind === 'artifacts' ? true : 'responsive'" label="排序" v-model="sort" :options="sortOptions"
        /></label>
        <button
          v-if="query || element || rarity || weapon || sort !== defaultCatalogSort"
          type="button"
          class="text-button"
          @click="reset"
        >重置筛选 ↺</button>
      </div>
      <div v-if="kind === 'characters'" class="filter-row">
        <span class="filter-label">元素</span>
        <div class="filter-options">
          <button
            :class="{ selected: !element }"
            :aria-pressed="!element"
            @click="element = ''"
          >
            全部</button
          ><button
            v-for="value in elements"
            :key="value"
            :class="{ selected: element === value }"
            :style="{ '--filter-color': elementColors[value] || '#be9963' }"
            :aria-pressed="element === value"
            @click="element = value"
          >
            <i class="element-dot" />{{ value }}
          </button>
        </div>
      </div>
      <div v-if="weapons.length" class="filter-row">
        <span class="filter-label">武器</span>
        <div class="filter-options">
          <button
            :class="{ selected: !weapon }"
            :aria-pressed="!weapon"
            @click="weapon = ''"
          >
            全部</button
          ><button
            v-for="value in weapons"
            :key="value"
            :class="{ selected: weapon === value }"
            :aria-pressed="weapon === value"
            @click="weapon = value"
          >
            {{ value }}
          </button>
        </div>
      </div>
      <div class="filter-row">
        <span class="filter-label">{{ kind === "artifacts" ? "最高星级" : "星级" }}</span>
        <div class="filter-options">
          <button
            :class="{ selected: !rarity }"
            :aria-pressed="!rarity"
            @click="rarity = ''"
          >
            全部</button
          ><button
            v-for="value in rarities"
            :key="value"
            :class="{ selected: rarity === String(value) }"
            :aria-pressed="rarity === String(value)"
            @click="rarity = String(value)"
          >
            {{ value }} 星
          </button>
        </div>
      </div>
      <span class="visually-hidden" role="status">{{ filtered.length }} 条匹配资料</span>
    </div>
    <div v-if="filtered.length" class="entry-grid">
      <EntryCard
        v-for="(entry, index) in filtered"
        :key="`${entry.id}:${entry.variantElement || ''}`"
        :entry="entry"
        :index="index"
      />
    </div>
    <div v-else class="empty-state">
      <span>✧</span>
      <h2>还没有找到对应资料</h2>
      <p>试试其他名称，或者放宽筛选条件。</p>
      <button class="secondary-button" @click="reset">清除筛选</button>
    </div>
  </div>
</template>

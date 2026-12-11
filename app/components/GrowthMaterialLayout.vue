<script setup lang="ts">
import type { RouteLocationRaw } from "vue-router";
import type { ResourceDetail } from "~/types";
import { materialExperience } from "~/utils/graded-materials";
import { variantElement } from "~/utils/traveler-variants";

const props = defineProps<{
  material: ResourceDetail | undefined;
  title: string;
  overviewTitle?: string;
  typeLabel?: string;
  hideRarity?: boolean;
  description?: string;
  picker?: { id: string; label: string };
  usageKind?: "characters" | "weapons";
  usageLabel?: string | null;
  usageTitle?: string;
  usageCount?: string;
  planMaterialName?: string;
  sourcePlan?: { name: string; to: RouteLocationRaw };
  needed: number;
}>();
const experience = computed(() => props.material && materialExperience(props.material));
const overviewHeading = computed(() => props.overviewTitle || "素材简介");
const usageHeading = computed(() => props.usageTitle || (props.usageLabel ? "养成用途" : ""));
const anchors = computed(() => [
  ...(props.picker ? [props.picker] : []),
  ...(props.material ? [
    { id: "resource-overview", label: overviewHeading.value },
    { id: "sources", label: "获取途径" },
    ...(usageHeading.value ? [{ id: "uses", label: usageHeading.value }] : []),
  ] : []),
]);
const { entries, defaultCatalogPositions } = useCatalog();
const travelers = new Set(entries.filter(e => e.variantElements?.length).map(e => e.id));
const usageEntries = computed(() => (props.material?.usedBy || []).filter(entry => entry.kind === (props.usageKind || "characters")));
const portraits = computed(() => usageEntries.value
  .flatMap(entry => {
    const elements = Array.isArray(entry.travelerElements) ? entry.travelerElements
      : [...new Set(entry.talentUses?.map(talent => variantElement(talent.variant)).filter(Boolean))];
    return (elements.length ? elements : [""]).map(element => {
      const base = `${entry.kind}/${entry.id}`;
      const key = element ? `${base}/${element}` : base;
      const allElements = entry.travelerElements === "all" || (travelers.has(entry.id) && entry.uses?.includes("等级突破"));
      const suffix = element || (allElements ? "全元素" : "");
      return {
        key, name: suffix ? `${entry.name}（${suffix}）` : entry.name, image: entry.image,
        to: { path: `/${base}`, query: element ? { element } : undefined, hash: "#materials" },
        position: defaultCatalogPositions.value.get(key),
      };
    });
  })
  .sort((a, b) => (a.position?.index ?? Infinity) - (b.position?.index ?? Infinity)));
</script>

<template>
  <article class="detail-page resource-detail material-detail growth-material-detail has-quick-nav">
    <DetailQuickNav kind="materials" :title="title" />
    <div class="detail-layout">
      <DetailAnchorNav :items="anchors" />
      <div class="detail-content series-content">
        <ClientOnly>
          <div v-if="sourcePlan" class="resource-context">
            <span>来自 {{ sourcePlan.name }} 的养成计算<span v-if="needed"> · {{ planMaterialName || '本次' }}需要 <strong>{{ needed.toLocaleString("zh-CN") }}</strong></span></span>
            <NuxtLink :to="sourcePlan.to">返回养成计划 ↗</NuxtLink>
          </div>
        </ClientOnly>
        <section v-if="picker" :id="picker.id">
          <h2>{{ picker.label }}</h2>
          <slot name="picker" />
        </section>
        <slot v-if="!material" name="status" />
        <section v-else id="resource-overview">
          <h2>{{ overviewHeading }}</h2>
          <div :id="picker ? `material-${material.id}` : undefined" class="series-box series-intro">
            <MaterialSpriteImage :src="material.referenceImage?.src || material.image" alt="" eager />
            <div class="boss-identity">
              <h1 :aria-live="picker ? 'polite' : undefined">{{ material.name }}</h1>
              <div class="boss-meta">
                <span v-if="!hideRarity && material.rarity > 0" class="boss-stars" :aria-label="`${material.rarity}星`">{{ "✦".repeat(material.rarity) }}</span>
                <span v-if="!experience">{{ typeLabel || material.subcategory }}</span>
                <span v-if="material.referenceImage">{{ material.referenceImage.label }}</span>
              </div>
            </div>
            <p v-if="description !== ''" id="resource-description">{{ description ?? experience?.description ?? material.description }}</p>
            <slot name="intro-details" />
            <dl v-if="experience" id="uses" class="experience-effect">
              <dt>{{ experience.unit }}</dt>
              <dd><strong>{{ experience.amount.toLocaleString("zh-CN") }}</strong> {{ experience.label }}</dd>
            </dl>
          </div>
        </section>
        <section v-if="material" id="sources">
          <h2>获取途径</h2>
          <div id="drops-from" class="series-box"><slot name="sources" /></div>
        </section>
        <section v-if="material && usageHeading" id="uses">
          <h2 :class="{ 'growth-heading-count': usageCount }">{{ usageHeading }}<small v-if="usageCount">{{ usageCount }}</small></h2>
          <slot name="usage" :portraits="portraits">
            <div class="series-box">
              <slot name="usage-details" />
              <h3 v-if="usageLabel" class="drop-title">{{ usageLabel }} <small>{{ usageEntries.length }} {{ usageKind === 'weapons' ? '把' : '位' }}</small></h3>
              <div v-if="usageLabel || usageKind" class="series-portraits" :data-kind="usageKind || 'characters'">
                <NuxtLink v-for="entry in portraits" :key="entry.key" :to="entry.to"
                  :class="entry.position && `rarity-${entry.position.rarity}`">
                  <ArchiveImage :src="entry.image" alt="" /><span>{{ entry.name }}</span>
                </NuxtLink>
              </div>
            </div>
          </slot>
        </section>
      </div>
    </div>
  </article>
</template>

<style src="~/assets/enemy-drop-series.css"></style>
<style scoped>
.growth-heading-count { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }
.growth-heading-count small { color: var(--drop-muted); font: 400 12px/1.45 var(--sans, sans-serif); }
.experience-effect {
  grid-column: 1 / -1;
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  margin: 10px 0 0;
  padding-top: 8px;
  border-top: 1px solid var(--line);
  color: var(--drop-muted);
  font-size: 13px;
}
.experience-effect dd { margin: 0; color: var(--green); }
.experience-effect strong { font-size: 18px; font-variant-numeric: tabular-nums; }
</style>

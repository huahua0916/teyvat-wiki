<script setup lang="ts">
import { NuxtLink } from "#components";
import type { Acquisition, Kind } from "~/types";
const props = defineProps<{ items: Acquisition[]; kind: Kind }>();
const weapon = computed(() => props.kind === "weapons");
const expanded = ref(false);
const visible = computed(() =>
  weapon.value || expanded.value ? props.items : props.items.slice(0, 6),
);
function destinationLabel(url: string) {
  if (url.startsWith("https://act.mihoyo.com/ys/app/interactive-map/")) return "查看地图";
  if (url.startsWith("/enemies/") && url.endsWith("#drops")) return "查看掉落";
  return "查看详情";
}
</script>
<template>
  <div class="archive-acquisition">
    <div v-if="kind === 'artifacts'" class="section-heading">
      <h2>获取途径</h2>
    </div>
    <p v-if="!items.length" class="resource-note">
      获取途径暂未核对，后续补充。
    </p>
    <template v-else>
      <div v-if="kind === 'artifacts'" class="acquisition-grid artifact-methods">
        <div v-for="item in visible" :key="item.title + (item.url || '')" class="artifact-method">
          <component
            :is="item.url ? NuxtLink : 'div'"
            class="artifact-destination"
            :to="item.url"
            :target="item.url && !item.url.startsWith('/') ? '_blank' : undefined"
          >
            <ArchiveImage v-if="item.image" :src="item.image" alt="" />
            <span class="artifact-method-copy">
              <strong>{{ item.title }}</strong>
              <span v-if="item.description">{{ item.description }}</span>
            </span>
            <span v-if="item.url" class="artifact-action">{{ destinationLabel(item.url) }} <span aria-hidden="true">{{ item.url.startsWith('/') ? '→' : '↗' }}</span></span>
          </component>
        </div>
      </div>
      <div v-else class="acquisition-grid" :class="{ 'weapon-methods': weapon && items.length > 1 }">
        <div
          v-for="(item, index) in visible"
          :key="index"
          class="acquisition-item"
          :class="{ 'has-periods': item.periods }"
        >
          <ArchiveImage v-if="item.image" :src="item.image" :alt="item.title" />
          <div>
            <NuxtLink v-if="!weapon && item.url?.startsWith('/')" :to="item.url"
              >{{ item.title }} ↗</NuxtLink
            >
            <a
              v-else-if="!weapon && item.url"
              :href="item.url"
              target="_blank"
              rel="noopener noreferrer"
              >{{ item.title }} ↗</a
            >
            <strong v-else>{{ item.title }}</strong>
            <p v-if="item.description">{{ item.description }}</p>
            <dl v-if="item.periods" class="wish-periods">
              <div v-for="row in item.periods" :key="row.label">
                <dt>{{ row.label }}</dt>
                <dd>
                  <span v-for="phase in row.values" :key="phase.label">
                    {{ phase.label }}
                  </span>
                </dd>
              </div>
            </dl>
            <a
              v-if="!weapon && item.source"
              :href="item.source"
              target="_blank"
              rel="noopener noreferrer"
              class="acquisition-source"
              >资料来源 ↗</a
            >
          </div>
        </div>
      </div>
      <button
        v-if="!weapon && items.length > 6"
        class="text-button"
        :aria-expanded="expanded"
        @click="expanded = !expanded"
      >
        {{ expanded ? "收起" : `展开其余 ${items.length - 6} 项来源` }}
      </button>
    </template>
  </div>
</template>
<style scoped>
.acquisition-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}
.artifact-methods { align-items: start; }
.artifact-method:only-child { grid-column: 1 / -1; }
.artifact-destination {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 48px;
  padding: 11px 14px;
  border-left: 3px solid #997343;
  border-radius: 2px 7px 7px 2px;
  background: #f1ecdf;
}
a.artifact-destination:hover { background: #ebe5d6; }
.artifact-destination:focus-visible {
  outline: 2px solid var(--green);
  outline-offset: 2px;
}
.artifact-destination img { width: 36px; height: 36px; object-fit: contain; }
.artifact-method-copy { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.artifact-method-copy strong { display: block; font-size: 15px; color: var(--ink); }
.artifact-method-copy > span { display: block; margin-top: 2px; font-size: 12px; line-height: 1.6; color: #596459; }
.artifact-action { flex: none; font-size: 13px; font-weight: 600; color: var(--green); }
.acquisition-item,
.weapon-methods {
  padding: 14px;
  border: 1px solid var(--line);
  border-radius: 7px;
  background: #fffef9;
}
.acquisition-item {
  display: flex;
  align-items: center;
  gap: 12px;
}
.weapon-methods {
  grid-template-columns: minmax(0, 1fr);
  gap: 8px;
}
.weapon-methods .acquisition-item {
  display: block;
  padding: 0;
  border: 0;
  background: transparent;
}
.weapon-methods .acquisition-item:not(.has-periods) > div {
  display: grid;
  grid-template-columns: 6.5em minmax(0, 1fr);
  align-items: baseline;
  gap: 12px;
  font-size: 13px;
}
.weapon-methods .acquisition-item p { margin: 0; }
.acquisition-item.has-periods { grid-column: 1 / -1; }
.wish-periods { margin: 8px 0; }
.wish-periods > div { display: flex; align-items: baseline; gap: 12px; margin: 5px 0; }
.wish-periods dt { flex: 0 0 6em; color: #65775d; font-size: 11px; }
.wish-periods dd { display: flex; flex-wrap: wrap; gap: 3px 12px; margin: 0; font-size: 12px; }
.wish-periods dd span { white-space: nowrap; }
.acquisition-item img {
  width: 42px;
  height: 42px;
  object-fit: contain;
}
.acquisition-item strong,
.acquisition-item a {
  font-size: 13px;
  font-weight: 600;
  color: #416951;
}
.acquisition-item p {
  font-size: 11px;
  line-height: 1.8;
  margin: 5px 0;
  color: #7c8c73;
}
.acquisition-item .acquisition-source {
  font-size: 10px;
  font-weight: 400;
  color: #8b987e;
}
.text-button {
  margin-top: 12px;
}
@media (max-width: 760px) {
  .acquisition-grid {
    grid-template-columns: 1fr;
  }
  .acquisition-item,
  .weapon-methods {
    padding: 12px;
  }
}
</style>

<script setup lang="ts">
import { emptyFilters, matches, primaryStats, secondaryStats, sortStats, statOption, type WarehouseFilters } from '~/domain/artifact-warehouse';
import type { OwnedArtifact, Stat } from '~/domain/my-artifacts';
import { sortedArtifactSets } from '~/utils/my-artifact-options';

const props = defineProps<{
  mode:'filter'|'sort';
  items:OwnedArtifact[];
  slot:number;
  filters:WarehouseFilters;
  sort:Stat[];
}>();
const emit = defineEmits<{close:[]; filter:[filters:WarehouseFilters]; sort:[stats:Stat[]]}>();
const sorting = computed(() => props.mode === 'sort');
const tabs = { sets:'套装', mains:'主词条', subs:'副词条' };
const tab = ref<keyof typeof tabs>('sets');
const pane = ref<HTMLElement>();
const draft = ref<WarehouseFilters>({
  sets:[...props.filters.sets], mains:[...props.filters.mains], subs:[...props.filters.subs], mode:props.filters.mode,
});
const priority = ref([...props.sort]);
const slotItems = computed(() => props.items.filter(a => props.slot === -1 || a.slot === props.slot));
const total = computed(() => slotItems.value.filter(a => matches(a,draft.value)).length);
const ownedSets = computed(() => {
  const ids = new Set(props.items.map(item => item.set));
  return sortedArtifactSets.filter(set => ids.has(set.id));
});
const setCounts = computed(() => {
  const counts = new Map<string,number>();
  for (const item of slotItems.value) {
    if (matches(item,draft.value,true)) counts.set(item.set,(counts.get(item.set) ?? 0) + 1);
  }
  return counts;
});
const availableMain = computed(() => new Set(slotItems.value.map(a => a.main.stat)));
const availableSort = computed(() => new Set(props.items.flatMap(a => [a.main.stat,...a.subs.map(s => s.stat)])));
function toggle<T>(list:T[], key:T) {
  const i = list.indexOf(key);
  if (i === -1) list.push(key);
  else list.splice(i,1);
}
function reset() {
  if (sorting.value) emit('sort',[]);
  else {
    draft.value = emptyFilters();
    if (pane.value) pane.value.scrollTop = 0;
  }
}
watch(tab, () => { if (pane.value) pane.value.scrollTop = 0; });
</script>

<template>
  <ArtifactWarehouseDialog :title="sorting ? '圣遗物排序' : '筛选圣遗物'"
    :icon="sorting ? 'order' : 'funnel'" @close="emit('close')">
    <section id="yr-flyout" :class="{ 'yr-sorting':sorting }">
      <div v-if="sorting" id="yr-sort-pane">
        <div class="yr-order-head">
          <h2>属性优先级</h2>
          <span id="yr-priority" aria-live="polite">{{ priority.length ? priority.map(s=>statOption(s,true)).join(' › ') : '0 / 3' }}</span>
        </div>
        <div class="yr-options" id="yr-properties" role="group" aria-label="按优先级选择最多三条属性">
          <button v-for="stat in sortStats" :key="stat" :data-option="stat" :aria-pressed="priority.includes(stat)"
            :disabled="!availableSort.has(stat) || (!priority.includes(stat) && priority.length >= 3)" @click="toggle(priority,stat)">
            <b v-if="priority.includes(stat)">{{ priority.indexOf(stat)+1 }}</b>{{ statOption(stat,true) }}
          </button>
        </div>
      </div>
      <div v-else id="yr-filter-pane" ref="pane">
        <div id="yr-categories" role="group" aria-label="筛选条件">
          <button v-for="(name,key) in tabs" :key="key" :aria-pressed="tab===key"
            :data-count="draft[key].length || undefined" @click="tab=key">{{ name }}</button>
        </div>
        <div v-if="tab==='subs'" id="yr-sub-mode" role="group" aria-label="副词条匹配方式">
          <button :aria-pressed="draft.mode==='all'" @click="draft.mode='all'">同时包含</button>
          <button :aria-pressed="draft.mode==='any'" @click="draft.mode='any'">包含任一</button>
        </div>
        <div id="yr-choices" class="yr-options" :data-kind="tab" role="group" :aria-label="tabs[tab]">
          <template v-if="tab==='sets'">
            <button v-for="set in ownedSets" :key="set.id" :aria-pressed="draft.sets.includes(set.id)" @click="toggle(draft.sets,set.id)">
              <span class="yr-icon"><ArchiveImage :src="set.pieces[set.slots[0]!]?.image || ''" alt=""/></span>
              <span class="yr-set-name"><strong>{{ set.name }}</strong><small>{{ setCounts.get(set.id) || 0 }} 件</small></span>
              <svg v-if="draft.sets.includes(set.id)" aria-hidden="true"><use href="#yr-check"/></svg>
            </button>
          </template>
          <template v-else>
            <button v-for="stat in tab==='mains' ? primaryStats : secondaryStats" :key="stat" :data-option="stat"
              :aria-pressed="draft[tab].includes(stat)" :disabled="tab==='mains' && !availableMain.has(stat)"
              @click="toggle(tab==='mains' ? draft.mains : draft.subs,stat)">
              {{ statOption(stat,true) }}
              <svg v-if="draft[tab].includes(stat)" aria-hidden="true"><use href="#yr-check"/></svg>
            </button>
          </template>
        </div>
      </div>
      <div class="yr-actions">
        <button id="yr-reset-button" @click="reset"><svg aria-hidden="true"><use href="#yr-reset"/></svg>重置</button>
        <button id="yr-apply" class="yr-primary" @click="sorting ? emit('sort',priority) : emit('filter',draft)">
          确认<span v-if="!sorting" aria-live="polite">{{ total }} 件</span>
        </button>
      </div>
    </section>
  </ArtifactWarehouseDialog>
</template>

<script setup lang="ts">
import { slots, type ArtifactInput, type Stat } from '~/domain/my-artifacts';
import { emptyFilters, filterCount, matches, orderArtifacts, showcaseArtifacts } from '~/domain/artifact-warehouse';
import { readPublicShowcase, readPastedShowcase, StaticShowcaseError } from '~/services/public-showcase';
import '~/assets/artifact-grid.css';
import '~/assets/artifact-warehouse.css';

const store = useMyArtifacts();
const { items, ready, busy, owner } = store;
const api = useRuntimeConfig().app.baseURL.replace(/\/$/, '') + '/api/showcase';
const slotNames = ['全部', ...slots];
const icons = ['all','flower','feather','sands','cup','crown'];
const slot = ref(-1);
const filters = ref(emptyFilters());
const priority = ref<Stat[]>([]);
const active = ref<'filter'|'sort'|'manual'|'paste'>();
const count = computed(() => filterCount(filters.value));
const visible = computed(() => orderArtifacts(items.value.filter(a =>
  (slot.value < 0 || a.slot === slot.value) && matches(a,filters.value)), priority.value));
const uid = ref('');
const uidInput = ref<HTMLInputElement>();
const pasted = ref('');
const importing = ref(false);
const error = ref('');
const disabled = computed(() => !ready.value || busy.value || importing.value);
let request:AbortController | undefined;

function reset() {
  filters.value = emptyFilters();
  priority.value = [];
}
function close() {
  active.value = undefined;
  error.value = '';
}
function imported() {
  close();
  filters.value = emptyFilters();
  slot.value = -1;
}
watch([items, slot], () => {
  const main = new Set(items.value.filter(a => slot.value < 0 || a.slot === slot.value).map(a => a.main.stat));
  filters.value.mains = filters.value.mains.filter(s => main.has(s));
  const available = new Set(items.value.flatMap(a => [a.main.stat,...a.subs.map(s => s.stat)]));
  priority.value = priority.value.filter(s => available.has(s));
});
watch(owner, () => {
  request?.abort();
  importing.value = false;
  uid.value = pasted.value = '';
  close();
  slot.value = -1;
  reset();
}, {flush:'sync'});
onBeforeUnmount(() => request?.abort());

async function lookup() {
  if (disabled.value) return;
  const id = uid.value.trim();
  if (!/^[1-9][0-9]{8,9}$/.test(id)) {
    error.value = '请输入 9 或 10 位数字 UID。';
    uidInput.value?.focus();
    return;
  }
  error.value = '';
  importing.value = true;
  const controller = new AbortController();
  request = controller;
  try {
    const result = active.value === 'paste' ? await readPastedShowcase(id,pasted.value)
      : await readPublicShowcase(api,id,controller.signal);
    const batch = await showcaseArtifacts(result);
    if (controller.signal.aborted) return;
    await store.add(batch);
    if (controller.signal.aborted) return;
    uid.value = pasted.value = '';
    imported();
  } catch (e) {
    if (controller.signal.aborted) return;
    if (e instanceof StaticShowcaseError) active.value = 'paste';
    else error.value = e instanceof TypeError ? '展柜导入失败，请重试。' : (e as Error).message;
  } finally {
    if (request === controller) importing.value = false;
  }
}
async function save(item:ArtifactInput) {
  if (disabled.value) return;
  const scope = owner.value;
  error.value = '';
  try {
    await store.add([item]);
    if (scope === owner.value) imported();
  } catch (e) {
    if (scope === owner.value) error.value = (e as Error).message;
  }
}
</script>

<template>
  <section class="artifact-warehouse" aria-label="我的圣遗物仓库">
    <ArtifactWarehouseIcons/>
    <div class="yr-methods">
      <form id="yr-uid-form" aria-label="UID 导入" @submit.prevent="lookup">
        <svg aria-hidden="true"><use href="#yr-user"/></svg>
        <input id="yr-uid" ref="uidInput" v-model.trim="uid" inputmode="numeric" aria-label="输入 UID" autocomplete="off"
          enterkeyhint="go" maxlength="10" placeholder="输入 UID" :readonly="importing" @input="error='';pasted=''">
        <button class="yr-primary" :disabled="disabled" :aria-busy="importing">{{ importing ? '导入中…' : '展柜导入' }}</button>
      </form>
      <button id="yr-manual" aria-haspopup="dialog" :aria-expanded="active==='manual'" :disabled="disabled" @click="error='';active='manual'">
        <svg aria-hidden="true"><use href="#yr-pen"/></svg>手动导入
      </button>
    </div>
    <p v-if="!active && (error || store.error.value)" role="alert" class="yr-error">
      {{ error || store.error.value }}
      <button v-if="store.error.value" @click="error='';store.load()">重新加载</button>
    </p>
    <section class="yr-controls" aria-label="圣遗物分类和筛选">
      <div class="yr-slots" role="group" aria-label="按部位分类">
        <button v-for="(name,i) in slotNames" :key="name" :aria-pressed="slot===i-1" @click="slot=i-1">
          <svg aria-hidden="true"><use :href="'#yr-'+icons[i]"/></svg>{{ name }}
        </button>
      </div>
      <div class="yr-heading" id="yr-tools">
        <h2>圣遗物 <span id="yr-total" aria-live="polite">{{ ready ? visible.length+' 件' : '…' }}</span></h2>
        <button aria-haspopup="dialog" :aria-expanded="active==='filter'" @click="active='filter'">
          <svg aria-hidden="true"><use href="#yr-funnel"/></svg>筛选<span v-if="count" class="yr-tool-count">{{ count }}</span>
        </button>
        <button aria-haspopup="dialog" :aria-expanded="active==='sort'" @click="active='sort'">
          <svg aria-hidden="true"><use href="#yr-order"/></svg>排序<span v-if="priority.length" class="yr-tool-count">{{ priority.length }}</span>
        </button>
        <button aria-label="重置筛选和排序" :disabled="!priority.length && !count" @click="reset">
          <svg aria-hidden="true"><use href="#yr-reset"/></svg>重置
        </button>
      </div>
    </section>
    <ul v-if="visible.length" id="yr-list" class="yr-library artifact-grid" aria-label="圣遗物卡片">
      <li v-for="item in visible" :key="item.id"><ArtifactWarehouseCard :item="item" :priority="priority"/></li>
    </ul>
    <ArtifactWarehouseTools v-if="active==='filter' || active==='sort'" :mode="active" :items="items" :slot="slot"
      :filters="filters" :sort="priority" @close="close" @filter="filters=$event;close()" @sort="priority=$event;close()"/>
    <ArtifactManualImport v-if="active==='manual'" :slot="slot" :busy="busy" :error="error" @close="close" @save="save"/>
    <ArtifactWarehouseDialog v-if="active==='paste'" title="展柜导入" icon="user" :busy="importing" @close="close">
      <form class="yr-paste" @submit.prevent="lookup">
        <a :href="'https://enka.network/api/uid/'+uid" target="_blank" rel="noopener noreferrer">打开公开展柜数据 ↗</a>
        <textarea v-model="pasted" aria-label="公开展柜数据" rows="6" placeholder="粘贴完整的展柜 JSON 数据" spellcheck="false"/>
        <p v-if="error" role="alert" class="yr-error">{{ error }}</p>
        <button class="yr-primary" :disabled="!pasted.trim() || importing">读取并导入</button>
      </form>
    </ArtifactWarehouseDialog>
  </section>
</template>

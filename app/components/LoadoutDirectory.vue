<script setup lang="ts">
import { useLoadoutRoster } from '~/composables/useLoadoutRoster';
import { loadoutAdditions, loadoutRoster } from '~/calculator/loadout-roster';
import { savedLoadoutCounts } from '~/calculator/ganyu/loadout-store.js';
import type { CharacterInput } from '~/domain/my-characters';
import { loadoutsPath, loadoutSetsLink } from '~/utils/character-tools';

const props = defineProps<{ damage?: boolean }>();
const title = props.damage ? '伤害计算' : '角色配装';
const directory = props.damage ? '/calculator' : loadoutsPath;
const route = useRoute();
const router = useRouter();
const uid = computed(() => String(route.query[props.damage ? 'uid' : 'roster'] || ''));
const { store, accounts, account, members } = useLoadoutRoster(() => uid.value);
const saved = shallowRef(new Map<string, number>());
const libraryError = ref(false);
const loading = ref(false);
const retry = ref(0);
const picker = ref(false);
const lookupForm = useTemplateRef('lookupForm');
const roster = computed(() => loadoutRoster(members.value, saved.value));
const owned = computed(() => new Set(roster.value.filter(r => r.count).map(r => r.actor.key)));

watch([store.owner, uid], () => { picker.value = false; });
watch([store.owner, uid, () => !!account.value, retry], async ([owner, key, available], _, onCleanup) => {
  saved.value = new Map();
  libraryError.value = false;
  loading.value = available;
  if (!available) return;
  let stale = false;
  onCleanup(() => { stale = true; });
  try {
    const counts = await savedLoadoutCounts(owner, key);
    if (!stale) saved.value = counts;
  } catch {
    if (!stale) libraryError.value = true;
  } finally {
    if (!stale) loading.value = false;
  }
}, { immediate: import.meta.client });

async function saveLookup(key: string, items: CharacterInput[]) {
  const owner = store.owner.value;
  const before = roster.value;
  await store.add(items, true, key);
  if (uid.value !== key || store.owner.value !== owner) return;
  if (store.error.value) throw new Error(store.error.value);
  return loadoutAdditions(before, roster.value);
}
function rosterTarget(roster: string) {
  if (props.damage) return { path: directory, query: { uid: roster } };
  const { character, plan, owner } = route.query;
  if (typeof character === 'string') {
    if (typeof plan === 'string' && typeof owner === 'string') {
      return { path: loadoutsPath, query: { roster, character, plan, owner } };
    }
    return loadoutSetsLink(roster, character);
  }
  return { path: loadoutsPath, query: { roster } };
}
function backToAccounts() {
  if (router.options.history.state.back === directory) router.back();
  else void router.replace(directory);
}
</script>

<template>
  <div class="tool-page has-quick-nav">
    <DetailQuickNav section="tools" :title="title" title-to-top :back-action="uid ? backToAccounts : undefined" />
    <section class="directory">
      <p v-if="store.error.value && !lookupForm?.hasFeedback" class="note" role="alert">
        {{ store.error.value }} <button type="button" @click="store.load()">重新加载</button>
      </p>
      <p v-if="!store.ready.value && !store.error.value" class="note" data-page-pending role="status">正在读取展柜…</p>
      <template v-else-if="store.ready.value">
        <template v-if="!uid">
          <header class="summary"><h2>{{ title }}</h2><small>{{ accounts.length }} 个 UID</small></header>
          <CharacterUidList v-if="accounts.length" :accounts="accounts" :target="rosterTarget" show-uid-label />
          <p v-else class="note">请先在「我的角色」导入 UID。<NuxtLink to="/my-characters">去导入</NuxtLink></p>
        </template>
        <p v-else-if="!account" class="note">当前账号尚未导入这个 UID。<NuxtLink to="/my-characters">去导入</NuxtLink></p>
        <template v-else>
          <header v-if="damage" class="summary damage-uid">
            <button type="button" class="back" @click="backToAccounts">‹ UID 列表</button>
            <bdi>{{ account.nickname || '—' }}</bdi><span>UID {{ uid }}</span>
          </header>
          <CharacterUidImport v-else ref="lookupForm" :key="store.owner.value + '/' + uid" loadout :uid="uid"
            :nickname="account.nickname || '—'" :disabled="store.busy.value || loading" :save="saveLookup">
            <template #back><button type="button" class="back" @click="backToAccounts">‹ UID 列表</button></template>
          </CharacterUidImport>
          <header class="summary">
            <h2>我的角色 <small v-if="!loading">{{ roster.length }} 位</small></h2>
            <small v-if="damage">全角色单人计算 · 角色专属条件</small>
            <button v-else class="add" type="button" aria-haspopup="dialog" @click="picker=true">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M12 5v14"/></svg>添加角色
            </button>
          </header>
          <p v-if="libraryError" class="note" role="alert">
            本机套装读取失败，仅显示展柜配装。<button type="button" @click="retry++">重试</button>
          </p>
          <p v-if="loading" class="note" data-page-pending role="status">正在读取套装…</p>
          <div v-else-if="roster.length" class="members">
            <LoadoutCharacterCard v-for="{actor, count} in roster" :key="actor.key" :uid="uid" :actor="actor" :count="count" :damage="damage" />
          </div>
          <p v-else-if="damage" class="note">还没有可用套装。<NuxtLink :to="{path: loadoutsPath, query:{roster:uid}}">去配装</NuxtLink></p>
          <p v-else class="note">点击「添加角色」开始配装。</p>
          <LoadoutCharacterPicker v-if="picker" :uid="uid" :owned="owned" @close="picker=false" />
        </template>
      </template>
    </section>
  </div>
</template>

<style scoped>
.directory{
  --line:#d6e0d1;--hint:#51685e;--show-line:var(--line);--show-card:var(--detail-card-bg);--show-muted:var(--hint);
  max-width:720px;margin:0 auto;padding:10px 0 24px;container-type:inline-size;
  font:13px/1.5 -apple-system,BlinkMacSystemFont,"PingFang SC",system-ui,sans-serif;color:var(--ink);font-variant-numeric:tabular-nums;
}
.summary,.summary h2{display:flex;align-items:center;gap:9px}
.summary{justify-content:space-between;min-height:57px}
.damage-uid{font-size:15px;border-bottom:1px solid var(--line)}
.damage-uid bdi{margin-left:auto;font-weight:600;overflow-wrap:anywhere}
.damage-uid span{white-space:nowrap;color:var(--hint)}
.damage-uid button{font-size:13px}
h2{margin:0;font-size:16px;font-weight:650}
small{font-size:12px;color:var(--hint);font-weight:400}
.back,.note button,.add{display:inline-flex;align-items:center;justify-content:center;background:none;font:inherit;color:var(--green);border:0;padding:0;min-height:44px;cursor:pointer}
.back{flex:none;white-space:nowrap}
.add{gap:4px;position:relative;padding:0 10px;min-height:32px;font-weight:550;background:#ebf1e8;border:1px solid var(--line);border-radius:7px}
.add::after{content:"";position:absolute;inset:-6px 0}
.add svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round}
.add:hover{background:#dfeadc}
.members{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:clamp(6px,2.5cqi,10px)}
.note{text-align:center;color:var(--hint);padding:18px 6px;margin:0}
.note a,.note button{margin-left:5px;text-decoration:underline;color:var(--green)}
@container(min-width:520px){.members{grid-template-columns:repeat(5,minmax(0,1fr))}}
@container(min-width:640px){.members{grid-template-columns:repeat(6,minmax(0,1fr))}}
</style>

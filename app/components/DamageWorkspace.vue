<script setup lang="ts">
import { GANYU_ID } from '~/domain/my-characters';
import { damageLink, damagePath, damageRoute, type DamageView } from '~/utils/damage-route';
import { loadoutsPath, loadoutSetsLink } from '~/utils/character-tools';
import { damageBuild, damageSetup, type DamageSetup, type DamageMetric, type AttackTab } from '~/calculator/ganyu/damage-report';
import '~/calculator/ganyu/comparison.css';

const props = defineProps<{ uid: string; view: DamageView; ids: readonly string[] }>();
const router = useRouter();
const {store, account, sets, character, loading, error, retry} = useCharacterSets({ uid:props.uid, avatar:GANYU_ID });
const library = computed(() => sets.value.map(set => ({
  ...set, build:damageBuild(toRaw(set.snapshot.a)),
})));
const usable = computed(() => library.value.filter(s => s.build));
const entries = computed(() => props.ids.flatMap(key => library.value.find(s => s.key === key) ?? []));
const current = computed(() => entries.value[0]);
const chosen = ref<string[]>([]);
const setup = ref<DamageSetup>();
const display = ref({ tab:'charged' as AttackTab, hit:'chargedTotal', metric:'expected' as DamageMetric, base:'' });
const directory = {path:'/calculator', query:{uid:props.uid, sets:GANYU_ID}};
const from = computed(() => {
  if (router.currentRoute.value.path !== damagePath) return;
  const prev = router.options.history.state.back;
  if (typeof prev !== 'string' || !prev.startsWith(damagePath)) return;
  const route = router.resolve(prev);
  const screen = damageRoute(route.query);
  if (screen?.uid === props.uid && route.path === damagePath) return screen;
});
const backLabel = computed(() => {
  if (props.view === 'compare') return '重选套装';
  if (props.view === 'select' && from.value?.view === 'single') return '伤害详情';
  if (props.view === 'single' && from.value?.view === 'compare') return '对比结果';
  return '我的套装';
});
const title = computed(() => props.view === 'compare' ? '套装对比' : props.view === 'select' ? '选择套装' : current.value?.name || '伤害计算');
function back() {
  const previous = router.options.history.state.back;
  if ((backLabel.value !== '我的套装' && from.value) || previous === router.resolve(directory).fullPath) {
    router.back();
  } else if (props.view === 'compare') {
    void router.replace(damageLink(props.uid, 'select', [...props.ids]));
  } else void router.replace(directory);
}

watch(store.owner, () => {
  setup.value = undefined;
  chosen.value = [];
  display.value.base = '';
});
// Reuse the active enemy and team between detail and comparison. Each set
// keeps its own level, talents, weapon and artifact stats.
watch([() => props.view, () => props.ids, library], () => {
  if ((props.view === 'select' && !chosen.value.length) || props.view === 'compare') {
    chosen.value = props.ids.filter(key => usable.value.some(item => item.key === key));
  }
  if (props.view === 'single' && from.value?.view !== 'compare') chosen.value = [...props.ids];
  if (!setup.value && current.value?.build) {
    setup.value = damageSetup({...current.value.snapshot, a:current.value.build});
  }
  if (props.view === 'compare' && !props.ids.includes(display.value.base)) display.value.base = props.ids[0]!;
}, { immediate:true });

function start() {
  if (chosen.value.length < 2) return;
  void router.push(damageLink(props.uid,'compare',chosen.value));
}
</script>

<template>
  <div class="tool-page has-quick-nav">
    <DetailQuickNav section="tools" title="伤害计算" title-to-top :back-action="back" />
    <section class="damage-work">
      <header v-if="view !== 'single'" class="damage-nav">
        <button type="button" @click="back">‹ {{ backLabel }}</button>
        <h1>{{ title }}</h1>
        <NuxtLink v-if="view === 'compare'" :to="{path:'/calculator', query:{uid}}">角色列表</NuxtLink>
      </header>
      <p v-if="store.error.value" role="alert">{{ store.error.value }} <button @click="store.load()">重新加载</button></p>
      <p v-if="!store.ready.value && !store.error.value || loading" data-page-pending role="status">正在读取套装…</p>
      <template v-else-if="store.ready.value">
        <p v-if="error" role="alert">{{ error }} <button @click="retry++">重试</button></p>
        <p v-if="!account">当前账号尚未导入这个 UID。<NuxtLink to="/calculator">返回 UID 列表</NuxtLink></p>
        <template v-else>
          <div v-if="view !== 'single'" class="ca-member">
            <ArchiveImage :src="character.image" alt="" class="y-portrait rarity-5" />
            <div><h2>{{ character.name }}</h2><small><bdi>{{ account.nickname || '—' }}</bdi> · UID {{ uid }}</small></div>
            <small>{{ view === 'compare' ? entries.length : library.length }} 套配装</small>
          </div>
          <template v-if="view === 'select'">
            <section class="y-panel damage-pick">
              <header class="y-between">
                <span aria-live="polite">已选 {{ chosen.length }} 套</span>
                <button v-if="usable.length" type="button" @click="chosen = chosen.length === usable.length ? [] : usable.map(s => s.key)">
                  {{ chosen.length === usable.length ? '取消全选' : '全选' }}
                </button>
              </header>
              <label v-for="item of library" :key="item.key">
                <input type="checkbox" v-model="chosen" :value="item.key" :disabled="!item.build">
                <ArchiveImage v-if="item.weapon" :src="item.weapon.image" class="y-pic" alt="" />
                <span><b>{{ item.name }}</b><small>{{ item.weapon?.name || '未装备武器' }} · {{ item.artifacts }}</small></span>
              </label>
            </section>
            <button v-if="usable.length >= 2" type="button" class="damage-start" :disabled="chosen.length < 2" @click="start">
              {{ chosen.length < 2 ? '至少选择 2 套配装' : '开始对比（' + chosen.length + ' 套）' }}
            </button>
            <p v-else>对比需要至少两套可用配装。<NuxtLink :to="loadoutSetsLink(uid,GANYU_ID)">去配装</NuxtLink></p>
          </template>
          <p v-else-if="entries.length !== ids.length || !current" role="alert">
            当前 UID 下找不到所选套装，请重新选择。<NuxtLink :to="directory">我的套装</NuxtLink>
          </p>
          <p v-else-if="entries.some(s => !s.build)" role="alert">
            {{ entries.some(s => !s.weapon) ? '请先为套装装备武器。' : '所选套装数据不完整，请检查配装。' }}
            <NuxtLink :to="view === 'single' ? {path:loadoutsPath,query:current.query} : loadoutSetsLink(uid,GANYU_ID)">去配装</NuxtLink>
          </p>
          <DamageComparison v-else-if="setup && view === 'compare'" :uid="uid" :items="entries" v-model:setup="setup" v-model:display="display" />
          <DamageSingle v-else-if="setup && current.build" :key="store.owner.value + current.key" :build="current.build" v-model:setup="setup">
            <NuxtLink v-if="backLabel !== '对比结果' && usable.length >= 2" class="trial-compare"
              :to="damageLink(uid,'select',[current.key])">套装对比</NuxtLink>
          </DamageSingle>
        </template>
      </template>
    </section>
  </div>
</template>

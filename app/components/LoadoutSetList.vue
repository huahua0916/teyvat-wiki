<script setup lang="ts">
import { NuxtLink } from '#components';
import { GANYU_ID } from '~/domain/my-characters';
import { loadoutsPath, loadoutSetsLink } from '~/utils/character-tools';
import { damageLink } from '~/utils/damage-route';

const props = defineProps<{ avatar: string; uid: string; damage?: boolean }>();
const router = useRouter();
const { store, account, known, character, sets, plans, incomplete, loading, error, retry, unassigned, assigning, assign } = useCharacterSets(props);
const supported = props.damage && props.avatar === GANYU_ID;
const roster = props.damage ? { path: '/calculator', query: { uid: props.uid } } :
  { path: loadoutsPath, query: { roster: props.uid } };
function back() {
  const back = router.options.history.state.back;
  const previous = typeof back === 'string' && back.startsWith(roster.path) ? router.resolve(back) : undefined;
  if (previous?.path === roster.path && (props.damage ? previous.query.uid : previous.query.roster) === props.uid &&
      !previous.query.sets && !previous.query.character) router.back();
  else void router.replace(roster);
}
</script>

<template>
  <div class="tool-page has-quick-nav">
    <DetailQuickNav section="tools" :title="damage ? '伤害计算' : '角色配装'" title-to-top :back-action="back" />
    <section class="sets" aria-labelledby="set-title">
      <div class="bar">
        <button type="button" @click="back">‹ 角色列表</button>
        <h2 id="set-title">我的套装</h2>
      </div>
      <header>
        <ArchiveImage :src="character.image" alt="" class="portrait" :class="'rarity-' + character.rarity" />
        <div>
          <h3>{{ character.name }}</h3>
          <NuxtLink :to="roster"><bdi>{{ account?.nickname || '—' }}</bdi> · <span>UID {{ uid }} ›</span></NuxtLink>
        </div>
        <span v-if="known && !loading && !error">{{ sets.length }} 套配装</span>
      </header>
      <p v-if="store.error.value" role="alert">{{ store.error.value }} <button @click="store.load()">重新加载</button></p>
      <p v-if="!store.ready.value && !store.error.value || loading" data-page-pending role="status">正在读取套装…</p>
      <template v-else-if="store.ready.value">
        <p v-if="!known">当前账号尚未导入这个 UID。<NuxtLink :to="damage ? '/calculator' : loadoutsPath">返回 UID 列表</NuxtLink></p>
        <template v-else>
          <p v-if="error" role="alert">{{ error }} <button @click="retry++">重试</button></p>
          <p v-if="incomplete">展柜配装信息不完整，可在「我的角色」更新展柜。</p>
          <ul v-if="sets.length">
            <li v-for="set in sets" :key="set.key">
              <component :is="damage && !supported ? 'div' : NuxtLink" class="set-row"
                :to="!damage ? { path: loadoutsPath, query: set.query } : supported ? damageLink(uid, 'single', [set.key]) : undefined">
                <ArchiveImage v-if="set.weapon" :src="set.weapon.image" alt="" class="weapon" />
                <span v-else class="weapon empty" aria-hidden="true">—</span>
                <span class="details">
                  <strong>{{ set.name }}</strong>
                  <span>{{ set.weapon?.name || '未装备武器' }} · {{ set.artifacts }}</span>
                </span>
                <svg v-if="!damage || supported" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg>
              </component>
            </li>
          </ul>
          <template v-if="damage">
            <p class="hint" v-if="!supported">{{ character.name }}暂未开放伤害计算</p>
            <NuxtLink v-else-if="sets.filter(s => s.weapon).length >= 2" class="create" :to="damageLink(uid, 'select')">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h17l-4-4M21 17H4l4 4"/></svg>套装对比
            </NuxtLink>
            <p v-else class="hint">对比需要至少两套已装备武器的配装。<NuxtLink :to="loadoutSetsLink(uid, avatar)">去配装</NuxtLink></p>
          </template>
          <NuxtLink v-else class="create" :to="{ path: loadoutsPath, query: { character: avatar, roster: uid, action: 'new' } }">＋ 新建套装</NuxtLink>
          <details v-if="!damage && plans.length">
            <summary>已存圣遗物方案（{{ plans.length }}）</summary>
            <NuxtLink v-for="plan in plans" :key="plan.id" class="legacy"
              :to="{path:loadoutsPath, query:{character:avatar, roster:uid, owner:store.owner.value, plan:plan.id}}">
              <span>{{ plan.name }}</span><span>载入新套装 ›</span>
            </NuxtLink>
          </details>
          <details v-if="!damage && unassigned.length">
            <summary>未关联 UID 的旧套装（{{ unassigned.length }}）</summary>
            <div v-for="record in unassigned" :key="record.id" class="legacy">
              <span>{{ record.name }}</span>
              <button type="button" :disabled="assigning" @click="assign(record)">关联至当前 UID</button>
            </div>
          </details>
        </template>
      </template>
    </section>
  </div>
</template>

<style scoped>
.sets{max-width:720px;margin:auto;padding:6px 0 24px;color:var(--ink);font:13px/1.5 -apple-system,BlinkMacSystemFont,"PingFang SC",system-ui,sans-serif;--muted:#52685e}
.bar{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;min-height:52px;border-bottom:1px solid #d6e0d1}
.bar button{justify-self:start;padding:0;min-height:44px}
h2,h3{margin:0;color:var(--ink);font-size:15px;font-weight:600}
h3{font:600 19px/1.4 "Songti SC",serif}
header,.set-row{display:flex;align-items:center;gap:11px}
header{margin:18px 0;color:var(--muted);font-variant-numeric:tabular-nums}
header div,.details{flex:1;min-width:0;display:grid;gap:3px;color:var(--muted);font-size:12px;overflow-wrap:anywhere}
header a span{white-space:nowrap}
.details strong{font-size:15px;color:var(--ink);font-weight:600}
.portrait,.weapon{width:44px;height:44px;flex:none;object-fit:contain;border-radius:8px;background:#f0e8d8}
.portrait{width:54px;height:54px;border-radius:12px;background:var(--archive-art-background,#f0e8d8);border:1px solid #dcdcc8}
.hint{text-align:center;padding:10px 0}
.hint a{color:var(--green);text-decoration:underline}
.create{display:flex;justify-content:center;align-items:center;gap:6px;min-height:46px;background:#eaf0e7;font-weight:600;color:var(--green);border-radius:10px}
ul{list-style:none;margin:0;padding:0}
.set-row{min-height:76px;padding:10px 13px;margin-bottom:11px;border:1px solid #d6e0d1;border-radius:11px;background:var(--detail-card-bg)}
.empty{display:grid;place-items:center;color:var(--muted);background:#edf0e9}
svg{width:16px;height:16px;flex:none;stroke:var(--green);stroke-width:1.6;fill:none;stroke-linecap:round;stroke-linejoin:round}
a.set-row:hover strong,header a:hover,.legacy:hover{color:var(--green)}
a.set-row:hover{border-color:#83a28b}
p{color:var(--muted);margin:10px 0}
details{margin-top:18px;color:var(--muted)}
summary{cursor:pointer;padding:10px 0}
.legacy{display:flex;gap:8px;justify-content:space-between;align-items:center;overflow-wrap:anywhere;min-height:44px}
.legacy button,.legacy span:last-child{flex:none}
button{font:inherit;background:none;color:var(--green);border:none;cursor:pointer;padding:8px}
</style>

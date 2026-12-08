<script setup lang="ts">
import { characterCatalog, characterShowcases, type CharacterInput } from '~/domain/my-characters';
import { showcaseWeapons, type CharacterShowcase } from '~/domain/character-showcase';
import { showcaseScore, type ShowcaseBaseStats } from '~/domain/showcase-score';
import baseStatsIndex from '~/data/showcase-base-stats.json';

const route = useRoute();
const router = useRouter();
const store = useMyCharacters();
const { open: openAccount } = useAccountEntry();
const uid = computed(() => typeof route.query.uid === 'string' ? route.query.uid : '');
const characterId = computed(() => typeof route.query.character === 'string' ? route.query.character : '');
const importing = computed(() => route.query.view === 'import' && !uid.value);
const home = computed(() => !uid.value && !importing.value);
const catalog = new Map(characterCatalog.map(entry => [entry.id, entry]));
type Member = {character: typeof characterCatalog[number]; gear: CharacterShowcase};

const groups = computed(() => {
  const result = new Map<string, Member[]>();
  for (const record of store.items.value) {
    const character = catalog.get(record.id);
    if (!character) continue;
    for (const gear of characterShowcases(record)) {
      let list = result.get(gear.uid);
      if (!list) result.set(gear.uid, list = []);
      list.push({character, gear});
    }
  }
  for (const list of result.values()) list.sort((a,b) => Number(!!a.gear.offShowcase) - Number(!!b.gear.offShowcase)
    || (a.gear.rosterPosition ?? Infinity) - (b.gear.rosterPosition ?? Infinity) || a.character.id.localeCompare(b.character.id));
  return result;
});
const managing = ref(false);
const removals = ref<string[]>([]);
const accounts = computed(() => [...groups.value].filter(([key]) => !removals.value.includes(key))
  .map(([uid, members]) => ({uid, count:members.length, addedAt: Math.min(...members.map(m => m.gear.uidAddedAt ?? 0))}))
  .sort((a,b) => a.addedAt - b.addedAt || a.uid.localeCompare(b.uid)));
const baseStats: Partial<Record<string, ShowcaseBaseStats>> = baseStatsIndex;
const members = computed(() => (groups.value.get(uid.value) ?? []).map(({character, gear}) => ({
  character, gear,
  score: showcaseScore(gear.artifacts, character.name, character.id, gear.travelerElement || character.element, baseStats[character.id]),
})));
const current = computed(() => members.value.find(m => m.character.id === characterId.value));
const search = ref('');
const visible = computed(() => members.value.filter(m => m.character.name.includes(search.value.trim())));
const lookupForm = ref<{lookup: () => Promise<void>}>();
let rosterScroll = 0;

function parentPage() {
  const target = {path:'/my-characters', query:characterId.value ? {uid:uid.value} : {}};
  if (router.options.history.state.back === router.resolve(target).fullPath) router.back();
  else void router.replace(target);
}
function resetManagement() { managing.value = false; removals.value = []; }
async function finish() {
  if (removals.value.length) {
    try { await store.removeShowcases(removals.value); }
    catch { return; } // Keep the draft so the user can retry or cancel.
  }
  resetManagement();
}
async function saveLookup(key: string, items: CharacterInput[]) {
  await store.add(items, true, key);
}
function imported(key: string) {
  removals.value = removals.value.filter(uid => uid !== key);
  if (importing.value) parentPage();
}
async function refreshFromDetail() {
  await router.push({path:'/my-characters', query:{uid:uid.value}});
  await nextTick();
  await lookupForm.value?.lookup();
}
watch(uid, () => { search.value = ''; rosterScroll = 0; });
watch(store.owner, () => { resetManagement(); search.value = ''; });
watch(() => route.fullPath, (_, before) => {
  const old = router.resolve(before);
  const backToRoster = uid.value && !characterId.value && old.query.uid === uid.value && old.query.character;
  if (characterId.value && old.query.uid === uid.value && !old.query.character) rosterScroll = window.scrollY;
  nextTick(() => window.scrollTo({top:backToRoster ? rosterScroll : 0, behavior:'instant'}));
});
</script>

<template>
  <div class="showcase-page tool-page has-quick-nav">
    <DetailQuickNav section="tools" title="我的角色" :hide-tool-links="!home" :back-action="home ? undefined : parentPage" :home-to="home ? undefined : '/my-characters'"/>
    <div class="showcase-body" :class="{'detail-body': !!characterId}">
      <p v-if="store.error.value" class="failure" role="alert">{{ store.error.value }} <button class="collection-link" @click="store.load()">重新加载</button></p>
      <template v-if="home">
        <header class="home-title">
          <div class="title-line"><h1>我的角色</h1><span v-if="store.ready.value" class="count">/ &nbsp;{{ accounts.length }} 个 UID</span>
            <NuxtLink class="showcase-button import" :to="{path:'/my-characters', query:{view:'import'}}"><span aria-hidden="true">＋</span> UID 导入</NuxtLink>
          </div><p>按 UID 查看展柜角色与装备。</p>
        </header>
        <section aria-labelledby="showcases-title">
          <div class="section-bar"><h2 id="showcases-title">已导入的展柜</h2>
            <button v-if="managing" class="showcase-button" :disabled="store.busy.value" @click="resetManagement">取消</button>
            <button v-if="managing || accounts.length" class="showcase-button" :disabled="store.busy.value" :aria-pressed="managing" @click="managing ? finish() : managing=true">{{ managing ? '完成' : '管理' }}</button>
          </div>
          <p v-if="!store.ready.value && !store.error.value" class="empty" role="status">正在读取展柜…</p>
          <p v-else-if="store.ready.value && !accounts.length && !managing" class="empty">暂无展柜，点「UID 导入」添加。</p>
          <div class="uid-list">
            <div v-for="account in accounts" :key="account.uid" class="uid-card">
              <NuxtLink v-if="!managing" class="cover-link" :aria-label="'查看 UID '+account.uid+' 的 '+account.count+' 位展柜角色'" :to="{path:'/my-characters', query:{uid:account.uid}}"/>
              <span class="uid-label">UID</span><b>{{ account.uid }}</b><small>{{ account.count }} 位角色</small>
              <span class="row-action"><button v-if="managing" class="remove" :aria-label="'移除 UID '+account.uid" :disabled="store.busy.value" @click="removals.push(account.uid)"><span>移除</span></button><i v-else class="chevron" aria-hidden="true"/></span>
            </div>
          </div>
        </section>
        <div class="storage"><i aria-hidden="true"/>{{ store.owner.value === 'guest' ? '本机保存 · 当前浏览器' : '账号同步' }}
          <button v-if="store.owner.value==='guest'" class="collection-link" @click="openAccount('login')">登录同步 ↗</button>
          <NuxtLink class="backup" :to="{path:'/my-characters', query:{view:'plans'}}">配装与备份</NuxtLink>
        </div>
      </template>
      <CharacterUidImport v-else-if="importing" :key="'import-'+store.owner.value" :save="saveLookup" :disabled="!store.ready.value || store.busy.value" @saved="imported"/>
      <p v-else-if="!store.ready.value && !store.error.value" class="empty" role="status">正在读取展柜…</p>
      <template v-else-if="store.ready.value && members.length && !characterId">
        <CharacterUidImport ref="lookupForm" :key="uid+'-'+store.owner.value" :uid="uid" :save="saveLookup" :disabled="store.busy.value"/>
        <div class="roster-tools"><h2>展柜角色 <small>{{ search.trim() ? visible.length+' / '+members.length : members.length+' 位' }}</small></h2>
          <label class="search"><svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="10" cy="10" r="6"/><path d="m15 15 5 5"/></svg><input v-model="search" type="search" aria-label="搜索当前 UID 的角色" placeholder="搜索角色"></label>
        </div>
        <div class="members">
          <NuxtLink v-for="{character,gear,score} in visible" :key="character.id" class="member" :to="{path:'/my-characters', query:{uid, character:character.id}}">
            <ArchiveImage class="portrait" :class="'rarity-'+character.rarity" :src="character.image" alt=""/>
            <span class="name"><b>{{ character.name }}</b><small v-if="gear.offShowcase">上次记录</small></span>
            <span class="level">Lv.{{ gear.level }}</span><span class="con">{{ gear.con }} 命</span>
            <span class="weapon">{{ showcaseWeapons.get(gear.weaponId)?.name }}</span><span class="weapon-level">Lv.{{ gear.weaponLevel }}</span><span class="refine">精{{ gear.refine }}</span>
            <span class="metric artifact-score"><span>圣遗物评分</span><span class="metric-value">{{ score.total?.toFixed(1) ?? '—' }}</span></span>
            <span class="metric crit-score"><span>双爆分</span><span class="metric-value">{{ score.crit?.toFixed(1) ?? '—' }}</span></span>
            <i class="chevron" aria-hidden="true"/>
          </NuxtLink>
          <p v-if="!visible.length" class="no-match">没有找到这个角色。</p>
        </div>
      </template>
      <CharacterShowcaseDetail v-else-if="current" :key="uid+current.character.id" :character="current.character" :gear="current.gear" :score="current.score" @refresh="refreshFromDetail"/>
      <p v-else-if="store.ready.value" class="empty">{{ characterId ? '该展柜没有这位角色的记录。' : '尚未导入这个 UID。' }} <NuxtLink to="/my-characters">返回 UID 列表</NuxtLink></p>
    </div>
  </div>
</template>

<style scoped>
.showcase-page{--show-line:#d9dfcf;--show-card:#fcfdf7;--show-muted:#63715f;--show-soft:#eaf0e3}
.showcase-body{max-width:720px;margin:0 auto;padding:14px 0 28px;color:#273c31;font:14px/1.45 "PingFang SC",system-ui,sans-serif;font-variant-numeric:tabular-nums;container-type:inline-size}
.showcase-body h1,.showcase-body h2,.showcase-body p{margin:0}
.home-title{border-bottom:1px solid var(--show-line);padding-bottom:8px;margin-bottom:5px}
.title-line,.section-bar,.uid-card,.row-action,.storage,.roster-tools,.search{display:flex;align-items:center}
.title-line{gap:12px;align-items:baseline}.title-line h1{font:600 24px/1.3 var(--serif);letter-spacing:.1em;color:#333f39}.count{font-size:12px;white-space:nowrap;color:#798569}
.home-title p{font-size:12px;color:var(--show-muted);margin-top:5px}
.showcase-body :deep(.showcase-button){position:relative;display:inline-flex;align-items:center;justify-content:center;min-height:28px;min-width:44px;padding:0 8px;border:1px solid #c5d3bf;border-radius:5px;background:transparent;color:#255b45;line-height:1.4;font-family:inherit;font-size:13px;white-space:nowrap;cursor:pointer}
.showcase-body :deep(.showcase-button:hover){background:var(--show-soft)}.showcase-body :deep(button:disabled){opacity:.6;cursor:default}
.import{margin-left:auto;align-self:center;gap:3px}.section-bar{min-height:44px;gap:6px;margin-bottom:5px}.section-bar h2{margin-inline-end:auto}
.section-bar h2,.roster-tools h2{line-height:1.4;font-family:inherit;font-size:14px;font-weight:600}
.uid-list{display:grid;gap:8px}.uid-card{position:relative;gap:6px;min-height:54px;box-sizing:border-box;padding:4px 12px;border:1px solid var(--show-line);border-radius:8px;background:var(--show-card)}
.uid-card:has(a:hover){background:#f6f9ef}.cover-link{position:absolute;inset:0;border-radius:inherit}
.uid-label{font-size:11px;letter-spacing:.07em;color:var(--show-muted)}.uid-card b{font:600 17px/1.25 system-ui,sans-serif;letter-spacing:.025em}.uid-card small{margin-left:auto}
.uid-card small,.members small,.roster-tools small,.no-match{font-size:12px;color:var(--show-muted)}
.row-action{width:44px;justify-content:flex-end}.chevron{width:7px;height:7px;border:solid #46644d;border-width:1.5px 1.5px 0 0;transform:rotate(45deg);margin-right:3px}
.remove{display:grid;place-items:center end;width:44px;height:44px;border:0;padding:0;background:transparent;color:#993f35;font:inherit;font-size:12px;cursor:pointer}.remove span{border:1px solid #dcbfb6;background:#faf3ee;padding:3px 7px;border-radius:5px}
.storage{flex-wrap:wrap;gap:6px;margin:14px 1px 2px;color:var(--show-muted);font-size:11px}.storage i{width:5px;height:5px;border-radius:50%;background:#819984}.storage a,.storage button{color:var(--green);font-size:11px}.backup{margin-left:auto}
.empty,.no-match{padding:14px 10px}.empty{font-size:13px;color:var(--show-muted);border:1px dashed var(--show-line);border-radius:8px;background:var(--show-card)}
.roster-tools{justify-content:space-between;gap:8px;margin:10px 0 8px}.roster-tools small{margin-left:3px;font-weight:400}.search{width:min(48%,158px);gap:5px;padding-left:8px;border:1px solid var(--show-line);border-radius:6px;background:var(--show-card);color:var(--show-muted)}
.search svg{width:14px;height:14px;flex:none;stroke:currentColor;fill:none;stroke-width:1.7}.search:focus-within{outline:2px solid var(--green);outline-offset:1px}.search input:focus-visible{outline:0}.search input{min-width:0;width:100%;padding:5px 4px 5px 0;border:0;background:none;color:inherit;font:inherit;font-size:13px}
.members{overflow:hidden;border:1px solid var(--show-line);border-radius:9px;background:var(--show-card)}
.member{--size:44px;--gap:9px;--pad:12px;display:grid;position:relative;align-items:center;grid-template-columns:var(--size) minmax(0,80px) 39px 24px minmax(max-content,1fr) 7px;grid-template-areas:"portrait name level con score arrow" "portrait weapon weaponlevel refine crit arrow";gap:0 var(--gap);box-sizing:border-box;min-height:58px;padding:7px var(--pad);color:inherit}
.member+.member::before{content:"";position:absolute;inset:0 var(--pad) auto calc(var(--pad) + var(--size) + var(--gap));border-top:1px solid var(--show-line)}
.member:hover,.member:active{background:var(--show-soft)}.member:focus-visible{outline:2px solid var(--green);outline-offset:-2px}
.portrait{grid-area:portrait;width:var(--size);height:var(--size);object-fit:contain;border-radius:8px;background:var(--archive-art-background,var(--show-soft))}
.name{grid-area:name;display:flex;align-items:baseline;flex-wrap:wrap;gap:0 6px}.name b{font-size:15px;font-weight:600}.weapon{grid-area:weapon;overflow-wrap:anywhere}.level{grid-area:level}.weapon-level{grid-area:weaponlevel}.con{grid-area:con}.refine{grid-area:refine}
.member :is(.level,.con,.weapon,.weapon-level,.refine,.metric){color:var(--show-muted);font-size:12px;line-height:1.45}.member .chevron{grid-area:arrow;justify-self:center;margin:0}
.metric{justify-self:end;display:grid;grid-template-columns:5em 36px;align-items:baseline;gap:4px;white-space:nowrap}
.metric-value{text-align:right}
.artifact-score{grid-area:score}.crit-score{grid-area:crit}
.detail-body{padding-top:4px}
@media(max-width:760px){.detail-body{width:calc(100vw - 16px);max-width:none;margin-inline:calc(50% - 50vw + 8px)}}
.failure{color:#993f35;font-size:13px;padding:5px 0}
@container(max-width:375px){.member{--gap:5px;--pad:8px}.metric{gap:2px}}
@container(max-width:315px){
  .member{--size:34px;--gap:3px;--pad:6px;grid-template-columns:var(--size) minmax(0,80px) 36px 23px minmax(max-content,1fr) 7px}
  .name b{font-size:14px}.title-line{gap:6px}
}
@media(pointer:coarse){.showcase-body :deep(.showcase-button)::after{content:"";position:absolute;inset:-8px 0}.search input{font-size:16px}}
</style>

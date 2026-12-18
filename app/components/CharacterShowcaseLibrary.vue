<script setup lang="ts">
import { characterCatalog, characterShowcases, type CharacterInput } from '~/domain/my-characters';
import { showcaseNickname, showcaseWeapons, type CharacterShowcase } from '~/domain/character-showcase';
import { readMissingNicknames } from '~/services/public-showcase';
import { showcaseScore, type ShowcaseBaseStats } from '~/domain/showcase-score';
import baseStatsIndex from '~/data/showcase-base-stats.json';

const route = useRoute();
const router = useRouter();
const store = useMyCharacters();
const uid = computed(() => typeof route.query.uid === 'string' ? route.query.uid : '');
const characterId = computed(() => typeof route.query.character === 'string' ? route.query.character : '');
const home = computed(() => !uid.value);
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
function playerName(roster: Member[]) {
  for (const {gear} of roster) {
    const nickname = showcaseNickname(gear.nickname);
    if (nickname) return nickname;
  }
}
const accounts = computed(() => [...groups.value]
  .map(([uid, members]) => ({
    uid,
    nickname: playerName(members),
    addedAt: Math.min(...members.map(m => m.gear.uidAddedAt ?? 0)),
  }))
  .sort((a,b) => a.addedAt - b.addedAt || a.uid.localeCompare(b.uid)));

const showcaseApi = useRuntimeConfig().app.baseURL.replace(/\/$/, '') + '/api/showcase';
const attempted = new Set<string>();
watch([store.owner, accounts], async ([owner, list], [previousOwner], onCleanup) => {
  if (owner !== previousOwner) attempted.clear();
  const missing = list.filter(a => !a.nickname && !attempted.has(a.uid)).map(a => a.uid);
  if (!missing.length) return;
  const controller = new AbortController();
  onCleanup(() => controller.abort());
  const names = await readMissingNicknames(showcaseApi, missing, controller.signal);
  if (controller.signal.aborted) return;
  // Reloading after a successful write must not retry other, unavailable UIDs in a loop.
  for (const key of missing) attempted.add(key);
  await store.fillNicknames(owner, names).catch(() => {
    // A later visit can retry without interrupting the saved roster.
  });
}, {immediate: import.meta.client});

const baseStats: Partial<Record<string, ShowcaseBaseStats>> = baseStatsIndex;
const members = computed(() => (groups.value.get(uid.value) ?? []).map(({character, gear}) => ({
  character, gear,
  score: showcaseScore(gear.artifacts, character.name, character.id, gear.travelerElement || character.element, baseStats[character.id]),
})));
const current = computed(() => members.value.find(m => m.character.id === characterId.value));
const lookupForm = ref<{lookup: () => Promise<void>}>();
let rosterScroll = 0;

function parentPage() {
  const target = {path:'/my-characters', query:characterId.value ? {uid:uid.value} : {}};
  if (router.options.history.state.back === router.resolve(target).fullPath) router.back();
  else void router.replace(target);
}
function hasShowcase(key: string) {
  return groups.value.has(key);
}
function openShowcase(key: string) {
  void router.push({path:'/my-characters', query:{uid:key}});
}
async function removeUid(key: string) {
  try {
    await store.removeShowcases([key]);
    if (!accounts.value.length) managing.value = false;
  } catch {
    // The store exposes the error and keeps the saved list intact.
  }
}
async function saveLookup(key: string, items: CharacterInput[]) {
  await store.add(items, true, key);
}
async function refreshFromDetail() {
  await router.push({path:'/my-characters', query:{uid:uid.value}});
  await nextTick();
  await lookupForm.value?.lookup();
}
watch([uid, store.owner], () => { managing.value = false; rosterScroll = 0; });
watch(() => route.fullPath, (_, before) => {
  const old = router.resolve(before);
  const backToRoster = uid.value && !characterId.value && old.query.uid === uid.value && old.query.character;
  if (characterId.value && old.query.uid === uid.value && !old.query.character) rosterScroll = window.scrollY;
  nextTick(() => window.scrollTo({top:backToRoster ? rosterScroll : 0, behavior:'instant'}));
});
</script>

<template>
  <div class="showcase-page tool-page has-quick-nav">
    <DetailQuickNav section="tools" title="我的角色" hide-tool-links :back-action="home ? undefined : parentPage" />
    <div class="showcase-body" :class="{'uid-home': home, 'roster-body': uid && !characterId, 'detail-body': !!characterId}">
      <p v-if="store.error.value" class="failure" role="alert">{{ store.error.value }} <button class="collection-link" @click="store.load()">重新加载</button></p>
      <template v-if="home">
        <CharacterUidImport :key="store.owner.value" :save="saveLookup" :has-showcase="hasShowcase"
          :disabled="!store.ready.value || store.busy.value" @open="openShowcase"/>
        <section v-if="accounts.length" class="uid-collection" aria-labelledby="showcases-title">
          <div class="section-bar">
            <h2 id="showcases-title">我的 UID</h2>
            <button type="button" :disabled="store.busy.value" aria-controls="showcase-uids" @click="managing = !managing">{{ managing ? '完成' : '管理' }}</button>
          </div>
          <ul id="showcase-uids" class="uid-list">
            <li v-for="account in accounts" :key="account.uid">
              <NuxtLink class="uid-link" :to="{path:'/my-characters', query:{uid:account.uid}}"
                :aria-label="'查看'+(account.nickname ? account.nickname+'的' : '')+'角色面板，UID '+account.uid">
                <span class="nickname" dir="auto">{{ account.nickname ?? '—' }}</span>
                <span class="uid-number">{{ account.uid }}</span>
                <svg v-if="!managing" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg>
              </NuxtLink>
              <button v-if="managing" type="button" class="remove" :disabled="store.busy.value"
                :aria-label="'移除'+(account.nickname ?? '')+'，UID '+account.uid" @click="removeUid(account.uid)">
                <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M8 12h8"/></svg>
              </button>
            </li>
          </ul>
        </section>
      </template>
      <p v-else-if="!store.ready.value && !store.error.value" class="empty" role="status">正在读取展柜…</p>
      <template v-else-if="store.ready.value && members.length && !characterId">
        <CharacterUidImport ref="lookupForm" :key="uid+'-'+store.owner.value" :uid="uid" :nickname="playerName(members) ?? '—'"
          :save="saveLookup" :disabled="store.busy.value"/>
        <section class="members" aria-labelledby="roster-title">
          <div class="roster-columns headings">
            <h2 id="roster-title">展柜角色 <small>{{ members.length }} 位</small></h2>
            <span>等级</span><span>C/R</span><span>圣遗物分</span><span>双爆分</span>
          </div>
          <NuxtLink v-for="{character,gear,score} in members" :key="character.id" class="roster-columns member" :class="{previous: gear.offShowcase}"
            :to="{path:'/my-characters', query:{uid, character:character.id}}">
            <span class="identity">
              <span class="avatar">
                <ArchiveImage class="portrait" :class="'rarity-'+character.rarity" :src="character.image" alt=""/>
                <small v-if="gear.offShowcase">上次记录</small>
              </span>
              <span class="pair names">
                <b class="name">{{ character.name }}</b>
                <span class="weapon">{{ showcaseWeapons.get(gear.weaponId)?.name }}</span>
              </span>
            </span>
            <span class="pair">
              <span><span class="lv">Lv.</span>{{ gear.level }}</span>
              <span><span class="lv">Lv.</span>{{ gear.weaponLevel }}</span>
            </span>
            <span class="pair ranks">
              <span><span class="visually-hidden">命座</span>C{{ gear.con }}</span>
              <span><span class="visually-hidden">精炼</span>R{{ gear.refine }}</span>
            </span>
            <span class="metric" :class="{missing: score.total == null}">
              <span class="visually-hidden">圣遗物分</span>{{ score.total?.toFixed(1) ?? '—' }}
            </span>
            <span class="metric crit" :class="{missing: score.crit == null}">
              <span class="visually-hidden">双爆分</span>{{ score.crit?.toFixed(1) ?? '—' }}
            </span>
            <svg class="chevron" viewBox="0 0 16 20" aria-hidden="true"><path d="m5 4 6 6-6 6"/></svg>
          </NuxtLink>
        </section>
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
.uid-home{padding-top:20px}
.uid-collection{margin-top:12px}
.section-bar{display:flex;align-items:center;min-height:46px;justify-content:space-between}
.section-bar h2{font-family:inherit;font-weight:600;font-size:14px;line-height:1.4;color:var(--ink)}
.section-bar button,.remove{padding:0;border:0;background:transparent;min-width:44px;min-height:44px}
.section-bar button{color:var(--green);font-size:13px;text-align:right}
.section-bar button:hover{text-decoration:underline}
.uid-list{list-style:none;margin:0;padding:0;overflow:hidden;background:var(--detail-card-bg);border:1px solid #dedfd8;border-radius:11px}
.uid-list li{display:flex;position:relative;height:54px}
.uid-list li+li::before{content:"";position:absolute;inset:0 16px auto;height:1px;background:#e9e9e3;pointer-events:none}
.uid-link{flex:1;min-width:0;display:flex;align-items:center;gap:10px;padding:0 13px 0 16px}
.uid-link:has(+.remove){padding-right:0}
.uid-list :focus-visible{outline-offset:-3px;border-radius:8px}
.nickname{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:15px;line-height:22px;font-weight:550;color:var(--ink)}
.uid-number{flex:none;white-space:nowrap;font:450 14px/1.45 system-ui,sans-serif;font-variant-numeric:tabular-nums;letter-spacing:.04em;color:#506653}
.uid-list svg{flex:none;width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}
.uid-link svg{color:#668270}
.uid-link:hover svg{color:var(--green);transform:translateX(2px)}
.remove{display:grid;place-items:center;color:#a04b3d}
.remove svg{width:18px;height:18px}
@container(max-width:320px){
  .uid-link{padding-inline:13px 9px;gap:6px}
  .nickname{font-size:14px}
  .uid-number{font-size:13px}
}
@container(max-width:280px){
  .uid-link{padding-inline:11px 7px;gap:4px}
  .uid-number{letter-spacing:.015em}
}
.showcase-body :deep(button:disabled){opacity:.6;cursor:default}
.empty{padding:14px 10px;font-size:13px;color:var(--show-muted);border:1px dashed var(--show-line);border-radius:8px;background:var(--show-card)}
.roster-body{padding-top:12px;font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",system-ui,sans-serif}
.members{
  --size:44px;--gap:6px;--pad:11px;--name-gap:9px;
  --columns:minmax(0,1fr) 40px 38px 59px 50px 9px;
  --name-size:15px;--score-size:14px;--heading-size:11.5px;
  margin-top:12px;border:1px solid var(--show-line);border-radius:10px;overflow:hidden;background:var(--detail-card-bg);
  color:var(--show-muted);font-size:12px;line-height:1.25;
}
.roster-columns{
  display:grid;grid-template-columns:var(--columns);column-gap:var(--gap);align-items:center;
  padding-inline:var(--pad);text-align:center;white-space:nowrap;
}
.headings{min-height:41px;background:#f1f5ea;border-bottom:1px solid #dfe5d9;color:#546951;font-size:var(--heading-size);font-weight:500}
.headings h2{display:flex;align-items:baseline;gap:7px;padding-left:2px;font:inherit;font-size:14px;font-weight:650;color:var(--ink);letter-spacing:.01em}
.headings small{color:var(--show-muted);font-size:12px;font-weight:400;letter-spacing:0}
.member{position:relative;grid-template-rows:minmax(0,1fr);height:58px}
.member+.member::before{content:"";position:absolute;inset:0 var(--pad) auto calc(var(--pad) + var(--size) + var(--name-gap));height:1px;background:#e4e8dc}
.member:focus-visible{outline-offset:-3px;border-radius:6px}
.member:active{background:#ecf1e7}
@media(hover:hover){
  .member:hover{background:#f1f5ed}
  .member:hover .chevron{color:var(--green);transform:translateX(1px)}
}
.identity{display:flex;align-items:center;gap:var(--name-gap);min-width:0;text-align:left}
.avatar{display:grid;justify-items:center;gap:2px;flex:none;width:var(--size)}
.portrait{width:var(--size);height:var(--size);object-fit:cover;border-radius:8px;background:var(--archive-art-background,var(--show-soft))}
.member.previous{--size:44px}
.previous .portrait{width:32px;height:32px}
.avatar small{font-size:10px;line-height:12px}
.pair{display:grid;grid-template-columns:minmax(0,1fr);grid-template-rows:repeat(2,19px);align-items:center;gap:2px;min-width:0}
.names{flex:1 1 0%;overflow:hidden}
.name,.weapon{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.name{font-size:var(--name-size);font-weight:650;line-height:1.3;color:#233d31}
.weapon{line-height:18px}
.ranks{font-weight:500}
.metric{min-width:4.4ch;justify-self:center;text-align:right;font-size:var(--score-size);font-weight:650;line-height:1.3;letter-spacing:-.01em;color:#294f3d}
.metric.crit{font-weight:600;color:#405d50}
.metric.missing{text-align:center;font-weight:400;color:#8a9889}
.chevron{justify-self:center;width:12px;height:14px;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round;color:#69816d}
@container(min-width:444px){
  .members{--columns:minmax(0,1fr) 11% 10% 15% 14% 10px;--heading-size:12px;--pad:13px;--score-size:15px}
}
@container(max-width:388px){
  .members{
    --columns:minmax(0,1fr) 36px 34px 54px 47px 8px;
    --pad:9px;--gap:4px;--size:40px;--name-gap:7px;--heading-size:11px;--name-size:14px;--score-size:13.5px;
  }
}
@container(max-width:344px){
  .members{
    --columns:minmax(0,1fr) 32px 34px 48px 42px 8px;
    --pad:7px;--gap:3px;--size:36px;--name-gap:6px;--score-size:13px;font-size:11.5px;
  }
  .headings{min-height:38px}
  .headings h2{font-size:13px;gap:5px;padding:0}
  .headings small{font-size:11px}
}
@container(max-width:314px){
  .members{
    --columns:minmax(0,1fr) 24px 31px 46px 38px 7px;
    --pad:6px;--gap:2px;--size:33px;--name-gap:5px;--score-size:12.5px;--name-size:13px;font-size:11px;
  }
  .lv{display:none}
}
@container(max-width:281px){
  .members{--columns:minmax(0,1fr) 23px 29px 45px 37px 6px;--size:30px;--pad:4px;--name-gap:4px;--gap:1px;--score-size:12px}
}
@media(max-width:415px){.roster-body{margin-inline:-5px}}
@media(max-width:365px){.roster-body{margin-inline:-8px}}
@media(max-width:329px){.roster-body{margin-inline:-11px}}
@media(max-width:292px){.roster-body{margin-inline:-13px}}
.detail-body{padding-top:4px}
@media(max-width:760px){.detail-body{width:calc(100vw - 16px);max-width:none;margin-inline:calc(50% - 50vw + 8px)}}
.failure{color:#993f35;font-size:13px;padding:5px 0}
</style>

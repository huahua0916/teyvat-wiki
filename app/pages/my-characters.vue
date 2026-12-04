<script setup lang="ts">
import { characterShowcases, characterCatalog, GANYU_ID, PLAN_LIMIT, validateCharacter, parseCharacterBackup, type OwnedCharacter, type CharacterInput, type CharacterPlan } from '../domain/my-characters';
import { artifactCatalog } from '../domain/my-artifacts';
import { loadoutLibrary } from '~/calculator/ganyu/loadout-store.js';
import { guestCharacters } from '../services/character-local';
useSeoMeta({title:'我的角色 · 提瓦特图鉴',robots:'noindex, nofollow'});
const store = useMyCharacters();
const { open: openAccount } = useAccountEntry();
const route = useRoute();
const router = useRouter();
const activeUid = computed(() => typeof route.query.uid === 'string' ? route.query.uid : '');
const selected = ref(typeof route.query.character === 'string' ? route.query.character : '');
const query = ref('');
const filterElement = ref('');
const filterWeapon = ref('');
const elements = [...new Set(characterCatalog.map(c=>c.element).filter(Boolean))].sort();
const weapons = [...new Set(characterCatalog.map(c=>c.weaponType).filter(Boolean))];
function resetFilters() {query.value='';filterElement.value='';filterWeapon.value='';}
const mobileDetail = computed(() => typeof route.query.character === 'string' && store.items.value.some(c=>c.id===route.query.character));
const mobileListScroll = ref(0);
const isMobile = () => import.meta.client && window.matchMedia('(max-width: 650px)').matches;
async function showCharacterList() {
  const previous = router.options.history.state.back;
  if(typeof previous==='string') {
    const url=new URL(previous,window.location.origin);
    if(url.pathname==='/my-characters' && !url.searchParams.has('character') && (url.searchParams.get('uid') || '') === activeUid.value) {router.back();return;}
  }
  await router.replace({query:{...route.query,character:undefined}});
  await nextTick();
  window.scrollTo({top:mobileListScroll.value,behavior:'instant'});
}
const info = (id:string) => characterCatalog.find(c=>c.id===id)!;
const account = useAccount();
const savedSets = ref(0);
const setLibraryError = ref('');
let libraryRequest = 0;
async function refreshSavedSets() {
  const ticket = ++libraryRequest;
  if (!account.ready.value) return;
  try {
    const records = await loadoutLibrary(store.owner.value);
    if (libraryRequest === ticket) { savedSets.value = records.length; setLibraryError.value = ''; }
  } catch {
    if (libraryRequest === ticket) setLibraryError.value = '未能读取本机套装。';
  }
}
watch([account.ready, store.owner], () => {
  savedSets.value = 0; setLibraryError.value = '';
  if (import.meta.client) void refreshSavedSets();
}, { immediate: true });
onMounted(() => window.addEventListener('focus', refreshSavedSets));
onBeforeUnmount(() => { libraryRequest++; window.removeEventListener('focus', refreshSavedSets); });
const rosterMembers = computed(() => {
  const members = (store.ready.value ? store.items.value : []).map(c => ({ id: c.id, plans: c.plans.length, sets: c.id === GANYU_ID ? savedSets.value + Number(!!c.showcase?.talents) : 0, level:c.showcase?.level }));
  if (savedSets.value && !members.some(c => c.id === GANYU_ID)) members.push({ id: GANYU_ID, plans: 0, sets: savedSets.value, level:undefined });
  return members;
});
const accounts = computed(() => {
  const groups = new Map<string, {id:string; level:number}[]>();
  for (const c of store.items.value) {
    for (const gear of characterShowcases(c)) {
      const rows = groups.get(gear.uid) ?? [];
      rows.push({id:c.id,level:gear.level});
      groups.set(gear.uid,rows);
    }
  }
  return groups;
});
const items = computed(() => rosterMembers.value.filter(c =>
  (activeUid.value ? accounts.value.get(activeUid.value)?.some(row => row.id === c.id)
    : !store.items.value.find(item => item.id === c.id)?.showcase) &&
  info(c.id).name.includes(query.value.trim()) &&
  (!filterElement.value || info(c.id).element===filterElement.value) &&
  (!filterWeapon.value || info(c.id).weaponType===filterWeapon.value)));
const current = computed(() => store.items.value.find(c=>c.id===selected.value));
const currentGear = computed(() => current.value && (activeUid.value
  ? characterShowcases(current.value).find(s => s.uid === activeUid.value) : current.value.showcase));
const uidInput = ref('');
function openUidImport(uid = '') {
  uidInput.value = uid;
  error.value = '';
  uidOpen.value = true;
}
async function openUid(uid: string) {
  resetFilters();
  await router.push({query:{uid:uid || undefined}});
}
const roster = ref<HTMLElement>();
async function revealSelected() {
  await nextTick();
  const list=roster.value;
  const active=list?.querySelector<HTMLElement>('[aria-pressed="true"]');
  if(!list || !active)return;
  const bounds=list.getBoundingClientRect();
  const item=active.getBoundingClientRect();
  if(item.left<bounds.left)list.scrollLeft-=bounds.left-item.left;
  else if(item.right>bounds.right)list.scrollLeft+=item.right-bounds.right;
  if(item.top<bounds.top)list.scrollTop-=bounds.top-item.top;
  else if(item.bottom>bounds.bottom)list.scrollTop+=item.bottom-bounds.bottom;
}
watch(() => current.value?.id, revealSelected, {flush:'post'});
onMounted(revealSelected);
const picker = ref(false);
const removalPicker = ref(false);
const uidOpen = ref(false);
const editing = ref<{record:OwnedCharacter;plan?:CharacterPlan}>();
const removal = ref<{record:OwnedCharacter;plan?:CharacterPlan}>();
const error = ref('');
const notice = ref('');
const guestCount = ref(0);
const importOpen = ref(false);
const fileInput = ref<HTMLInputElement>();
let timer: ReturnType<typeof setTimeout> | undefined;
function notify(text:string) {notice.value=text;clearTimeout(timer);timer=setTimeout(()=>{notice.value='';},3500);}
async function setSelected(id:string) {
  if (id === GANYU_ID && !store.items.value.some(c => c.id === id && c.showcase)) { await router.push('/calculator/ganyu?view=home'); return; }
  selected.value=id;
  const uid = store.items.value.find(c => c.id===id)?.showcase ? activeUid.value || undefined : undefined;
  if(isMobile()) {
    if(!mobileDetail.value)mobileListScroll.value=window.scrollY;
    await router.push({query:{...route.query,uid,character:id}});
    await nextTick();
    window.scrollTo({top:0,behavior:'instant'});
  } else {await router.replace({query:{...route.query,uid,character:id}});}
}
watch(()=>route.query.character,value=>{selected.value=typeof value==='string'?value:'';});

watch(store.owner,()=>{picker.value=false;uidOpen.value=false;removalPicker.value=false;resetFilters();editing.value=undefined;removal.value=undefined;importOpen.value=false;selected.value='';error.value='';notice.value='';});
onMounted(async()=>{try{guestCount.value=(await guestCharacters.list()).length;}catch{/* Storage errors are reported by the store. */}});
onBeforeUnmount(()=>clearTimeout(timer));
async function importShowcase(items: CharacterInput[]) {
  const scope = store.owner.value;
  const result = await store.add(items, true);
  if (scope !== store.owner.value) return;
  resetFilters();
  const parts = [result.added && `新增 ${result.added} 位`, result.updated && `更新 ${result.updated} 位`, result.skipped && `${result.skipped} 位配装相同`].filter(Boolean);
  const importedUid = items[0]?.showcase?.uid;
  if (importedUid && (!currentGear.value || activeUid.value !== importedUid)) await openUid(importedUid);
  notify('展柜导入完成 · ' + parts.join('，'));
}
async function addCharacter(id:string) {
  error.value='';
  try{await store.add([{id,plans:[]}]);setSelected(id);picker.value=false;notify(`已添加${info(id).name}`);}catch(e){error.value=(e as Error).message;}
}
function edit(plan?:CharacterPlan) {
  if(!current.value)return;
  error.value='';editing.value={record:JSON.parse(JSON.stringify(current.value)),plan:plan?JSON.parse(JSON.stringify(plan)):undefined};
}
async function save(plan:CharacterPlan) {
  const target=editing.value;if(!target)return;
  error.value='';
  try {
    const plans=target.plan?target.record.plans.map(p=>p.id===plan.id?plan:p):[...target.record.plans,plan];
    await store.update(validateCharacter({...target.record,plans}),target.record.version);
    editing.value=undefined;notify('配装方案已保存');
  }catch(e){error.value=(e as Error).message;}
}
async function remove() {
  const target=removal.value;if(!target)return;error.value='';
  try{
    if(target.plan)await store.update({...target.record,plans:target.record.plans.filter(p=>p.id!==target.plan!.id)},target.record.version);
    else await store.remove(target.record);
    removal.value=undefined;notify(target.plan?'配装方案已删除':'角色已移除');
  }catch(e){error.value=(e as Error).message;}
}
function chooseRemoval(id:string) {
  const record=store.items.value.find(c=>c.id===id);
  if(!record)return;
  removalPicker.value=false;
  askRemove(record);
}
function askRemove(record:OwnedCharacter,plan?:CharacterPlan) {error.value='';removal.value=JSON.parse(JSON.stringify({record,plan}));}
function setSummary(plan:CharacterPlan) {
  const counts=new Map<string,number>();for(const a of plan.artifacts)counts.set(a.set,(counts.get(a.set)||0)+1);
  return [...counts].map(([id,n])=>`${artifactCatalog.find(s=>s.id===id)?.name} ${n}件`).join(' · ');
}
const pieceImage=(set:string,slot:number)=>artifactCatalog.find(s=>s.id===set)?.pieces[slot]?.image||'';
async function importGuest() {
  error.value='';const scope=store.owner.value;
  try{const local=await guestCharacters.list();if(scope!==store.owner.value||scope==='guest')throw new Error('账号已切换，请重新操作。');const result=await store.add(local);importOpen.value=false;notify(`已导入 ${result.added} 个角色，跳过 ${result.skipped} 个已有角色`);}catch(e){error.value=(e as Error).message;}
}
function exportBackup() {
  const blob=new Blob([JSON.stringify({format:'teyvat-my-characters',version:1,items:store.items.value.map(validateCharacter)})],{type:'application/json'});
  const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='我的角色配装.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
async function importFile(event:Event) {
  const input=event.target as HTMLInputElement;const file=input.files?.[0];input.value='';if(!file)return;
  const scope=store.owner.value;error.value='';
  try{if(file.size>16000000)throw new Error('备份文件不能超过 16 MB。');const rows=parseCharacterBackup(await file.text());if(scope!==store.owner.value)throw new Error('账号已切换，请重新导入。');const result=await store.add(rows);notify(`已导入 ${result.added} 个角色，跳过 ${result.skipped} 个已有角色`);}catch(e){error.value=(e as Error).message;}
}
</script>
<template>
  <div class="my-characters-page has-quick-nav tool-page" :class="{'mobile-detail':mobileDetail}">
    <DetailQuickNav section="tools" title="我的角色" :mobile-back="mobileDetail ? showCharacterList : activeUid ? () => openUid('') : undefined" />
    <nav class="breadcrumbs breadcrumb" aria-label="面包屑"><NuxtLink to="/">首页</NuxtLink><span>/</span><span>我的角色</span></nav>
    <header class="page-heading"><div><small>MY CHARACTERS</small><h1>我的角色</h1><p>按 UID 查看已导入的展柜角色和装备。</p></div><span aria-hidden="true">✧</span></header>
    <div class="collection-toolbar">
      <div class="storage-status"><span>{{ store.owner.value==='guest'?'本机保存 · 当前浏览器':'角色与圣遗物方案 · 账号同步' }}</span><button v-if="store.owner.value==='guest'" class="collection-link" @click="openAccount('login')">登录同步 ↗</button><button v-else-if="guestCount" class="collection-link" :disabled="!store.ready.value || store.busy.value" @click="error='';importOpen=true">导入本机 {{ guestCount }} 个角色</button></div>
      <div class="toolbar-actions"><button type="button" class="collection-button primary" :disabled="!store.ready.value || store.busy.value" @click="openUidImport(activeUid)">UID 导入</button><button class="collection-button soft" :disabled="!store.ready.value || store.busy.value" @click="error='';picker=true">＋ 添加角色</button><button class="collection-link remove-character-entry" :disabled="!store.ready.value || store.busy.value || !store.items.value.length" @click="error='';removalPicker=true">移除角色</button><details class="collection-more"><summary>更多 ···</summary><div><button :disabled="store.loading.value || store.busy.value" @click="store.load">刷新数据</button><button :disabled="!store.ready.value || store.busy.value" @click="exportBackup">导出备份</button><button :disabled="!store.ready.value || store.busy.value" @click="fileInput?.click()">导入备份（跳过已有角色）</button></div></details><input ref="fileInput" type="file" accept="application/json,.json" hidden @change="importFile"></div>
    </div>
    <p v-if="(error || store.error.value) && !picker && !editing && !removal && !importOpen && !uidOpen" class="collection-error" role="alert">{{ error || store.error.value }} <button class="collection-link" @click="error='';store.load()">重新加载</button></p>
    <p v-if="setLibraryError" class="collection-error" role="alert">{{ setLibraryError }} <button type="button" class="collection-link" @click="refreshSavedSets">重试</button></p>
    <p v-if="!store.ready.value && !savedSets" class="collection-empty" role="status">{{store.error.value?'暂时无法加载角色库，请重试。':'正在加载角色库…'}}</p>
    <div v-else-if="!rosterMembers.length" class="collection-empty initial-empty"><span aria-hidden="true">✧</span><h2>导入你的展柜角色</h2><p>输入游戏 UID，查看角色面板、天赋与装备。</p><button class="collection-button soft" @click="openUidImport()">导入展柜</button></div>
    <div v-else class="character-workspace">
      <aside class="character-roster" aria-label="角色选择">
      <div v-if="!activeUid && accounts.size" class="uid-index" aria-label="已保存的 UID">
        <button v-for="[uid,rows] in accounts" :key="uid" type="button" @click="openUid(uid)">
          <span class="uid-titles"><b>UID {{ uid }}</b><small>{{ rows.length }} 位展柜角色</small></span>
          <span class="uid-portraits" aria-hidden="true"><ArchiveImage v-for="row in rows.slice(0,3)" :key="row.id" :src="info(row.id).image" alt=""/></span><span aria-hidden="true">›</span>
        </button>
      </div>
      <header v-if="activeUid" class="uid-title"><button class="collection-link" @click="openUid('')">‹ 全部 UID</button><b>UID {{ activeUid }}</b></header>
      <template v-if="activeUid || rosterMembers.some(c => !c.level)">
      <div class="character-search"><span>{{ activeUid ? (accounts.get(activeUid)?.length || 0)+' 位角色' : '已添加的角色' }}</span><input v-model="query" type="search" aria-label="搜索我的角色" placeholder="搜索已添加的角色"></div>
      <div class="roster-filters">
        <div class="roster-filter" role="group" aria-label="已添加角色元素筛选"><span>元素</span><div><button :aria-pressed="!filterElement" @click="filterElement=''">全部</button><button v-for="value in elements" :key="value" :aria-pressed="filterElement===value" @click="filterElement=value"><i :style="{background:elementColors[value] || '#be9963'}"/>{{value}}</button></div></div>
        <div class="roster-filter" role="group" aria-label="已添加角色武器筛选"><span>武器</span><div><button :aria-pressed="!filterWeapon" @click="filterWeapon=''">全部</button><button v-for="value in weapons" :key="value" :aria-pressed="filterWeapon===value" @click="filterWeapon=value">{{value}}</button></div></div>
        <div class="roster-result"><span role="status">{{items.length}} 位角色 · 点击查看配装</span><button v-if="query || filterElement || filterWeapon" class="collection-link" @click="resetFilters">重置筛选 ↺</button></div>
      </div>
      <div ref="roster" class="owned-characters character-rows" aria-label="我的角色列表">
        <button v-for="c in items" :key="c.id" :aria-pressed="current?.id===c.id" @click="setSelected(c.id)">
          <ArchiveImage :src="info(c.id).image" alt=""/><div><b>{{ info(c.id).name }}</b>
          <small v-if="activeUid">Lv.{{ accounts.get(activeUid)?.find(row => row.id===c.id)?.level }} · {{ info(c.id).weaponType }}</small>
          <small v-else>{{ c.sets ? c.sets+' 套配装' : c.plans+' 套方案' }}</small></div><span aria-hidden="true">›</span>
        </button>
      </div>
      <p v-if="!items.length" class="collection-empty">没有匹配的角色。</p>
      </template>
      </aside>
      <section v-if="store.ready.value && current" class="character-plans" :aria-label="`${info(current.id).name}的配装`">
        <div class="mobile-character-tools">
          <button class="collection-button soft mobile-character-switch" :disabled="store.busy.value" @click="showCharacterList">切换角色 ⇄</button>
        </div>
        <CharacterShowcaseDetail v-if="currentGear" :key="current.id + currentGear.uid" :character="info(current.id)" :gear="currentGear" @refresh="openUidImport(currentGear?.uid)"/>
        <NuxtLink v-if="currentGear && current.id===GANYU_ID" class="collection-link showcase-library" :to="{path:'/calculator/ganyu',query:{view:'home',uid:currentGear.uid}}">我的套装 ›</NuxtLink>
        <template v-if="!currentGear || current.plans.length">
        <header class="plans-heading"><div class="character-profile"><ArchiveImage :src="info(current.id).image" :alt="info(current.id).name"/><div><div class="character-title"><h2>{{ info(current.id).name }}<span>的配装</span></h2></div><p class="character-meta">{{ info(current.id).element }} · {{ info(current.id).weaponType }}<span>{{ current.plans.length }} 套方案</span></p><p class="calculator-status">{{current.id===GANYU_ID?'可用于单人伤害计算':'伤害计算待接入'}}</p></div></div><div class="character-actions"><button class="collection-button soft" :disabled="store.busy.value || current.plans.length>=PLAN_LIMIT" @click="edit()">＋ 新建配装</button></div></header>
        <NuxtLink v-if="!currentGear && current.id === GANYU_ID" to="/calculator/ganyu?view=home" class="collection-button soft">我的套装 · {{ savedSets + Number(!!current.showcase?.talents) }} 套</NuxtLink>
        <p v-if="current.plans.length>=PLAN_LIMIT" class="plan-limit">已达 {{ PLAN_LIMIT }} 套上限，可编辑或删除已有方案。</p>
        <div v-if="!current.plans.length" class="collection-empty"><p>还没有配装方案。可以从仓库选用，也可以手动录入五件圣遗物。</p><button class="collection-button" @click="edit()">新建第一套配装</button></div>
        <div v-else class="saved-plans"><article v-for="plan in current.plans" :key="plan.id"><div class="plan-heading"><h3>{{plan.name}}</h3><button class="collection-link" :disabled="store.busy.value" :aria-label="`删除方案${plan.name}`" @click="askRemove(current,plan)"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 10v7M14 10v7"/></svg></button></div><p class="set-summary">{{setSummary(plan)}}</p><div class="plan-preview"><div v-for="a in plan.artifacts" :key="a.slot"><ArchiveImage :src="pieceImage(a.set,a.slot)" :alt="artifactCatalog.find(s=>s.id===a.set)?.pieces[a.slot]?.name || ''"/><small>+{{a.level}}</small></div></div><div class="plan-actions"><button class="collection-button" :disabled="store.busy.value" @click="edit(plan)">编辑方案</button><NuxtLink v-if="current.id===GANYU_ID" class="collection-button quiet" :to="{path:'/calculator/ganyu',query:{character:current.id,plan:plan.id,owner:store.owner.value}}">计算伤害 ↗</NuxtLink><span v-else>伤害计算待接入</span></div></article></div>
        </template>
      </section>
      <div v-else-if="savedSets && !accounts.size" class="workspace-empty"><NuxtLink to="/calculator/ganyu?view=home" class="collection-button soft">甘雨 · 我的套装</NuxtLink></div>
      <div v-else class="workspace-empty"><p>{{ activeUid ? '选择角色，查看展柜详情。' : '选择 UID 或角色，查看配装。' }}</p></div>
    </div>
    <p v-if="current?.plans.length && !currentGear" class="collection-footnote">方案独立保存五件圣遗物的属性副本。同一件圣遗物可用于多个方案；修改或删除仓库原件不会改变已保存方案。</p>
    <CharacterUidImport v-if="uidOpen" :initial-uid="uidInput" :existing="store.items.value.flatMap(c => characterShowcases(c).map(s => s.uid+':'+c.id))" :save="importShowcase" @close="uidOpen=false"/>
    <MyCharacterPicker v-if="picker" :excluded="store.items.value.map(c=>c.id)" :busy="store.busy.value" :error="error" @choose="addCharacter" @close="picker=false;error=''"/>
    <MyCharacterPicker v-if="removalPicker" mode="remove" :excluded="[]" :available-ids="store.items.value.map(c=>c.id)" :busy="store.busy.value" @choose="chooseRemoval" @close="removalPicker=false"/>
    <CharacterPlanEditor v-if="editing" :character-name="info(editing.record.id).name" :initial="editing.plan" :busy="store.busy.value" :error="error" @save="save" @clear-error="error=''" @close="editing=undefined;error=''" />
    <CollectionDialog v-if="removal" :title="removal.plan?`删除「${removal.plan.name}」？`:`移除${info(removal.record.id).name}？`" :busy="store.busy.value" @close="removal=undefined;error=''"><p>{{ removal.plan?'仅删除这套配装方案。':`将移除该角色的 ${characterShowcases(removal.record).length} 份 UID 展柜记录和 ${removal.record.plans.length} 套手动方案。` }}圣遗物仓库里的原件会保留。</p><p v-if="error" class="collection-error" role="alert">{{ error }}</p><template #footer><button class="collection-button" autofocus :disabled="store.busy.value" @click="removal=undefined;error=''">取消</button><button class="collection-button danger" :disabled="store.busy.value" @click="remove">{{store.busy.value?'正在删除…':'确认删除'}}</button></template></CollectionDialog>
    <CollectionDialog v-if="importOpen" title="导入本机角色到当前账号？" :busy="store.busy.value" @close="importOpen=false;error=''"><p>本机角色和配装会保留；账号中已添加的角色会跳过，不合并或覆盖其方案。</p><p v-if="error" class="collection-error" role="alert">{{error}}</p><template #footer><button class="collection-button" :disabled="store.busy.value" @click="importOpen=false">取消</button><button class="collection-button primary" :disabled="store.busy.value" @click="importGuest">确认导入</button></template></CollectionDialog>
    <p v-if="notice" class="collection-toast" role="status">{{notice}}</p>
  </div>
</template>
<style scoped>
.mobile-character-tools{display:none}.roster-filters{display:none}

.my-characters-page{padding:24px 0 32px}.breadcrumbs{display:flex;gap:12px;font-size:11px;color:#829171;margin-bottom:14px}.page-heading{display:flex;align-items:center;justify-content:space-between;margin-bottom:10px}.page-heading small{font-size:9px;letter-spacing:2px;color:#b38a45}.page-heading h1{font-size:30px;letter-spacing:3px;margin:6px 0}.page-heading p{font-size:12px;color:#81916f;margin:0}.page-heading>span{font-size:56px;color:#d1dcc1}
.collection-toolbar{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;padding:10px 0 14px}.storage-status{font-size:11px;color:#81916f;display:flex;align-items:center;flex-wrap:wrap;gap:4px}.toolbar-actions{display:flex;align-items:center;gap:8px}.collection-more{position:relative;font-size:12px;color:var(--green)}.collection-more summary{cursor:pointer;padding:10px;list-style:none}.collection-more>div{position:absolute;z-index:5;right:0;top:100%;min-width:210px;padding:5px;background:#fffef9;border:1px solid #dce4d1;border-radius:8px;box-shadow:0 8px 18px #233b3218}.collection-more button{display:block;border:0;background:transparent;text-align:left;width:100%;padding:10px;color:var(--green);cursor:pointer}.collection-more button:hover{background:#edf3e7}
.character-workspace{display:grid;grid-template-columns:196px minmax(0,1fr);border:1px solid #d7e1cf;border-radius:14px;background:#fcfdf8;overflow:hidden;min-height:380px}.character-roster{min-width:0;padding:14px 10px;background:#edf2e7;border-right:1px solid #d7e1cf}.character-search{display:flex;flex-direction:column;align-items:stretch;gap:8px;margin:0 2px 12px;font-size:11px;color:#7b8d6c}.character-search>span{font-weight:600}.character-search input{box-sizing:border-box;width:100%;min-width:0;padding:9px;border:1px solid #d6dfcc;border-radius:7px;background:#fbfcf8;color:var(--ink);font-size:11px}.owned-characters{display:flex;flex-direction:column;gap:5px;max-height:540px;overflow:auto;scrollbar-width:thin}.owned-characters button{position:relative;display:flex;align-items:center;gap:9px;border:1px solid transparent;border-radius:8px;background:transparent;padding:8px;color:var(--ink);text-align:left;cursor:pointer;min-width:0;flex-shrink:0}.owned-characters button:hover{background:#f7faf2}.owned-characters button[aria-pressed=true]{border-color:#b4c6a6;background:#fffef9;box-shadow:0 2px 6px #32493208}.owned-characters button[aria-pressed=true]::before{content:'';position:absolute;left:0;top:12px;bottom:12px;width:3px;border-radius:3px;background:var(--green)}.owned-characters :deep(img){width:42px;height:42px;object-fit:cover;border-radius:6px;background:#e6e7d8}.owned-characters div{min-width:0}.owned-characters b{display:block;font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.owned-characters small{display:block;font-size:10px;color:#849373;margin-top:4px}
.character-plans{min-width:0;padding:20px}.plans-heading{display:flex;align-items:center;justify-content:space-between;gap:14px;margin-bottom:16px;padding-bottom:16px;border-bottom:1px solid #e1e7d9}.character-profile{display:flex;align-items:center;gap:12px;min-width:0}.character-profile :deep(img){width:64px;height:64px;object-fit:cover;flex-shrink:0;border:1px solid #d9e2ce;border-radius:12px;background:#e9eddf}.character-profile>div{min-width:0}.plans-heading h2{font-size:24px;margin:0;overflow-wrap:anywhere}.plans-heading h2>span{font-size:13px;font-family:inherit;font-weight:400;color:#7e8e73;margin-left:6px}.plans-heading p{font-size:11px;color:#829273;margin:5px 0 0}.character-meta{display:flex;align-items:center;gap:10px}.character-meta>span{padding-left:10px;border-left:1px solid #d8e1ce}.plans-heading .calculator-status{font-size:10px;color:#92a085}.character-actions{display:flex;align-items:center;gap:6px;flex-shrink:0}.character-actions>.collection-link{font-size:11px;color:#8d9a83}
.saved-plans{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;align-items:start}.saved-plans article{border:1px solid #dce4d1;border-radius:10px;padding:12px;background:#fff;min-width:0}.plan-heading{display:flex;align-items:center;justify-content:space-between;gap:8px}.plan-heading h3{font-size:15px;font-family:inherit;font-weight:600;margin:0;overflow-wrap:anywhere}.plan-heading svg{width:17px;height:17px;stroke:currentColor;fill:none;stroke-width:1.5}.set-summary{font-size:10px;color:#869476;line-height:1.6;margin:3px 0 8px;min-height:32px}.plan-preview{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:3px}.plan-preview>div{background:#f1eddf;border-radius:6px;padding:3px;text-align:center}.plan-preview :deep(img){width:100%;aspect-ratio:1;object-fit:contain}.plan-preview small{font-size:9px;color:#9f874e}.plan-actions{display:flex;align-items:center;gap:6px;margin-top:10px}.plan-actions .collection-button{font-size:11px;padding:8px 9px}.plan-actions>a{margin-left:auto}.plan-actions>span{font-size:10px;color:#939d89}.collection-footnote{font-size:10px;line-height:1.8;color:#869476;margin-top:12px}.initial-empty{border:1px dashed #d2ddc7;border-radius:10px;margin-top:12px}.initial-empty>span{font-size:40px;color:#b8c7a6}.initial-empty h2{font-size:22px;color:var(--ink);margin:10px}.initial-empty p{margin-bottom:16px}.plan-limit{font-size:12px;color:#879479}.workspace-empty{padding:48px 20px;text-align:center;font-size:12px;color:#879479}
@media(max-width:1150px){.saved-plans{grid-template-columns:repeat(2,minmax(0,1fr))}.character-workspace{grid-template-columns:174px minmax(0,1fr)}.character-plans{padding:16px}.character-actions{flex-direction:column;align-items:flex-end}}
@media(max-width:650px){.mobile-character-tools{display:flex;align-items:center;justify-content:space-between;margin:-4px 0 9px;padding-bottom:5px;border-bottom:1px solid #e1e7d9}.mobile-detail .character-roster{display:none}.my-characters-page:not(.mobile-detail) .character-plans{display:none}.mobile-detail .page-heading,.mobile-detail .collection-toolbar{display:none}.mobile-detail .character-workspace{margin-top:12px}.character-title{display:flex;flex-wrap:wrap;align-items:center;gap:2px 6px}.mobile-character-switch{font-size:11px;padding:8px}.mobile-character-switch:focus-visible{outline:2px solid var(--green);outline-offset:2px}.my-characters-page{padding-top:16px}.page-heading h1{font-size:26px}.page-heading>span{font-size:44px}.collection-toolbar{gap:8px;padding:8px 0 12px}.toolbar-actions{width:100%;gap:6px;justify-content:space-between;flex-wrap:wrap}.remove-character-entry{font-size:11px;padding:8px 3px}.toolbar-actions .collection-button{padding:8px 9px;font-size:11px}.storage-status{font-size:10px}.character-workspace{grid-template-columns:1fr;border-radius:11px;min-height:0}.character-roster{border-right:0;border-bottom:0;padding:12px;background:#fcfdf8}.character-search{flex-direction:row;align-items:center;justify-content:space-between;margin:0 0 8px;gap:8px}.character-search input{width:180px;max-width:70%;padding:7px 9px}.owned-characters{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:7px;overflow:visible;padding-bottom:0;max-height:none}.owned-characters button{width:auto;flex-direction:column;text-align:center;padding:0 0 7px;gap:4px;border:1px solid #dce4d1;background:#fffef9;overflow:hidden}.owned-characters button[aria-pressed=true]::before{top:auto;bottom:0;left:12px;right:12px;width:auto;height:3px}.owned-characters :deep(img){width:100%;height:auto;aspect-ratio:1;object-fit:cover;border-radius:0;background:#eeeada}.owned-characters b{font-size:11px}.owned-characters small{font-size:9px;margin-top:2px}.character-plans{padding:12px}.plans-heading{gap:8px;padding-bottom:12px;margin-bottom:12px}.character-profile{gap:8px}.character-profile :deep(img){width:46px;height:46px;border-radius:9px}.plans-heading h2{font-size:21px}.plans-heading h2>span{font-size:11px;margin-left:4px}.plans-heading p{font-size:10px;margin-top:3px}.character-meta{gap:6px}.character-meta>span{padding-left:6px}.plans-heading .calculator-status{font-size:9px}.character-actions{gap:2px}.character-actions .collection-button{font-size:11px;padding:8px}.character-actions>.collection-link{font-size:10px;padding:5px}.saved-plans{grid-template-columns:1fr;gap:8px}.saved-plans article{padding:10px}.set-summary{min-height:0}.plan-preview :deep(img){max-height:48px}.initial-empty h2{font-size:20px}}
@media(max-width:360px){.character-profile :deep(img){width:36px;height:36px}.character-profile{gap:5px}.plans-heading h2{font-size:18px}.character-meta{gap:4px}.character-meta>span{padding-left:4px}.character-plans{padding:10px}.character-actions .collection-button{padding:7px 6px;font-size:10px}}
@media(max-width:650px){.roster-filters{display:block;margin:10px 0}.roster-filter{display:grid;grid-template-columns:28px minmax(0,1fr);align-items:start;gap:4px;margin-top:5px}.roster-filter>span{font-size:10px;color:#829171;padding-top:10px}.roster-filter>div{display:flex;flex-wrap:wrap;gap:3px}.roster-filter button{display:inline-flex;align-items:center;justify-content:center;gap:5px;min-height:36px;padding:5px 8px;border:1px solid transparent;border-radius:6px;background:transparent;color:#61775b;font-size:11px;cursor:pointer}.roster-filter button[aria-pressed=true]{background:var(--action-soft);border-color:var(--action-border);color:var(--green)}.roster-filter i{width:5px;height:5px;border-radius:50%}.roster-result{display:flex;align-items:center;justify-content:space-between;min-height:28px;margin-top:7px;font-size:10px;color:#829171}.roster-result button{font-size:10px;padding:5px}.character-search input{width:200px}.owned-characters b{max-width:100%;padding:0 2px}.owned-characters div{width:100%}}
.uid-index{display:grid;gap:6px;margin-bottom:10px}.uid-index>button,.uid-title{display:flex;align-items:center;gap:7px;color:var(--ink)}
.uid-index>button{width:100%;padding:10px 8px;border:1px solid #d2decf;border-radius:8px;background:#fffef9;text-align:left;cursor:pointer}
.uid-titles{display:grid;gap:3px}.uid-titles b,.uid-title b{font-size:13px}.uid-titles small{font-size:10px;color:#657863}
.uid-portraits{display:flex;margin-left:auto}.uid-portraits :deep(img){width:24px;height:24px;border-radius:50%;margin-left:-6px;background:#e8eddf;border:1px solid #fffef9}
.uid-title{justify-content:space-between;margin-bottom:10px}.showcase-library{display:block;text-align:right;margin:8px auto;max-width:720px}
.owned-characters.character-rows{display:flex;flex-flow:column;gap:0}.character-rows button{flex-direction:row;text-align:left;align-items:center;gap:8px;padding:6px;border-radius:0;border:0;border-bottom:1px solid #dce4d1;background:transparent}
.character-rows button[aria-pressed=true]::before{display:none}.character-rows :deep(img){width:38px;height:38px;object-fit:cover;border-radius:6px}.character-rows button>span:last-child{margin-left:auto}.character-rows button>div{width:auto}
@media(max-width:650px){.my-characters-page:not(.mobile-detail) .workspace-empty{display:none}.mobile-detail .character-plans:has(.report){padding:0}.mobile-detail .character-workspace:has(.report){border:0;background:transparent}.mobile-detail .mobile-character-tools:has(+.report){display:none}}
</style>

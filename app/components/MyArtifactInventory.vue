<script setup lang="ts">
import { artifactCatalog, statLabels, slots, parseArtifactBackup, type ArtifactInput, type OwnedArtifact, type Stat } from '../domain/my-artifacts';
import { sortedArtifactSets, artifactSetOption } from '~/utils/my-artifact-options';
import { guestArtifacts } from '~/services/artifact-local';
const props = defineProps<{
    pickSlot?: number;
}>();
const emit = defineEmits<{
    select: [
        item: OwnedArtifact
    ];
}>();
const store = useMyArtifacts();
const { user } = useAccount();
const { open } = useAccountEntry();
const shown = ref(60);
const compactStatLabels: Record<Stat, string> = {
    hp: '生命', hpPct: '生命', atk: '攻击', atkPct: '攻击', def: '防御', defPct: '防御',
    em: '精通', er: '充能', cr: '暴率', cd: '暴伤', healing: '治疗', physical: '物伤',
    pyro: '火伤', hydro: '水伤', cryo: '冰伤', electro: '雷伤', anemo: '风伤', geo: '岩伤', dendro: '草伤',
};
const query = ref('');
const filterSlot = ref(-1);
const filterSet = ref('');
const filterRarity = ref(0);
const filterMain = ref('');
const slotOptions = [{ value: -1, label: '全部部位' }, ...slots.map((label, value) => ({ value, label }))];
const setOptions = [{ value: '', label: '全部套装' }, ...sortedArtifactSets.map(artifactSetOption)];
const rarityOptions = [{ value: 0, label: '全部星级' }, ...[5, 4].map(value => ({ value, label: `${value} 星` }))];
const mainOptions = [{ value: '', label: '全部主词条' }, ...Object.entries(statLabels).map(([value, label]) => ({ value, label }))];
const editing = ref<ArtifactInput>();
const editingVersion = ref<number>();
const editorOpen = ref(false);
const localError = ref('');
const notice = ref('');
let noticeTimer: ReturnType<typeof setTimeout> | undefined;
function showNotice(message: string) {
    clearTimeout(noticeTimer);
    notice.value = message;
    noticeTimer = setTimeout(() => { notice.value = ''; }, 3200);
}
onBeforeUnmount(() => clearTimeout(noticeTimer));
const fileInput = ref<HTMLInputElement>();
const guestItems = ref<OwnedArtifact[]>([]);
const guestCount = computed(() => guestItems.value.filter(a => !store.items.value.some(b => b.id === a.id)).length);
const deleting = ref<OwnedArtifact>();
const deleteError = ref('');
watch(deleting, value => { deleteError.value = ''; if (value) notice.value = ''; });
const importing = ref<ArtifactInput[] | null>(null);
watch(importing, async value => { if (!value) return; await nextTick(); inventory.value?.querySelector('.inventory-confirm')?.scrollIntoView({ block: 'nearest' }); });
const importLabel = ref('');
const editorScope = ref('');
const busy = computed(() => store.busy.value);
const picker = computed(() => props.pickSlot !== undefined);
const inventory = ref<HTMLElement>();
const hasFilters = computed(() => !!query.value || filterSlot.value !== -1 || !!filterSet.value || !!filterRarity.value || !!filterMain.value);
function resetFilters() {
    query.value = ''; filterSlot.value = -1; filterSet.value = ''; filterRarity.value = 0; filterMain.value = '';
}
function closeMenus(event?: Event) {
    inventory.value?.querySelectorAll<HTMLDetailsElement>('details[open]').forEach(menu => {
        if (!event || !(event.target instanceof Node) || !menu.contains(event.target)) menu.open = false;
    });
}
function onMenuKey(event: KeyboardEvent) {
    if (event.key !== 'Escape') return;
    const menu = (event.target as HTMLElement)?.closest('details');
    if (!menu?.open) return;
    event.preventDefault(); event.stopPropagation(); menu.open = false;
    menu.querySelector('summary')?.focus();
}
onMounted(() => document.addEventListener('click', closeMenus));
onBeforeUnmount(() => document.removeEventListener('click', closeMenus));
const info = (a: ArtifactInput) => artifactCatalog.find(s => s.id === a.set)!;
const visible = computed(() => store.items.value.filter(a => (props.pickSlot === undefined ? (filterSlot.value < 0 || a.slot === filterSlot.value) : a.slot === props.pickSlot) && (!filterSet.value || a.set === filterSet.value) && (!filterRarity.value || a.rarity === filterRarity.value) && (!filterMain.value || a.main.stat === filterMain.value) && `${info(a)?.name} ${info(a)?.pieces[a.slot]?.name} ${a.note}`.includes(query.value.trim())).sort((a, b) => b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id)));
watch([query, filterSlot, filterSet, filterRarity, filterMain, store.owner], () => { shown.value = 60; });
function newItem(item?: OwnedArtifact) { editing.value = item ? JSON.parse(JSON.stringify(item)) : undefined; editingVersion.value = item?.version; editorScope.value = store.owner.value; localError.value = ''; editorOpen.value = true; }
async function save(item: ArtifactInput) {
    try {
        if (editorScope.value !== store.owner.value)
            throw new Error('账号已切换，请重新打开编辑。');
        if (editingVersion.value)
            await store.update(item, editingVersion.value);
        else
            await store.add([item]);
        editorOpen.value = false;
        showNotice(user.value ? '已保存到账号。' : '已保存到本机。');
    }
    catch (e) {
        localError.value = (e as Error).message;
    }
}
async function toggleLock(item: OwnedArtifact) { try {
    await store.update({ ...item, locked: !item.locked }, item.version);
    showNotice(item.locked ? '已解除锁定' : '已锁定，防止误删');
}
catch (e) {
    localError.value = (e as Error).message;
} }
async function remove() { if (!deleting.value)
    return; deleteError.value = ''; try {
    await store.remove(deleting.value);
    deleting.value = undefined;
    showNotice('已删除圣遗物');
}
catch (e) {
    deleteError.value = (e as Error).message;
} }
async function prepareGuestImport() { try {
    importing.value = await guestArtifacts.list();
    importLabel.value = '本机仓库';
}
catch (e) {
    localError.value = (e as Error).message;
} }
async function importFile(event: Event) { const input = event.target as HTMLInputElement; const file = input.files?.[0]; input.value = ''; if (!file)
    return; try {
    if (file.size > 4000000)
        throw new Error('备份文件过大，最多支持 4 MB。');
    importing.value = parseArtifactBackup(await file.text());
    importLabel.value = file.name;
}
catch (e) {
    localError.value = (e as Error).message;
} }
async function confirmImport() { if (!importing.value)
    return; try {
    const result = await store.add(importing.value);
    showNotice(`已导入 ${result.added} 件，跳过 ${result.skipped} 件已有记录。本机备份仍保留。`);
    importing.value = null;
}
catch (e) {
    localError.value = (e as Error).message;
} }
function exportBackup() { try {
    const blob = new Blob([JSON.stringify({ format: 'teyvat-my-artifacts', version: 1, exportedAt: new Date().toISOString(), items: store.items.value }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `teyvat-artifacts-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showNotice('备份已导出。');
}
catch {
    localError.value = '导出失败，请重试。';
} }
watch(store.owner, () => { editorOpen.value = false; editing.value = undefined; deleting.value = undefined; importing.value = null; notice.value = ''; localError.value = ''; }, { flush: 'sync' });
watch(user, async (value) => { guestItems.value = []; if (value) {
    try {
        guestItems.value = await guestArtifacts.list();
    }
    catch { }
} }, { immediate: import.meta.client });
</script>
<template>
  <section ref="inventory" class="artifact-inventory" aria-label="我的圣遗物仓库" @keydown="onMenuKey">
    <div class="inventory-controls">
      <div class="inventory-status">
        <span><i aria-hidden="true"></i>{{ user ? '账号仓库 · '+user.displayName : '本机保存 · 当前浏览器' }}</span>
        <button v-if="!user" class="text-button" @click="open('login')">登录同步 ↗</button>
      </div>
      <div v-if="!picker" class="inventory-tools">
        <button class="soft" :disabled="!store.ready.value||busy" @click="newItem()">＋ 新增圣遗物</button>
        <details class="inventory-menu">
          <summary aria-label="仓库更多操作">更多 <span aria-hidden="true">···</span></summary>
          <div class="menu-panel">
            <button :disabled="store.loading.value||busy" @click="closeMenus(); store.load()">刷新仓库</button>
            <button :disabled="!store.ready.value||busy" @click="closeMenus(); fileInput?.click()">导入备份</button>
            <button :disabled="!store.ready.value||busy||!store.items.value.length" @click="closeMenus(); exportBackup()">导出备份</button>
          </div>
        </details>
        <input ref="fileInput" type="file" accept=".json,application/json" hidden @change="importFile" />
      </div>
      <div class="inventory-filters" :class="{ 'picker-filters': picker }">
        <div class="inventory-search">
          <svg viewBox="0 0 20 20" width="17" height="17" fill="none" aria-hidden="true"><circle cx="8.5" cy="8.5" r="5.5" stroke="currentColor" stroke-width="1.5"/><path d="m13 13 4 4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>
          <input v-model="query" type="search" aria-label="搜索我的圣遗物" placeholder="搜索套装、名称或备注" />
        </div>
        <AppSelect v-if="!picker" v-model="filterSlot" :options="slotOptions" label="筛选部位" />
        <AppSelect v-model="filterSet" :options="setOptions" label="筛选套装" />
        <AppSelect v-model="filterRarity" :options="rarityOptions" label="筛选星级" />
        <AppSelect v-model="filterMain" :options="mainOptions" label="筛选主词条" />
      </div>
    </div>
    <div v-if="user&&guestCount&&!picker" class="inventory-import"><span>本机还有 {{ guestCount }} 件圣遗物，可导入当前账号。</span><button :disabled="!store.ready.value||busy" @click="prepareGuestImport">查看并导入</button></div>
    <p v-if="(store.error.value||localError)&&!editorOpen&&!deleting" role="alert" class="inventory-error">{{ store.error.value||localError }}</p>
    <Teleport to="body">
      <Transition name="inventory-toast">
        <div v-if="notice" class="inventory-notice" role="status" aria-live="polite">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6" stroke-linecap="round" stroke-linejoin="round"/></svg>
          <span>{{ notice }}</span>
          <button aria-label="关闭操作提示" @click="notice=''">×</button>
        </div>
      </Transition>
    </Teleport>
    <div v-if="importing" class="inventory-confirm" role="region" aria-label="确认导入"><strong>从「{{ importLabel }}」导入 {{ importing.length }} 件</strong><p>目标：{{ user?'当前账号 '+user.displayName:'本机仓库' }}。相同编号跳过，不覆盖已有修改；不同编号即使属性相同也保留。</p><button :disabled="busy" class="primary" @click="confirmImport">确认导入</button><button :disabled="busy" @click="importing=null">取消</button></div>
    <MyArtifactDeleteDialog v-if="deleting" :item="deleting" :busy="busy" :error="deleteError" @close="deleting=undefined" @confirm="remove" />
    <div class="inventory-results">
      <p>{{ picker?slots[pickSlot!]+ ' · ':'' }}<strong>{{ visible.length }}</strong> 件圣遗物<span v-if="hasFilters"> / 共 {{ store.items.value.length }} 件</span><span v-if="store.loading.value"> · 加载中…</span></p>
      <button v-if="hasFilters" class="text-button" @click="resetFilters">清除筛选</button>
    </div>
    <div v-if="store.ready.value&&!visible.length" class="inventory-empty"><span>✧</span><h3>{{ store.items.value.length?'没有符合筛选的圣遗物':'从第一件圣遗物开始' }}</h3><p>{{ store.items.value.length?'换一组筛选条件试试。':'录入主副词条，下次配装直接选用。' }}</p><span v-if="picker" class="empty-hint">可关闭选择窗口，手动录入圣遗物属性。</span><span v-else-if="!store.items.value.length" class="empty-hint">点击上方「新增圣遗物」开始录入</span><button v-else class="text-button" @click="resetFilters">清除筛选</button></div>
    <div class="inventory-grid"><article v-for="item in visible.slice(0,shown)" :key="item.id" class="inventory-card"><div class="piece-top" :class="'rarity-'+item.rarity"><button v-if="!picker" class="piece-open" :disabled="busy" :aria-label="`编辑${info(item).pieces[item.slot]?.name || info(item).name}`" title="点击编辑圣遗物" @click="newItem(item)"></button><ArchiveImage :src="info(item).pieces[item.slot]?.image||''" :alt="info(item).pieces[item.slot]?.name||info(item).name"/><div><small>{{ slots[item.slot] }} · +{{ item.level }}</small><h3 :title="info(item).pieces[item.slot]?.name||info(item).name">{{ info(item).pieces[item.slot]?.name||info(item).name }}</h3><span class="piece-stars">{{ '★'.repeat(item.rarity) }}</span></div></div><p class="piece-set" :title="info(item).name">{{ info(item).name }}<span v-if="item.locked"> · 已锁定</span></p><div class="piece-main"><span :title="statLabels[item.main.stat]"><span class="stat-full">{{ statLabels[item.main.stat] }}</span><span class="stat-short">{{ compactStatLabels[item.main.stat] }}</span></span><strong>{{ item.main.value }}<span v-if="statLabels[item.main.stat].includes('%')" class="stat-short stat-unit">%</span></strong></div><dl class="piece-subs"><template v-for="sub in item.subs" :key="sub.stat"><dt :title="statLabels[sub.stat]"><span class="stat-full">{{ statLabels[sub.stat] }}</span><span class="stat-short">{{ compactStatLabels[sub.stat] }}</span></dt><dd>{{ sub.value }}<span v-if="statLabels[sub.stat].includes('%')" class="stat-short stat-unit">%</span></dd></template></dl><p v-if="!item.subs.length" class="piece-muted">暂无副词条</p><div class="piece-actions"><button v-if="picker" class="soft" :disabled="busy||!store.ready.value" @click="emit('select',JSON.parse(JSON.stringify(item)))">选用这件</button><template v-else>
          <div class="piece-icon-actions">
            <button
              class="piece-icon-button lock-action"
              :class="{ 'is-locked': item.locked }"
              :disabled="busy"
              :aria-label="`${item.locked ? '解锁' : '锁定'}${info(item).pieces[item.slot]?.name || info(item).name}`"
              :aria-pressed="item.locked"
              :title="item.locked ? '解除锁定' : '锁定，防止误删'"
              @click="toggleLock(item)"
            >
              <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <rect x="5" y="10" width="14" height="11" rx="2" />
                <path v-if="item.locked" d="M8 10V7a4 4 0 0 1 8 0v3" />
                <path v-else d="M8 10V7a4 4 0 0 1 7.5-2" />
                <path d="M12 14v3" />
              </svg>
            </button>
            <button
              class="piece-icon-button delete-action"
              :disabled="busy || item.locked"
              :aria-label="`删除${info(item).pieces[item.slot]?.name || info(item).name}`"
              :title="item.locked ? '请先解锁再删除' : '删除圣遗物'"
              @click="deleting=item"
            >
              <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7" />
              </svg>
            </button>
          </div>
        </template></div></article></div>
    <button v-if="visible.length>shown" style="display:block;margin:20px auto" @click="shown+=60">继续显示 · 还有 {{ visible.length-shown }} 件</button>
    <MyArtifactEditor v-if="editorOpen" :initial="editing" :mode="editingVersion ? 'edit' : 'new'" :busy="busy" :error="localError" @save="save" @close="editorOpen=false"/>
  </section>
</template>
<style scoped>
.artifact-inventory { color: var(--ink); container: artifact-inventory / inline-size; }
button, summary { font: inherit; font-size: 12px; color: var(--green); }
button { border: 1px solid #d7dfce; background: transparent; border-radius: 8px; padding: 9px 12px; cursor: pointer; }
button:disabled { opacity: .45; cursor: not-allowed; }
button:hover:not(:disabled), summary:hover { background: #edf2e6; }
button:focus-visible, summary:focus-visible { outline: 2px solid #78977d; outline-offset: 3px; }
button.soft { background: var(--action-soft); color: var(--action-text); border-color: var(--action-border); }
button.soft:hover:not(:disabled) { background: var(--action-soft-hover); border-color: #a7bc9c; }
button.primary { background: var(--green); color: #fff; border-color: var(--green); transition: background .15s ease, box-shadow .15s ease; }
button.primary:hover:not(:disabled) { background: #2c503e; border-color: #2c503e; color: #fff; box-shadow: 0 3px 10px #2c503e20; }
button.primary:active:not(:disabled) { background: #234333; box-shadow: none; }
button.text-button { border: 0; padding: 4px 0; background: transparent; font-size: 11px; }
.inventory-controls { display: grid; grid-template-columns: 1fr auto; gap: 16px; padding: 16px; border: 1px solid #dce3d3; border-radius: 12px; background: #fcfdf8; }
.inventory-status { display: flex; align-items: center; gap: 12px; min-width: 0; font-size: 11px; color: #748568; }
.inventory-status > span { display: flex; align-items: center; gap: 7px; overflow-wrap: anywhere; }
.inventory-status i { width: 6px; height: 6px; flex: 0 0 6px; border-radius: 50%; background: #8da37d; }
.inventory-status button { flex-shrink: 0; }
.inventory-tools { display: flex; align-items: center; gap: 10px; }
.inventory-menu { position: relative; }
summary { display: flex; align-items: center; justify-content: center; gap: 5px; min-height: 38px; padding: 8px 10px; border-radius: 8px; cursor: pointer; list-style: none; }
summary::-webkit-details-marker { display: none; }
summary span { font-size: 16px; }
.inventory-menu[open] > summary { background: #edf2e6; }
.menu-panel { position: absolute; top: calc(100% + 5px); right: 0; z-index: 5; min-width: 142px; padding: 5px; border: 1px solid #d7dfce; border-radius: 10px; background: #fffef9; box-shadow: 0 8px 24px #233e381c; }
.menu-panel button { display: block; width: 100%; min-height: 40px; text-align: left; border: 0; white-space: nowrap; }
.inventory-filters { grid-column: 1 / -1; display: grid; grid-template-columns: minmax(200px, 1.7fr) repeat(4, minmax(0, 1fr)); gap: 8px; }
.inventory-filters.picker-filters { grid-template-columns: minmax(180px, 1.5fr) repeat(3, minmax(0, 1fr)); }
.inventory-search { display: flex; align-items: center; gap: 8px; min-width: 0; border: 1px solid #d8e2d4; border-radius: 8px; padding: 0 12px; background: #fcfdf9; color: #8a9a81; }
.inventory-search:focus-within { border-color: #6b9279; box-shadow: 0 0 0 3px #537b6414; }
.inventory-search svg { flex-shrink: 0; }
.inventory-search input { width: 100%; min-width: 0; min-height: 42px; padding: 0; border: 0; outline: 0; font: inherit; font-size: 12px; color: #385545; background: transparent; }
.inventory-results { display: flex; align-items: center; justify-content: space-between; gap: 10px; min-height: 44px; font-size: 11px; color: #81916f; }
.inventory-results p { margin: 0; }
.inventory-results strong { color: #536e55; font-weight: 600; }
.inventory-grid { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 8px; }
.inventory-card { background: #fffef9; border: 1px solid #dce3d3; border-radius: 8px; padding: 0 8px 4px; min-width: 0; display: flex; flex-direction: column; }
.piece-top { position: relative; display: flex; flex-direction: column; align-items: center; gap: 2px; margin: 0 -8px 7px; padding: 6px; background: #edf1e8; border-radius: 7px 7px 0 0; text-align: center; }
.piece-top .piece-open { position: absolute; inset: 0; width: 100%; height: 100%; padding: 0; border: 0; border-radius: inherit; background: transparent; }
.piece-top .piece-open:hover:not(:disabled) { background: #ffffff26; }
.piece-top .piece-open:focus-visible { outline-offset: -3px; }
.piece-top.rarity-5 { background: #f0eadc; }
.piece-top.rarity-4 { background: #eee9f1; }
.piece-top :deep(img) { width: 44px; height: 44px; object-fit: contain; }
.piece-top div { min-width: 0; width: 100%; line-height: 1; }
.piece-top small { display: block; font-size: 9px; line-height: 1.3; color: #768263; }
.piece-top h3 { font-size: 11px; margin: 2px 0; line-height: 1.4; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.piece-stars { display: block; line-height: 1.3; font-size: 9px; color: #b89a50; letter-spacing: 0; }
.piece-set, .piece-muted { font-size: 10px; color: #899579; margin: 0 0 6px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.piece-main { display: flex; justify-content: space-between; align-items: baseline; gap: 3px; font-size: 10px; padding-bottom: 5px; border-bottom: 1px solid #edf0e7; }
.piece-main strong { font-size: 14px; color: var(--green); white-space: nowrap; }
.piece-subs { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 4px; font-size: 10px; color: #78866e; margin: 7px 0; }
.piece-subs dt { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.piece-subs dd { margin: 0; font-variant-numeric: tabular-nums; color: #4b6352; }
.stat-short { display: none; }
.piece-actions { display: flex; align-items: center; justify-content: space-between; gap: 2px; margin-top: auto; padding-top: 3px; border-top: 1px solid #edf0e7; }
.piece-icon-actions { display: flex; align-items: center; justify-content: space-between; width: 100%; gap: 0; }
.piece-actions .piece-icon-button { display: inline-flex; align-items: center; justify-content: center; width: 30px; height: 32px; padding: 0; border: 0; color: #81917b; }
.piece-icon-button.is-locked { color: #39664e; background: #edf3e7; }
.piece-actions .delete-action:hover:not(:disabled) { color: #ad5145; background: #fbefea; }
.piece-icon-button:disabled { opacity: .35; }
.piece-actions .soft { width: 100%; font-size: 11px; padding: 7px 0; }
@container artifact-inventory (min-width: 1200px) {
  .inventory-grid { grid-template-columns: repeat(8, minmax(0, 1fr)); }
}
.inventory-empty { text-align: center; padding: 32px 12px; color: #839274; border: 1px dashed #d4ddc9; border-radius: 10px; }
.inventory-empty > span:first-child { font-size: 32px; }
.inventory-empty h3 { font-size: 18px; color: #536e55; margin: 8px 0; }
.inventory-empty p { font-size: 12px; margin: 8px 0 12px; }
.empty-hint { font-size: 11px; }
.inventory-import, .inventory-confirm { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; font-size: 12px; border: 1px solid #d9e1cc; background: #eff4e9; border-radius: 8px; padding: 12px; margin-top: 12px; }
.inventory-confirm { display: block; }
.inventory-confirm p { font-size: 12px; line-height: 1.7; margin: 8px 0; }
.inventory-confirm button { margin-right: 8px; }
.inventory-error { color: #ad4438; font-size: 12px; padding: 10px; background: #fff0eb; border-radius: 6px; }
.inventory-notice { position: fixed; z-index: 200; left: 50%; bottom: calc(24px + env(safe-area-inset-bottom)); transform: translateX(-50%); display: flex; align-items: center; gap: 9px; width: max-content; max-width: min(440px, calc(100vw - 32px)); padding: 10px 12px; border: 1px solid #d6e0cd; border-radius: 12px; background: #fffef9; color: #3d624b; box-shadow: 0 6px 28px #233e3824; font-size: 12px; line-height: 1.6; }
.inventory-notice svg { flex-shrink: 0; }
.inventory-notice button { border: 0; padding: 0; width: 28px; height: 28px; flex: 0 0 28px; font-size: 19px; }
.inventory-toast-enter-active, .inventory-toast-leave-active { transition: opacity .16s ease; }
.inventory-toast-enter-from, .inventory-toast-leave-to { opacity: 0; }
@media (max-width:650px) { .inventory-notice { bottom: calc(70px + env(safe-area-inset-bottom)); } }
@media (prefers-reduced-motion: reduce) { .inventory-toast-enter-active, .inventory-toast-leave-active { transition: none; } }
@media (max-width: 1100px) {
  .inventory-grid { grid-template-columns: repeat(5, minmax(0, 1fr)); }
  .inventory-filters { grid-template-columns: repeat(4, minmax(0, 1fr)); }
  .inventory-search { grid-column: 1 / -1; }
  .inventory-filters.picker-filters { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}
@media (max-width: 650px) {
  .inventory-controls { grid-template-columns: 1fr; padding: 12px; gap: 12px; }
  .inventory-status { justify-content: space-between; gap: 6px; font-size: 10px; }
  .inventory-tools { display: grid; grid-template-columns: 1fr 1fr auto; gap: 6px; }
  .inventory-tools > button { padding: 9px 8px; min-height: 42px; font-size: 11px; }
  .inventory-menu summary { min-height: 42px; padding: 8px; font-size: 11px; }
  .inventory-filters, .inventory-filters.picker-filters { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
  .picker-filters > .app-select:last-child { grid-column: 1 / -1; }
  .inventory-search input { min-height: 44px; font-size: 16px; }
  .inventory-results { min-height: 40px; }
  .inventory-grid { grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 5px; }
  .inventory-card { padding: 0 4px 3px; border-radius: 6px; }
  .piece-top { margin: 0 -4px 3px; padding: 3px 3px 2px; gap: 0; border-radius: 5px 5px 0 0; }
  .piece-top :deep(img) { width: 34px; height: 34px; }
  .piece-top h3 { font-size: 10px; white-space: normal; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; min-height: 26px; line-height: 1.3; margin: 1px 0; }
  .piece-top small { font-size: 9px; white-space: nowrap; }
  .piece-stars { font-size: 8px; }
  .piece-set, .piece-muted { font-size: 9px; line-height: 1.35; margin-bottom: 3px; }
  .piece-main { flex-direction: row; align-items: baseline; gap: 2px; font-size: 10px; padding-bottom: 3px; white-space: nowrap; }
  .piece-main strong { font-size: 12px; line-height: 1.35; }
  .piece-subs { font-size: 10px; line-height: 1.25; gap: 2px 1px; margin: 4px 0; }
  .stat-full { display: none; }
  .stat-short { display: inline; }
  .stat-unit { font-size: 8px; }
  .piece-actions { flex-direction: column; gap: 0; padding-top: 2px; }
  .piece-icon-actions { width: 100%; }
  .piece-actions .piece-icon-button { flex: 1; min-width: 0; width: auto; height: 30px; }
  .piece-icon-button svg { width: 15px; height: 15px; }
  .inventory-empty { padding: 24px 10px; }
}
@media (max-width: 360px) {
  .piece-main { font-size: 9px; gap: 1px; }
  .piece-main strong { font-size: 11px; }
}
</style>

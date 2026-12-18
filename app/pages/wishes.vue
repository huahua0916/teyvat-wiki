<script setup lang="ts">
import { exportWishes, mergeWishes, parseWishFile, WishError, WISH_FILE_LIMIT, type WishShelf, type WishLibrary, type WishChange } from '~/domain/wishes';
import { exampleWishes } from '~/domain/wish-example';
import { wishShelf } from '~/services/wish-library';
import type { SyncResult } from '~/domain/wish-sync';

useSeoMeta({ title: '抽卡分析 · 月海亭', robots: 'noindex, nofollow' });
const base = useRuntimeConfig().app.baseURL;
const { user, ready } = useAccount();
const { open } = useAccountEntry();
const cloud = ref(false);
const scanHost = ref<string>();
const owner = computed(() => cloud.value ? user.value?.id ?? '' : '');
const busy = ref(true);
const available = ref(false);
const shelf = shallowRef<WishShelf>({ library: [], revision: '' });
const uid = ref('');
const active = computed(() => shelf.value.library.find(a => a.uid === uid.value) ?? shelf.value.library[0]);
const message = ref('');
const error = ref('');
const demo = ref(false);
const sample = exampleWishes();
const expanded = ref(false);
const fileInput = ref<HTMLInputElement>();
const dragging = ref(false);
const pasted = ref('');
const pending = shallowRef<{ records: WishLibrary; preview: { uid: string; added: number; duplicates: number }[] }>();
const dialog = ref<'paste' | 'preview' | 'remove' | 'scan'>();
const preview = computed(() => pending.value?.preview ?? []);
const chosen = ref<string[]>([]);
const selectedRows = computed(() => preview.value.filter(a => chosen.value.includes(a.uid)));
const added = computed(() => selectedRows.value.reduce((n, a) => n + a.added, 0));
const destination = computed(() => owner.value ? '月海亭账号 · ' + user.value?.displayName : '当前浏览器');
let generation = 0;

function close() {
  dialog.value = undefined;
  pending.value = undefined;
  chosen.value = [];
  pasted.value = '';
  error.value = '';
}
function showError(e: unknown) {
  error.value = e instanceof WishError ? e.message : '操作未完成，请检查备份文件或浏览器存储设置。';
}
async function load() {
  const token = ++generation;
  close();
  message.value = '';
  available.value = false;
  busy.value = true;
  expanded.value = false;
  demo.value = false;
  shelf.value = { revision: '', library: [] };
  try {
    const result = await wishShelf(owner.value);
    if (token !== generation) return;
    shelf.value = result;
    uid.value = active.value?.uid ?? '';
    demo.value = !active.value;
    available.value = true;
  } catch (e) {
    if (token === generation) showError(e);
  } finally {
    if (token === generation) busy.value = false;
  }
}
onMounted(load);
onMounted(async () => {
  // Static hosting has no device authorization service. This check never starts an authorization.
  if (location.hostname.endsWith('.github.io')) { scanHost.value = ''; return; }
  try {
    const info = await $fetch<SyncResult>(base + 'api/wish-sync', { cache: 'no-store', retry: 0, timeout: 5000 });
    scanHost.value = info?.state === 'ready' ? info.host : '';
  } catch (e) {
    if ((e as { status?: number }).status === 404) scanHost.value = '';
  }
});
watch(owner, () => {
  if (!user.value) cloud.value = false;
  uid.value = '';
  void load();
}, { flush: 'sync' });

async function inspect(source: string | File | WishLibrary) {
  if (busy.value || !available.value) return;
  const token = generation;
  busy.value = true;
  message.value = error.value = '';
  try {
    if (source instanceof File && source.size > WISH_FILE_LIMIT)
      throw new WishError('文件超过 12 MB，请分批导入。');
    const raw = source instanceof File ? await source.text() : source;
    if (token !== generation) return;
    const library = typeof raw === 'string' ? parseWishFile(raw) : raw;
    const { changes } = mergeWishes(shelf.value.library, library);
    pending.value = { records: library, preview: Array.from(changes, ([uid, counts]) => ({ uid, ...counts })) };
    chosen.value = Array.from(changes.keys());
    pasted.value = '';
    dialog.value = 'preview';
  } catch (e) {
    if (token === generation) showError(e);
  } finally {
    if (token === generation) busy.value = false;
  }
}
function importSelected() {
  if (!pending.value || !added.value) return;
  void save({ add: pending.value.records.filter(a => chosen.value.includes(a.uid)) });
}
function openBackup() {
  close();
  fileInput.value?.click();
}
function pickFile(files?: FileList | null) {
  dragging.value = false;
  if (!files?.length || busy.value) return;
  if (files.length !== 1) { error.value = '请一次选择一个 JSON 文件。'; return; }
  void inspect(files[0]!);
  if (fileInput.value) fileInput.value.value = '';
}
async function save(change: WishChange) {
  if (busy.value || !available.value) return;
  const token = generation;
  const count = added.value;
  const target = selectedRows.value.find(item => item.added)?.uid;
  const changedUids = selectedRows.value.filter(item => item.added).length;
  const skipped = selectedRows.value.reduce((sum, item) => sum + item.duplicates, 0);
  busy.value = true;
  error.value = '';
  try {
    const result = await wishShelf(owner.value, shelf.value.revision, change);
    if (token !== generation) return;
    close();
    uid.value = target ?? '';
    shelf.value = result;
    uid.value = active.value?.uid ?? '';
    expanded.value = demo.value = false;
    message.value = 'add' in change
      ? (changedUids > 1 ? changedUids + ' 个 UID 共新增 ' : '已新增 ') + count + ' 抽'
        + (skipped ? '，跳过 ' + skipped + ' 条重复记录。' : '。')
      : '已删除所选 UID 的记录。';
  } catch (e) {
    if (token === generation) showError(e);
  } finally {
    if (token === generation) busy.value = false;
  }
}
function backup() {
  if (!active.value) return;
  const blob = new Blob([JSON.stringify(exportWishes([active.value]))], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = '月海亭-祈愿-' + active.value.uid + '.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
</script>

<template>
  <div class="has-quick-nav tool-page wishes-page">
    <DetailQuickNav section="history" title="抽卡分析" />
    <div class="wish-content">
      <header class="wish-head">
        <div>
          <h1>抽卡分析</h1>
          <p>按卡池回顾五星历程，查看垫抽和出金间隔。</p>
        </div>
        <div class="storage" role="group" aria-label="保存位置">
          <button :aria-pressed="!cloud" :disabled="busy" @click="cloud = false">本机</button>
          <button v-if="user" :aria-pressed="cloud" :disabled="busy" @click="cloud = true">账号</button>
          <button v-else :disabled="!ready" @click="open('login')">登录月海亭</button>
        </div>
      </header>

      <p v-if="!dialog && error" role="alert" class="error">
        {{ error }} <button class="text-button" :disabled="busy" @click="load">重新载入</button>
      </p>
      <p v-else-if="message" role="status" class="notice">{{ message }}</p>
      <p v-if="busy && !available" class="loading" role="status">正在读取存档…</p>

      <template v-if="available">
        <div v-if="active" class="archive-tools">
          <select v-model="uid" aria-label="选择原神 UID" :disabled="busy" @change="message = ''">
            <option v-for="a in shelf.library" :key="a.uid" :value="a.uid">UID {{ a.uid }} · {{ a.list.length }} 抽</option>
          </select>
          <button class="primary" :aria-expanded="expanded" @click="expanded = !expanded">{{ expanded ? '收起导入' : '导入记录' }}</button>
          <button class="quiet" @click="backup">导出备份</button>
          <button class="text-button danger" :disabled="busy" @click="dialog = 'remove'">删除</button>
        </div>
        <section
          v-if="!active || expanded" class="import-area" :class="{ dragging }"
          @dragover.prevent="dragging = true" @dragleave.self="dragging = false" @drop.prevent="pickFile($event.dataTransfer?.files)"
        >
          <img :src="base + 'images/assets/UI_ItemIcon_223.png'" alt="" width="74" height="74" />
          <div class="import-copy">
            <h2>{{ dragging ? '松开以预览记录' : '导入祈愿记录' }}</h2>
            <p><template v-if="scanHost">国服可扫码，也可导入 </template><template v-else>支持 </template><a href="https://uigf.org/zh/standards/UIGF.html" target="_blank" rel="noopener noreferrer">UIGF</a> JSON 备份，可拖入文件。</p>
            <small>保存至{{ destination }}，确认后写入。</small>
          </div>
          <div class="import-actions">
            <input ref="fileInput" type="file" hidden accept=".json,application/json" @change="pickFile(fileInput?.files)" />
            <button class="quiet scan" :disabled="busy" :class="{ offline: scanHost === '' }" @click="error = ''; dialog = 'scan'">
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">
                <path d="M3 9V4a1 1 0 0 1 1-1h5M15 3h5a1 1 0 0 1 1 1v5M21 15v5a1 1 0 0 1-1 1h-5M9 21H4a1 1 0 0 1-1-1v-5M2 12h20" />
              </svg>米游社扫码<span v-if="scanHost === ''">未开通 · 查看说明</span>
            </button>
            <button class="primary" :disabled="busy" @click="fileInput?.click()">
              <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
                <path d="M10 13V2m-5 5 5-5 5 5M3 12v5h14v-5" />
              </svg>选择文件
            </button>
            <button class="quiet" :disabled="busy" @click="error = ''; dialog = 'paste'">粘贴 JSON</button>
          </div>
        </section>
        <div v-if="!active || expanded" class="import-help">
          <details>
            <summary>如何获取记录？</summary>
            <p>在已有祈愿记录的工具（如胡桃工具箱）中选择「祈愿记录 → 导出 → UIGF」，再将 JSON 文件导入这里。支持 v4.0–4.2 的原神记录及含记录 ID 的旧版简中备份，每次最多 12 MB。</p>
            <p>可同时导入多个 UID，自动跳过重复记录。这里只读取原神祈愿，不导入千星奇域或其他游戏的抽卡数据。请勿粘贴密码、验证码或祈愿链接。</p>
            <p>本机与账号存档分开保存。换设备前可导出备份，登录后切换到「账号」再导入。清除浏览器网站数据会删除本机存档。</p>
          </details>
          <button v-if="!active" class="text-button" :aria-expanded="demo" @click="demo = !demo">{{ demo ? '收起示例' : '查看示例报告 →' }}</button>
        </div>
        <section v-if="active || demo" class="analysis">
          <div class="analysis-heading">
            <h2>{{ active ? '祈愿总览' : '示例报告' }}</h2>
            <small v-if="active">{{ active.list[0]?.time.slice(0, 10) }} 至 {{ active.list.at(-1)?.time.slice(0, 10) }} · 共 {{ active.list.length }} 抽</small>
            <small v-else>虚构数据，不写入存档</small>
          </div>
          <WishReport :key="active?.uid ?? 'sample'" :archive="active ?? sample" />
        </section>
      </template>

      <LazyWishScanDialog v-if="dialog === 'scan'" :destination="destination" :current="active?.uid" :scan-host="scanHost"
        @close="close" @upload="openBackup" @preview="archive => { close(); inspect([archive]); }" />
      <CollectionDialog v-else-if="dialog" :title="dialog === 'paste' ? '粘贴祈愿记录' : dialog === 'remove' ? '删除祈愿记录' : '确认导入'" :busy="busy" @close="close">
        <template v-if="dialog === 'paste'">
          <p>请只粘贴 UIGF JSON 备份。不要粘贴账号凭据或祈愿链接。</p>
          <textarea v-model="pasted" rows="8" aria-label="UIGF JSON 记录" placeholder="在此粘贴 JSON 内容" spellcheck="false" autocomplete="off" />
        </template>
        <template v-else-if="dialog === 'preview'">
          <p>导入到{{ destination }}。{{ cloud ? '确认后将上传所选 UID、时区和祈愿明细，供此账号跨设备查看。' : '确认后仅保存在本机，不会同步到月海亭账号。' }}</p>
          <ul class="preview-list">
            <li v-for="row in preview" :key="row.uid">
              <label><input v-if="preview.length > 1" v-model="chosen" type="checkbox" :value="row.uid" :disabled="busy" /><strong>UID {{ row.uid }}</strong></label>
              <span>新增 {{ row.added }} 抽 · 重复 {{ row.duplicates }} 抽</span>
            </li>
          </ul>
          <p v-if="!selectedRows.length">请选择要导入的 UID。</p>
          <p v-else-if="!added">这些记录已全部导入，无需重复保存。</p>
        </template>
        <p v-else>将从{{ destination }}删除 UID {{ active?.uid }} 的全部 {{ active?.list.length }} 条记录。删除后无法撤销，建议先导出备份。</p>
        <p v-if="error" class="error" role="alert">{{ error }}</p>
        <template #footer>
          <button class="quiet" :disabled="busy" @click="close">取消</button>
          <button v-if="dialog === 'paste'" class="primary" :disabled="busy || !pasted.trim()" @click="inspect(pasted)">预览记录</button>
          <button v-else-if="dialog === 'preview' && pending" class="primary" :disabled="busy || !added" @click="importSelected">{{ busy ? '保存中…' : '确认导入 ' + added + ' 抽' }}</button>
          <button v-else-if="active" class="primary delete" :disabled="busy" @click="save({ remove: active.uid })">确认删除</button>
        </template>
      </CollectionDialog>
    </div>
  </div>
</template>

<style scoped>
.wish-content {
  max-width: 1000px;
  margin: 30px auto 64px;
  color: var(--ink);
  font-size: 14px;
}
.wish-head, .analysis-heading, .import-help, .archive-tools, .import-actions, .storage, .preview-list li {
  display: flex;
  align-items: center;
  gap: 10px;
}
.wish-head, .analysis-heading, .import-help, .preview-list li { justify-content: space-between; }
.wish-head { margin-bottom: 22px; }
h1 { font-size: 32px; letter-spacing: .06em; }
h2 { font-size: 21px; }
p { line-height: 1.8; font-size: 14px; color: #566b60; margin-top: 5px; }
small { font-size: 12px; color: #617369; }
.storage {
  border: 1px solid #d4e0d8;
  border-radius: 10px;
  padding: 3px;
  background: #edf2ed;
  flex-shrink: 0;
  gap: 2px;
}
.storage button { border-radius: 7px; padding: 8px 14px; background: transparent; color: #52695e; font-size: 13px; }
.storage [aria-pressed=true] { background: white; color: #365f55; box-shadow: 0 1px 3px #22382915; font-weight: 600; }
button:disabled { opacity: .6; }
button, select { touch-action: manipulation; }
.primary, .quiet, select {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 42px;
  gap: 7px;
  border-radius: 8px;
  border: 1px solid #cfded4;
  padding: 9px 16px;
  font-size: 14px;
  background: #fff;
  color: #385e53;
}
.primary { background: #396856; border-color: transparent; color: white; font-weight: 600; }
.primary:hover:not(:disabled) { background: #285442; }
.quiet:hover:not(:disabled) { background: #eff6f0; }
.text-button { color: #366452; background: none; padding: 8px 0; white-space: nowrap; }
.text-button:hover, summary:hover { text-decoration: underline; }
.danger, .error { color: #94433a; }
.delete { background: #964d44; }
.delete:hover:not(:disabled) { background: #86382d; }
.error, .notice { padding: 9px 14px; margin: 0 0 14px; border-radius: 8px; background: #fbefea; overflow-wrap: anywhere; }
.notice { color: #386357; background: #e6f1e9; }
.loading { padding: 32px; text-align: center; }
.import-area {
  display: flex;
  align-items: center;
  gap: 20px;
  padding: 34px 26px;
  border: 1px solid #cfdfd9;
  border-radius: 14px;
  background: radial-gradient(ellipse at top left, #e6f1ef, transparent 70%), linear-gradient(120deg, #f8fcfa, #fffefa);
}
.dragging { outline: 2px dashed #497566; outline-offset: -6px; }
.dragging > * { pointer-events: none; }
.import-area img { flex: none; filter: drop-shadow(0 6px 8px #4755741f); }
.import-copy { flex: 1; }
.import-copy h2 { color: #2f534a; }
.import-copy p { font-size: 13px; margin: 4px 0; }
.import-copy a { text-decoration: underline; text-underline-offset: 3px; }
.scan.offline { background: transparent; border: 1px dashed #bbcfc4; }
.scan.offline span { color: #597269; font-size: 12px; }
.import-help { align-items: baseline; padding: 6px 2px 0; font-size: 13px; }
summary { cursor: pointer; color: #3a6255; padding: 10px 0; }
details p { font-size: 13px; }
.archive-tools { margin-bottom: 14px; flex-wrap: wrap; }
.archive-tools select { margin-right: auto; min-width: 230px; }
.archive-tools .text-button { padding: 10px; }
.analysis { margin-top: 20px; padding: 22px; border: 1px solid var(--line); border-radius: 14px; background: #fffefa; }
.analysis-heading { flex-wrap: wrap; }
.preview-list { list-style: none; padding: 0; margin: 12px 0 0; }
.preview-list li { padding: 12px 0; border-top: 1px solid var(--line); flex-wrap: wrap; }
.preview-list label { display: inline-flex; align-items: center; gap: 9px; }
.preview-list input { width: 18px; height: 18px; accent-color: #396856; }
textarea { display: block; width: 100%; margin-top: 12px; padding: 12px; border: 1px solid #ccdace; border-radius: 8px; resize: vertical; }
textarea + .error, .preview-list + .error { margin: 12px 0 0; }
@media (max-width: 950px) {
  .import-area { display: grid; grid-template-columns: auto 1fr; padding: 22px; gap: 15px; }
  .import-actions { grid-column: 1 / -1; }
  .import-actions > button { flex: 1; }
}
@media (max-width: 575px) {
  .import-actions { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  .import-actions .scan { grid-column: 1 / -1; }
}
@media (max-width: 760px) {
  .wish-content { margin-top: 16px; }
  .wish-head { gap: 8px; margin: 0 0 15px; }
  h1 { font-size: 23px; }
  h2 { font-size: 18px; }
  .wish-head p { display: none; }
  .storage button { padding: 8px 10px; }
  .import-area { padding: 22px 14px 15px; gap: 14px 10px; }
  .import-area img { width: 55px; height: 55px; }
  .import-area small { overflow-wrap: anywhere; }
  .import-copy p { font-size: 12px; line-height: 1.6; }
  .primary, .quiet { font-size: 13px; padding-inline: 11px; min-height: 44px; }
  .archive-tools { gap: 8px; }
  .archive-tools select { width: 100%; min-width: 0; font-size: 16px; }
  .archive-tools .danger { margin-left: auto; }
  .analysis { padding: 15px 12px; margin-top: 10px; }
  .analysis-heading { gap: 4px; }
  .import-help { flex-wrap: wrap; gap: 2px; }
  textarea { font-size: 16px; }
}
</style>

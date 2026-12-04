<script setup lang="ts">
import { characterCatalog, type CharacterInput } from '~/domain/my-characters';
import { showcaseWeapons, type CharacterShowcaseResult } from '~/domain/character-showcase';
import { readPublicShowcase, StaticShowcaseError } from '~/services/public-showcase';

const props = defineProps<{ initialUid?: string; existing: string[]; save: (items: CharacterInput[]) => Promise<void> }>();
const emit = defineEmits<{ close: [] }>();
const apiUrl = useRuntimeConfig().app.baseURL.replace(/\/$/, '') + '/api/showcase';
const images = new Map(characterCatalog.map(c => [c.id,c.image]));
const uid = ref(props.initialUid || '');
const result = shallowRef<CharacterShowcaseResult>();
const selected = ref<string[]>([]);
const loading = ref(false);
const saving = ref(false);
const error = ref('');
const offlineUid = ref('');
const pasted = ref('');
function showResult(data: CharacterShowcaseResult) {
  result.value = data;
  selected.value = data.members.filter(m => m.gear).map(m => m.id);
  error.value = '';
  pasted.value = '';
  offlineUid.value = '';
}
async function readPasted() {
  if (!pasted.value.trim() || loading.value) return;
  error.value = '';
  loading.value = true;
  try {
    if (pasted.value.length > 4_000_000) throw new Error('展柜数据过大，请检查粘贴的内容。');
    let raw;
    try { raw = JSON.parse(pasted.value); }
    catch { throw new Error('请复制公开展柜页面中的完整 JSON 数据。'); }
    if (String(raw?.uid) !== offlineUid.value) throw new Error('展柜数据的 UID 与输入不一致。');
    const { normalizeShowcase } = await import('~/domain/normalize-showcase');
    showResult(normalizeShowcase(raw,offlineUid.value));
  } catch (e) { error.value = (e as Error).message; }
  finally { loading.value = false; }
}
watch(uid, () => { offlineUid.value = ''; pasted.value = ''; error.value = ''; });
const available = computed(() => result.value?.members.filter(m => m.gear) ?? []);
let request: AbortController | undefined;
onBeforeUnmount(() => request?.abort());
async function lookup() {
  if (loading.value || saving.value) return;
  error.value = '';
  loading.value = true;
  const controller = new AbortController();
  request = controller;
  try {
    const data = await readPublicShowcase(apiUrl, uid.value.trim(), controller.signal);
    if (controller.signal.aborted) return;
    showResult(data);
  } catch (e) {
    if (controller.signal.aborted) return;
    if (e instanceof StaticShowcaseError) offlineUid.value = uid.value;
    else error.value = e instanceof TypeError ? '连接失败，请重试。' : (e as Error).message;
  } finally { loading.value = false; }
}
async function confirm() {
  if (saving.value || !selected.value.length) return;
  saving.value = true;
  error.value = '';
  try {
    const items = available.value.filter(m => selected.value.includes(m.id)).map(m => ({id:m.id, plans:[], showcase:m.gear!}));
    await props.save(items);
    emit('close');
  } catch (e) { error.value = (e as Error).message; }
  finally { saving.value = false; }
}
</script>

<template>
  <CollectionDialog title="UID 导入" class="character-uid-dialog" :busy="saving" @close="emit('close')">
    <form v-if="!result" id="character-uid-query" @submit.prevent="offlineUid ? readPasted() : lookup()">
      <label for="character-uid">游戏 UID</label>
      <input id="character-uid" v-model.trim="uid" type="text" inputmode="numeric" enterkeyhint="search" maxlength="10" placeholder="输入 9 或 10 位 UID" autocomplete="off" autofocus :readonly="loading">
      <template v-if="offlineUid">
        <p>静态版需要手动读取一次。打开公开展柜，复制页面里的完整数据，再粘贴到下面。</p>
        <a :href="'https://enka.network/api/uid/'+offlineUid" target="_blank" rel="noopener noreferrer" class="collection-link">打开公开展柜数据 ↗</a>
        <label for="showcase-json">展柜数据</label>
        <textarea id="showcase-json" v-model="pasted" rows="3" placeholder="粘贴 JSON 数据" spellcheck="false"/>
      </template>
      <p v-else>读取游戏内的角色展柜。请在游戏中开启「显示角色详情」。</p>
    </form>
    <template v-else>
      <div class="uid-heading"><strong>选择展柜角色</strong><button v-if="available.length" class="collection-link" :disabled="saving" @click="selected = selected.length === available.length ? [] : available.map(m => m.id)">{{selected.length === available.length ? '取消全选' : '全选'}}</button></div>
      <p class="uid-source">UID {{ result.uid }}</p>
      <div v-if="result.members.length" class="uid-members">
        <label v-for="member in result.members" :key="member.id" :class="{unavailable:!member.gear}">
          <input v-model="selected" type="checkbox" :value="member.id" :disabled="saving || !member.gear">
          <ArchiveImage v-if="images.get(member.id)" :src="images.get(member.id)!" alt=""/>
          <span><b>{{member.name}}</b> <small v-if="member.gear">Lv.{{member.gear.level}} · {{member.gear.con}} 命</small>
            <small class="gear">{{member.gear ? showcaseWeapons.get(member.gear.weaponId)?.name : member.issue}}</small>
          </span>
          <small v-if="member.gear && existing.includes(result.uid+':'+member.id)" class="owned">已收藏</small>
        </label>
      </div>
      <p v-if="!result.public">请在游戏展柜中放入角色，并开启「显示角色详情」后重新查询。</p>
      <p v-else-if="available.length">再次导入会更新所选角色的展柜配装，保留手动保存的方案。</p>
    </template>
    <p v-if="error" class="uid-error" role="alert">{{error}}</p>
    <template #footer>
      <button v-if="result" type="button" class="collection-button" :disabled="saving" @click="result=undefined;selected=[];error=''">更换 UID</button>
      <button v-if="!result" form="character-uid-query" type="submit" class="collection-button primary" :disabled="loading || (!!offlineUid && !pasted.trim())">{{offlineUid ? '读取展柜数据' : loading ? '正在查询…' : '查询公开展柜'}}</button>
      <button v-else-if="available.length" type="button" class="collection-button primary" :disabled="saving || !selected.length" @click="confirm">{{saving ? '正在导入…' : '确认导入 · '+selected.length+' 位'}}</button>
    </template>
  </CollectionDialog>
</template>

<style scoped>
.character-uid-dialog {max-width:430px}
.uid-heading,.uid-members label {display:flex;align-items:center;gap:9px}
.uid-heading {justify-content:space-between}
form label,.uid-heading strong {font-weight:600;font-size:14px}
#character-uid {display:block;box-sizing:border-box;width:100%;margin-top:7px;padding:10px 12px;border:1px solid var(--line);border-radius:7px;background:#fffef9;color:var(--ink);font:inherit;font-size:16px}
p,.uid-members small {font-size:12px;color:#596e5e}
p {margin:10px 0 0;line-height:1.5}
.uid-source {margin:2px 0 9px}
.uid-members {border:1px solid var(--line);border-radius:8px;background:#fffef9}
.uid-members label {min-height:53px;padding:4px 9px;cursor:pointer}
.uid-members label+label {border-top:1px solid var(--line)}
.uid-members img {width:36px;height:36px;object-fit:contain;background:#edf1e7;border-radius:6px}
.uid-members input {accent-color:var(--green);width:16px;height:16px}
.uid-members b {font-size:14px}.gear {display:block}.owned {margin-left:auto}.unavailable {opacity:.7}.uid-error {color:#993f38}
#showcase-json{box-sizing:border-box;width:100%;border:1px solid #d2decf;border-radius:6px;padding:8px;background:#fffef9;color:#26372a;font:12px/1.4 system-ui;resize:vertical}
</style>

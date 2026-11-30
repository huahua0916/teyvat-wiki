<script setup lang="ts">
import { artifactCatalog, statLabels, slots, mainStats, subStats, type ArtifactInput, type Stat } from '../domain/my-artifacts';
import { fullLevelMainValue, prepareFullLevelArtifact } from '../domain/artifact-entry';
import { sortedArtifactSets, artifactSetOption } from '~/utils/my-artifact-options';
const props = defineProps<{ initial?: ArtifactInput; mode?: 'new' | 'edit'; busy?: boolean; error?: string; fixedSlot?: number; context?: 'plan' }>();
const emit = defineEmits<{ close: []; save: [item: ArtifactInput] }>();
const dialog = ref<HTMLDialogElement>();
const draft = ref<ArtifactInput>(props.initial ? JSON.parse(JSON.stringify(props.initial)) : {
  id: crypto.randomUUID(), set: 'wanderer', slot: 0, rarity: 5, level: 20,
  main: { stat: 'hp', value: 4780 }, subs: [], note: '', locked: false,
});
const rows = ref(Array.from({ length: 4 }, (_, i) => ({
  stat: (draft.value.subs[i]?.stat ?? '') as Stat | '',
  value: (draft.value.subs[i]?.value ?? '') as number | '',
})));
const localError = ref('');
const setInfo = computed(() => artifactCatalog.find(set => set.id === draft.value.set)!);
const piece = computed(() => setInfo.value.pieces[draft.value.slot]);
const setOptions = sortedArtifactSets.filter(set => set.rarities.some(rarity => rarity >= 4) && (props.fixedSlot === undefined || set.slots.includes(props.fixedSlot))).map(artifactSetOption);
const slotOptions = computed(() => setInfo.value.slots.filter(slot => props.fixedSlot === undefined || slot === props.fixedSlot).map(slot => ({ value: slot, label: slots[slot]! })));
const rarityOptions = computed(() => [5, 4].filter(rarity => setInfo.value.rarities.includes(rarity))
  .map(rarity => ({ value: rarity, label: `${rarity} 星 · +${rarity === 5 ? 20 : 16} 满级` })));
const mainOptions = computed(() => mainStats[draft.value.slot]!.map(stat => ({ value: stat, label: statLabels[stat] })));
const mainValue = computed(() => fullLevelMainValue(draft.value.rarity, draft.value.slot, draft.value.main.stat));
const mainUnit = computed(() => statLabels[draft.value.main.stat].includes('%') ? '%' : '');
const normalizedInitial = computed(() => props.initial && (props.initial.level !== draft.value.level || props.initial.main.value !== mainValue.value));
function subOptions(index: number) {
  return [{ value: '' as Stat | '', label: '选择副词条' }, ...subStats
    .filter(stat => stat !== draft.value.main.stat && !rows.value.some((row, i) => i !== index && row.stat === stat))
    .map(stat => ({ value: stat as Stat | '', label: statLabels[stat] }))];
}
function adjustMain() {
  if (!mainStats[draft.value.slot]?.includes(draft.value.main.stat)) draft.value.main.stat = mainStats[draft.value.slot]![0]!;
  draft.value.level = draft.value.rarity === 5 ? 20 : 16;
  draft.value.main.value = fullLevelMainValue(draft.value.rarity, draft.value.slot, draft.value.main.stat);
  for (const row of rows.value) if (row.stat === draft.value.main.stat) { row.stat = ''; row.value = ''; }
}
function adjustSet() {
  if (!setOptions.some(set => set.value === draft.value.set)) draft.value.set = 'wanderer';
  if (!setInfo.value.slots.includes(draft.value.slot)) draft.value.slot = setInfo.value.slots[0]!;
  if (![4, 5].includes(draft.value.rarity) || !setInfo.value.rarities.includes(draft.value.rarity)) draft.value.rarity = Math.max(...setInfo.value.rarities);
  adjustMain();
}
adjustSet();
function submit() {
  try {
    localError.value = '';
    const subs = rows.value.map((row, i) => {
      if (!row.stat || typeof row.value !== 'number' || !Number.isFinite(row.value) || row.value <= 0)
        throw new Error(`请完整填写第 ${i + 1} 条副词条及其数值。`);
      return { stat: row.stat, value: row.value };
    });
    emit('save', prepareFullLevelArtifact({ ...draft.value, subs }));
  } catch (error) { localError.value = (error as Error).message; }
}
onMounted(() => dialog.value?.showModal());
onBeforeUnmount(() => dialog.value?.close());
</script>

<template>
  <dialog ref="dialog" class="artifact-editor" aria-labelledby="artifact-editor-title" @cancel.prevent="!busy && emit('close')" @click="event => event.target === dialog && !busy && emit('close')">
    <form @submit.prevent="submit">
      <header>
        <div><h2 id="artifact-editor-title">{{ context === 'plan' ? '配置' + slots[draft.slot] : mode === 'edit' ? '编辑圣遗物' : '新增圣遗物' }}</h2><p>四星 / 五星满级录入 · 主词条数值自动填写</p></div>
        <button type="button" class="close-button" :disabled="busy" aria-label="关闭圣遗物编辑" @click="emit('close')">×</button>
      </header>
      <div class="editor-body"><fieldset :disabled="busy">
        <div class="artifact-form-grid">
          <label class="full-width">套装<AppSelect v-model="draft.set" :options="setOptions" label="套装" :disabled="busy" @change="adjustSet" /></label>
          <label>部位<AppSelect v-model="draft.slot" :options="slotOptions" label="部位" :disabled="busy || fixedSlot !== undefined" @change="adjustMain" /></label>
          <label>星级<AppSelect v-model="draft.rarity" :options="rarityOptions" label="星级" :disabled="busy" @change="adjustMain" /></label>
        </div>
        <section class="main-stat-panel" aria-label="圣遗物与主词条">
          <div class="artifact-preview"><ArchiveImage :src="piece?.image || ''" :alt="piece?.name || setInfo.name" /><strong>{{ piece?.name || setInfo.name }}</strong><span>+{{ draft.level }}</span></div>
          <div class="artifact-main-row">
            <label><span class="field-caption">主词条</span><AppSelect v-if="mainOptions.length > 1" v-model="draft.main.stat" :options="mainOptions" label="主词条" :disabled="busy" @change="adjustMain" /><span v-else class="fixed-main">{{ statLabels[draft.main.stat] }}</span></label>
            <div class="main-value"><span>满级数值</span><output aria-label="主词条数值">{{ mainValue }}<small>{{ mainUnit }}</small></output></div>
          </div>
        </section>
        <div class="artifact-sub-heading"><h3>副词条</h3><span>填写游戏内数值</span></div>
        <div class="artifact-sub-table">
          <div v-for="(row, i) in rows" :key="i" class="artifact-sub-row">
            <AppSelect v-model="row.stat" :options="subOptions(i)" :label="`副词条 ${i + 1}`" :disabled="busy" @change="row.value = ''" />
            <div class="sub-value"><input v-model.number="row.value" :aria-label="`副词条 ${i + 1} 数值`" type="number" inputmode="decimal" min="0.01" max="100000" step="any" :disabled="!row.stat" placeholder="输入数值" required /><span v-if="row.stat && statLabels[row.stat].includes('%')" aria-hidden="true">%</span></div>
          </div>
        </div>
        <p v-if="normalizedInitial" class="artifact-note">主词条将按所选星级的满级数值保存。</p>
        <details v-if="context !== 'plan'" class="optional-fields" :open="!!initial?.note || !!initial?.locked">
          <summary><span>备注与锁定</span><small>选填</small><svg viewBox="0 0 16 16" aria-hidden="true"><path d="m4 6 4 4 4-4"/></svg></summary>
          <div><label>备注<input v-model="draft.note" maxlength="120" placeholder="例如：甘雨融化套" /></label><label class="artifact-lock"><input v-model="draft.locked" type="checkbox" />锁定，防止误删</label></div>
        </details>
        <p v-else class="artifact-note">仅修改本方案中的属性副本。</p>
      </fieldset></div>
      <p v-if="localError || error" class="artifact-error" role="alert">{{ localError || error }}</p>
      <footer><button type="button" :disabled="busy" @click="emit('close')">取消</button><button class="artifact-primary" type="submit" :disabled="busy">{{ busy ? '保存中…' : context === 'plan' ? '应用到方案' : '保存圣遗物' }}</button></footer>
    </form>
  </dialog>
</template>

<style scoped>
.artifact-editor { box-sizing:border-box; width:min(480px,calc(100vw - 24px)); max-width:calc(100% - 24px); max-height:92dvh; border:1px solid #dce3d3; border-radius:16px; padding:22px; color:var(--ink); background:#fcfcf7; overflow:hidden; }
.artifact-editor form { display:flex; flex-direction:column; max-height:calc(92dvh - 46px); }
.editor-body { min-height:0; overflow-y:auto; padding:2px; }
.artifact-editor header,.artifact-editor footer,.artifact-error { flex-shrink:0; }
.artifact-editor::backdrop { background:#233b3266; backdrop-filter:blur(3px); }
header,footer,.artifact-sub-heading { display:flex; justify-content:space-between; align-items:center; gap:12px; }
header { align-items:flex-start; margin-bottom:20px; }
h2 { font-size:23px; margin:0; }
header p { font-size:11px; color:#87947c; margin:7px 0 0; line-height:1.6; }
fieldset { border:0; padding:0; margin:0; min-width:0; }
label { min-width:0; display:flex; flex-direction:column; gap:7px; font-size:12px; color:#667b5a; }
input { width:100%; min-width:0; box-sizing:border-box; min-height:42px; border:1px solid #d6dfcd; border-radius:8px; padding:8px 12px; background:#fcfdf9; color:var(--ink); font:inherit; }
input:focus-visible,summary:focus-visible { outline:2px solid #78977d; outline-offset:1px; }
input:disabled { color:#9da694; }
.artifact-form-grid { display:grid; grid-template-columns:1fr 1fr; gap:12px; }
.full-width { grid-column:1/-1; }
.main-stat-panel { margin-top:18px; padding:10px 12px 12px; background:#eff3e9; border-radius:10px; }
.artifact-preview { display:flex; gap:8px; align-items:center; margin-bottom:8px; }
.artifact-preview :deep(img) { width:32px; height:32px; object-fit:contain; }
.artifact-preview strong { font-size:12px; font-weight:500; }
.artifact-preview>span { margin-left:auto; font-size:11px; color:#8b967c; }
.artifact-main-row { display:grid; grid-template-columns:minmax(0,1fr) auto; align-items:end; gap:16px; }
.field-caption,.main-value>span { font-size:10px; color:#81916f; }
.fixed-main { display:flex; align-items:center; min-height:38px; font-size:14px; color:#385545; }
.artifact-main-row :deep(.app-select-trigger) { min-height:38px; background:#f9fbf5; }
.main-value { display:flex; flex-direction:column; align-items:flex-end; gap:7px; min-width:76px; }
.main-value output { display:flex; align-items:center; min-height:38px; font-size:24px; color:var(--green); font-variant-numeric:tabular-nums; }
.main-value output small { font-size:13px; margin-left:2px; }
.artifact-sub-heading { margin:20px 0 9px; }
.artifact-sub-heading h3 { margin:0; font:inherit; font-size:13px; font-weight:600; }
.artifact-sub-heading>span { font-size:10px; color:#89977c; }
.artifact-sub-table { border:1px solid #dce3d3; border-radius:9px; padding:0 10px; background:#fffefb; }
.artifact-sub-row { display:grid; grid-template-columns:minmax(0,1.3fr) minmax(0,1fr); align-items:center; gap:12px; padding:5px 0; }
.artifact-sub-row+.artifact-sub-row { border-top:1px solid #edf0e6; }
.artifact-sub-row :deep(.app-select-trigger) { min-height:42px; border-color:transparent; background:transparent; padding:8px 2px; box-shadow:none; }
.sub-value { position:relative; min-width:0; border-left:1px solid #e5eadf; }
.sub-value input { min-height:38px; padding:8px 22px 8px 8px; border:1px solid transparent; background:transparent; font-size:14px; text-align:right; font-variant-numeric:tabular-nums; appearance:textfield; -moz-appearance:textfield; }
.sub-value input::placeholder { color:#a5ad9e; font-size:12px; }
.sub-value input:disabled { background:transparent; }
.sub-value input::-webkit-inner-spin-button,.sub-value input::-webkit-outer-spin-button { -webkit-appearance:none; margin:0; }
.sub-value>span { position:absolute; right:4px; top:50%; transform:translateY(-50%); font-size:11px; color:#81916f; pointer-events:none; }
button { font:inherit; font-size:12px; border:1px solid #d6dfcd; border-radius:8px; padding:9px 14px; background:transparent; color:var(--green); cursor:pointer; }
button:disabled { opacity:.5; cursor:wait; }
.close-button { width:32px; height:32px; padding:0; border:0; font-size:22px; }
.optional-fields { margin-top:14px; }
.optional-fields summary { display:flex; align-items:center; gap:8px; min-height:36px; list-style:none; font-size:11px; color:#77896a; cursor:pointer; }
.optional-fields summary::-webkit-details-marker { display:none; }
.optional-fields summary small { font-size:10px; color:#a0aa97; }
.optional-fields summary svg { width:14px; height:14px; margin-left:auto; stroke:currentColor; stroke-width:1.4; fill:none; }
.optional-fields[open] summary svg { transform:rotate(180deg); }
.optional-fields>div { padding:8px 0 4px; }
.artifact-note { font-size:10px; line-height:1.7; color:#87947c; margin:10px 0; }
.artifact-lock { flex-direction:row; align-items:center; gap:8px; margin:12px 0 0; font-size:11px; }
.artifact-lock input { width:16px; min-height:16px; }
.artifact-error { color:#a13f32; font-size:12px; line-height:1.7; }
footer { justify-content:flex-end; margin-top:12px; padding-top:14px; border-top:1px solid #e4e9dd; }
.artifact-primary { background:var(--green); color:#fff; border-color:var(--green); }
.artifact-primary:hover:not(:disabled) { background:#2c503e; color:#fff; }
@media(max-width:600px) {
  .artifact-editor { padding:18px 16px; }
  .artifact-editor form { max-height:calc(92dvh - 38px); }
  input:not([type="checkbox"]) { min-height:44px; font-size:16px; }
  .artifact-sub-row { gap:8px; }
}
</style>

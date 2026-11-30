<script setup lang="ts">
import { artifactCatalog, slots, statLabels, mainStats, validateArtifact, type ArtifactInput, type OwnedArtifact } from '../domain/my-artifacts';
import { fullLevelMainValue } from '../domain/artifact-entry';
import { validatePlan, type CharacterPlan } from '../domain/my-characters';
const props = defineProps<{ characterName: string; initial?: CharacterPlan; busy?: boolean; error?: string }>();
const emit = defineEmits<{ close: []; save: [plan: CharacterPlan]; clearError: [] }>();
const id = props.initial?.id || crypto.randomUUID();
const name = ref(props.initial?.name || '');
const pieces = ref<(ArtifactInput | null)[]>(props.initial ? props.initial.artifacts.map(validateArtifact) : Array(5).fill(null));
const pickerSlot = ref<number>();
const editSlot = ref<number>();
const editDraft = ref<ArtifactInput>();
const localError = ref('');
const submitted = ref(false);
const form = ref<HTMLElement>();
const fieldId = useId();
const nameError = computed(() => submitted.value && (!name.value.trim() || name.value.trim().length > 30) ? '请填写 1–30 字的方案名称。' : props.error?.includes('方案名称') ? props.error : '');
const pieceErrors = computed(() => {
  if (!submitted.value) return [];
  const used = new Set<string>();
  return pieces.value.map((a, slot) => {
    if (!a) return `请选择${slots[slot]}，或手动录入。`;
    try {
      validateArtifact(a);
      if (a.slot !== slot) return `请选择${slots[slot]}部位的圣遗物。`;
      if (used.has(a.id)) return '这件圣遗物已用于其他部位，请重新选择。';
      used.add(a.id);
      return '';
    } catch (e) { return (e as Error).message; }
  });
});
async function focusError() {
  await nextTick();
  const invalid = form.value?.querySelector<HTMLElement>('[aria-invalid="true"]');
  const target = invalid?.matches('input') ? invalid : invalid?.querySelector<HTMLElement>('button');
  target?.focus({ preventScroll:true });
  invalid?.scrollIntoView({ block:'nearest', behavior:'instant' });
}
watch(name, () => { localError.value='';emit('clearError'); });
watch(() => props.error, value => { if (value?.includes('方案名称')) void focusError(); });
const discard = ref(false);
const initialState = JSON.stringify({name:name.value,pieces:pieces.value});
const dirty = computed(() => JSON.stringify({name:name.value,pieces:pieces.value}) !== initialState);
const info = (a:ArtifactInput) => artifactCatalog.find(s=>s.id===a.set)!;
function edit(slot:number) {
  editSlot.value=slot;
  const stat=mainStats[slot]![0]!;
  editDraft.value = pieces.value[slot] ? validateArtifact(pieces.value[slot]) : {id:crypto.randomUUID(),set:'wanderer',slot,rarity:5,level:20,main:{stat,value:fullLevelMainValue(5,slot,stat)},subs:[],note:'',locked:false};
}
function choose(a:OwnedArtifact) {
  if (a.slot !== pickerSlot.value) return;
  pieces.value[a.slot]=validateArtifact(a);pickerSlot.value=undefined;localError.value='';
}
function savePiece(a:ArtifactInput) {
  if (a.slot !== editSlot.value) return;
  pieces.value[a.slot]=validateArtifact(a);editDraft.value=undefined;editSlot.value=undefined;localError.value='';
}
function save() {
  submitted.value=true;localError.value='';
  if (nameError.value || pieceErrors.value.some(Boolean)) { void focusError();return; }
  try { emit('save',validatePlan({id,name:name.value,artifacts:pieces.value}));localError.value=''; }
  catch(e) {localError.value=(e as Error).message;}
}
function close() {if(dirty.value)discard.value=true;else emit('close');}
</script>
<template>
  <CollectionDialog :title="`${characterName} · ${initial ? '编辑配装' : '新建配装'}`" description="从仓库选用或手动录入，保存为独立副本，不改动仓库原件。" :busy="busy" @close="close">
    <div ref="form">
    <div class="plan-name-field"><label class="plan-name">方案名称<input v-model="name" :disabled="busy" :aria-invalid="!!nameError" :aria-describedby="nameError ? `${fieldId}-name-error` : undefined" maxlength="30" placeholder="例如：日常探索、融化重击" aria-label="方案名称"></label><p v-if="nameError" :id="`${fieldId}-name-error`" class="field-error" role="alert">{{nameError}}</p></div>
    <p v-if="localError || (error && !nameError)" class="collection-error" role="alert">{{ localError || error }}</p>
    <div class="plan-pieces">
      <article v-for="(a,slot) in pieces" :key="slot" :aria-label="slots[slot]" :aria-invalid="!!pieceErrors[slot]" :aria-describedby="pieceErrors[slot] ? `${fieldId}-piece-${slot}` : undefined">
        <div class="piece-identity"><h3>{{ slots[slot] }}</h3><ArchiveImage v-if="a" :src="info(a).pieces[slot]?.image || ''" :alt="info(a).pieces[slot]?.name || slots[slot]!"/><span v-else aria-hidden="true">＋</span></div>
        <div v-if="a" class="piece-details"><b :title="info(a).pieces[slot]?.name">{{ info(a).pieces[slot]?.name }}</b><small :title="info(a).name">{{ info(a).name }} · +{{ a.level }}</small><p class="piece-main">{{ statLabels[a.main.stat].replace(' %','') }} <strong>{{ a.main.value }}{{ statLabels[a.main.stat].includes('%')?'%':'' }}</strong></p><dl><div v-for="s in a.subs" :key="s.stat"><dt>{{ statLabels[s.stat].replace(' %','') }}</dt><dd>{{ s.value }}{{statLabels[s.stat].includes('%')?'%':''}}</dd></div></dl></div>
        <div v-else class="empty-piece">尚未选择圣遗物</div>
        <div class="piece-controls"><button class="collection-button" :disabled="busy" @click="pickerSlot=slot">{{ a?'更换':'从仓库选' }}</button><button class="collection-link" :disabled="busy" @click="edit(slot)">{{ a?'编辑词条':'手动录入' }}</button></div>
        <p v-if="pieceErrors[slot]" :id="`${fieldId}-piece-${slot}`" class="field-error piece-error" role="alert">{{pieceErrors[slot]}}</p>
      </article>
    </div>
    <p class="plan-progress">已配置 {{ pieces.filter(Boolean).length }} / 5 个部位 · 可混搭不同圣遗物套装</p>
    </div>
    <template #footer><button class="collection-button" :disabled="busy" @click="close">取消</button><button class="collection-button primary" :disabled="busy" @click="save">{{ busy?'正在保存…':'保存方案' }}</button></template>
  </CollectionDialog>
  <MyArtifactPicker v-if="pickerSlot!==undefined" :slot="pickerSlot" @select="choose" @close="pickerSlot=undefined" />
  <MyArtifactEditor context="plan" v-if="editDraft" :initial="editDraft" :fixed-slot="editSlot" :mode="pieces[editSlot!] ? 'edit':'new'" @save="savePiece" @close="editDraft=undefined;editSlot=undefined" />
  <CollectionDialog v-if="discard" title="放弃尚未保存的修改？" @close="discard=false"><p>已保存的方案和仓库原件不会改变。</p><template #footer><button class="collection-button" autofocus @click="discard=false">继续编辑</button><button class="collection-button danger" @click="emit('close')">放弃修改</button></template></CollectionDialog>
</template>
<style scoped>
.plan-name-field{margin-bottom:10px}.plan-name{display:flex;align-items:center;gap:10px;font-size:12px}.plan-name input{flex:1;min-width:0;border:1px solid #d6dfcc;border-radius:7px;padding:9px 10px;background:#fff;color:var(--ink)}
.plan-name input[aria-invalid="true"],.plan-pieces article[aria-invalid="true"]{border-color:#c16c59}.field-error{font-size:11px;line-height:1.4;color:#b24835;margin:5px 0 0}.plan-name-field>.field-error{margin-left:58px}
.plan-pieces{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px}.plan-pieces article{min-width:0;padding:9px 8px;border:1px solid #dce3d3;border-radius:9px;background:#fffef9;display:flex;flex-direction:column}
.piece-identity{display:flex;align-items:center;justify-content:space-between;gap:4px}.piece-identity h3{font-size:11px;font-family:inherit;color:#839272;margin:0;white-space:nowrap}.piece-identity :deep(img){height:42px;width:42px;object-fit:contain}.piece-identity>span{font-size:28px;color:#a5b197}.piece-details{min-width:0}.piece-details b{display:block;font-size:12px;line-height:1.5;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.piece-details small{display:block;font-size:10px;line-height:1.5;color:#879478;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.piece-main{font-size:11px;line-height:1.5;margin:3px 0;color:var(--green)}.piece-main strong{white-space:nowrap}.plan-pieces dl{margin:0 0 5px;font-size:10px;line-height:1.6}.plan-pieces dl div{display:flex;justify-content:space-between;gap:3px}.plan-pieces dt{white-space:nowrap}.plan-pieces dd{margin:0;white-space:nowrap}.piece-controls{margin-top:auto;display:grid;gap:2px}.piece-controls button{font-size:11px;padding:6px 2px;min-height:34px;white-space:nowrap}.empty-piece{flex:1;min-height:100px;display:flex;align-items:center;justify-content:center;color:#9fac91;font-size:11px}.plan-progress{font-size:10px;color:#839272;margin:8px 0 0}
@media(max-width:650px){.plan-pieces{grid-template-columns:1fr;gap:6px}.plan-pieces article{display:grid;grid-template-columns:44px minmax(0,1fr) 60px;align-items:center;gap:4px 8px;padding:7px 8px}.piece-identity{flex-direction:column;justify-content:center;gap:3px}.piece-identity :deep(img){width:40px;height:40px}.piece-details b{font-size:11px}.piece-details dl{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));column-gap:8px;margin:0;font-size:10px;line-height:1.6}.piece-details dt{overflow:hidden;text-overflow:ellipsis}.piece-main{margin:2px 0}.piece-controls{margin:0;gap:4px}.piece-controls button{min-height:36px;font-size:10px}.empty-piece{min-height:90px;justify-content:flex-start}.piece-error{grid-column:2 / -1;margin-top:0}.plan-name-field{margin-bottom:8px}}
@media(max-width:360px){.plan-pieces article{grid-template-columns:36px minmax(0,1fr) 52px;gap:4px 5px;padding:6px}.piece-identity h3{font-size:10px}.piece-identity :deep(img){width:34px;height:34px}.piece-details dl{column-gap:5px}.piece-details dl dt{max-width:3em}}
</style>

<script setup lang="ts">
import { GANYU_ID, PLAN_LIMIT, calculatorToPlan, planToCalculator, validateCharacter, type CharacterPlan, type OwnedCharacter } from '../domain/my-characters';
import type { Artifact } from '../calculator/engine';
const props = defineProps<{ artifacts: Artifact[]; ready: boolean; preserveGrade?: boolean }>();
const emit = defineEmits<{ apply: [artifacts: Artifact[], name:string] }>();
const store = useMyCharacters();
const route = useRoute();
const router = useRouter();
const record = computed(()=>store.items.value.find(c=>c.id===GANYU_ID));
const selected = ref('');
const selectedPlan = computed(()=>record.value?.plans.find(p=>p.id===selected.value));
const options = computed(()=>[{value:'',label:'选择甘雨的配装方案'},...(record.value?.plans||[]).map(p=>({value:p.id,label:p.name}))]);
const error = ref('');
const notice = ref('');
const saveDialog = ref<{record?:OwnedCharacter;plan:CharacterPlan;replace:boolean;owner:string}>();
const name = ref('');
const pendingLoad = ref<CharacterPlan>();
let handledQuery = '';
watch(store.owner,()=>{selected.value='';saveDialog.value=undefined;pendingLoad.value=undefined;error.value='';notice.value='';handledQuery='';});
function apply(plan:CharacterPlan) {
  try {emit('apply',planToCalculator(GANYU_ID,plan,props.preserveGrade),plan.name);selected.value=plan.id;pendingLoad.value=undefined;notice.value=`已载入「${plan.name}」的五件圣遗物；临时修改不会覆盖原方案。`;error.value='';}
  catch(e){error.value=(e as Error).message;}
}
watch([()=>props.ready,store.ready,()=>route.fullPath],()=>{
  if(!props.ready || !store.ready.value || typeof route.query.plan!=='string')return;
  const key=`${route.query.owner}:${route.query.character}:${route.query.plan}`;
  if(handledQuery===key)return;handledQuery=key;
  if(route.query.owner!==store.owner.value){error.value='账号与该方案不一致，请回到我的角色，在当前账号下重新选择。';return;}
  if(route.query.character!==GANYU_ID){error.value='该角色暂未接入伤害计算，请在我的角色中管理配装。';return;}
  const plan=record.value?.plans.find(p=>p.id===route.query.plan);
  if(plan)apply(plan);else error.value='该配装方案已删除或不可用，请重新选择。';
  const {plan:_,character:__,owner:___,...query}=route.query;
  void router.replace({path:route.path,query,hash:route.hash});
},{immediate:true,flush:'post'});
function openSave(replace:boolean) {
  error.value='';notice.value='';
  try {
    if(replace && !selectedPlan.value)throw new Error('请先选择要更新的配装方案。');
    if(!replace && (record.value?.plans.length||0)>=PLAN_LIMIT)throw new Error(`甘雨最多保存 ${PLAN_LIMIT} 套配装，请先整理。`);
    const plan=calculatorToPlan(replace?selectedPlan.value!.name:'新配装',props.artifacts,replace?selectedPlan.value!.id:crypto.randomUUID());
    saveDialog.value={record:record.value?JSON.parse(JSON.stringify(record.value)):undefined,plan,replace,owner:store.owner.value};name.value=replace?plan.name:'';
  }catch(e){error.value=(e as Error).message;}
}
async function save() {
  const target=saveDialog.value;if(!target)return;error.value='';
  try {
    if(target.owner!==store.owner.value)throw new Error('账号已切换，请重新保存。');
    const plan={...target.plan,name:name.value};
    const plans=target.record?(target.replace?target.record.plans.map(p=>p.id===plan.id?plan:p):[...target.record.plans,plan]):[plan];
    const input=validateCharacter({...target.record,id:GANYU_ID,plans});
    if(target.record)await store.update(input,target.record.version);
    else {const result=await store.add([input]);if(!result.added)throw new Error('甘雨已在其他页面添加，请重新保存，避免覆盖其他方案。');}
    selected.value=plan.id;saveDialog.value=undefined;notice.value='已保存到我的角色 · 甘雨。';
  }catch(e){error.value=(e as Error).message;}
}
</script>
<template>
  <section class="character-bridge" aria-label="我的角色配装">
    <div class="bridge-heading"><div><b>我的角色 · 甘雨配装</b><small>{{store.owner.value==='guest'?'保存在当前浏览器':'保存到当前账号'}}</small></div></div>
    <div class="bridge-controls"><AppSelect v-model="selected" label="我的角色配装方案" :options="options" :disabled="!store.ready.value || !ready || store.busy.value"/><button class="collection-button" :disabled="!selectedPlan || !ready || store.busy.value" @click="pendingLoad=selectedPlan">载入方案</button><button class="collection-button" :disabled="!store.ready.value || !ready || store.busy.value" @click="openSave(false)">保存为新方案</button><button v-if="selectedPlan" class="collection-link" :disabled="!ready || store.busy.value" @click="openSave(true)">更新所选方案</button></div>
    <p>只载入五件圣遗物，沿用当前角色等级、武器和战斗设置。</p>
    <p v-if="notice" role="status" class="bridge-notice">{{notice}}</p><p v-if="(error || store.error.value) && !saveDialog" role="alert" class="collection-error">{{error || store.error.value}} <button v-if="store.error.value" class="collection-link" @click="store.load">重试</button></p>
  </section>
  <CollectionDialog v-if="saveDialog" :title="saveDialog.replace?'更新甘雨配装方案':'保存到我的角色 · 甘雨'" :busy="store.busy.value" @close="saveDialog=undefined;error=''"><label class="bridge-name">方案名称<input v-model="name" autofocus maxlength="30" aria-label="保存方案名称" placeholder="例如：融化重击"></label><p>{{saveDialog.replace?'确认后将替换所选方案的五件圣遗物。':'将当前五件圣遗物保存为独立配装方案。'}}{{!record?'甘雨会自动加入我的角色。':''}}</p><p v-if="error" role="alert" class="collection-error">{{error}}</p><template #footer><button class="collection-button" :disabled="store.busy.value" @click="saveDialog=undefined;error=''">取消</button><button class="collection-button primary" :disabled="store.busy.value" @click="save">{{store.busy.value?'正在保存…':saveDialog.replace?'确认更新':'保存方案'}}</button></template></CollectionDialog>
  <CollectionDialog v-if="pendingLoad" :title="`载入「${pendingLoad.name}」？`" @close="pendingLoad=undefined"><p>将替换计算器当前编辑的五件圣遗物。需要保留当前搭配时，请先保存为新方案。</p><template #footer><button class="collection-button" autofocus @click="pendingLoad=undefined">取消</button><button class="collection-button primary" @click="apply(pendingLoad)">确认载入</button></template></CollectionDialog>
</template>
<style scoped>
.character-bridge{border:1px solid #d9e2ce;border-radius:9px;background:#f2f6ec;padding:12px 14px;margin-bottom:16px}.bridge-heading{display:flex;justify-content:space-between;align-items:center;gap:10px;font-size:12px}.bridge-heading b{font-size:13px}.bridge-heading small{display:inline-block;margin-left:8px;color:#859475;font-size:10px}.bridge-controls{display:flex;align-items:center;gap:8px;margin-top:10px;flex-wrap:wrap}.bridge-controls>:first-child{width:240px;max-width:100%}.character-bridge>p{font-size:11px;color:#859475;margin:8px 0 0;line-height:1.6}.character-bridge>.bridge-notice{color:var(--green)}.bridge-name{display:grid;gap:8px;font-size:12px}.bridge-name input{padding:10px;border:1px solid #d2dcc7;border-radius:6px;background:white;color:var(--ink)}@media(max-width:650px){.bridge-heading{align-items:flex-start}.bridge-heading small{display:block;margin:4px 0 0}.bridge-controls{gap:6px}.bridge-controls>:first-child{width:100%}.bridge-controls button{font-size:11px;padding:8px 10px}.character-bridge{padding:10px}}
</style>

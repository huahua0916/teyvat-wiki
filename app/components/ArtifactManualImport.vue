<script setup lang="ts">
import { artifactLevelCap, mainStats, slots, type ArtifactInput, type Stat } from '~/domain/my-artifacts';
import { artifactMainValue, flatStat, maxSubValue, planRolls, possibleUpgrades, renderedNumber, resolveRoll } from '~/domain/artifact-rolls';
import { artifactSets, formatAffix, secondaryStats, statOption } from '~/domain/artifact-warehouse';
import { artifactSetOption, sortedArtifactSets } from '~/utils/my-artifact-options';

const props = defineProps<{slot:number; busy:boolean; error:string}>();
const emit = defineEmits<{close:[]; save:[item:ArtifactInput]}>();
const setOptions = sortedArtifactSets
  .filter(s => s.rarities.includes(5) || s.rarities.includes(4))
  .map(artifactSetOption);
const choice = ref('blizzard');
const set = computed(() => artifactSets.get(choice.value)!);
const rank = computed(() => set.value.rarities.includes(5) ? 5 : 4);
const slot = ref(Math.max(0,props.slot));
const level = ref(20);
const cap = computed(() => artifactLevelCap(rank.value));
const levels = computed(() => Array.from({length:cap.value+1}, (_,i) => ({
  value:cap.value-i, label:'+'+(cap.value-i),
})));
const options = computed(() => {
  const preferred:Stat[] = ['cr','cd','healing','cryo','pyro','hydro','electro','anemo','geo','dendro','physical','atkPct','hpPct','defPct','em','er','hp','atk'];
  return preferred.filter(stat => mainStats[slot.value]!.includes(stat));
});
const main = ref<Stat>(options.value[0]!);
const affix = computed(() => ({stat:main.value,value:artifactMainValue(rank.value,level.value,main.value)}));
const statChoice = (value:Stat) => ({value,label:statOption(value)});
const mainOptions = computed(() => options.value.map(statChoice));
const subOptions = computed(() => [
  {value:'' as const, label:'选择副词条'},
  ...secondaryStats.filter(stat => stat !== main.value).map(statChoice),
]);
const rows = ref(Array.from({length:4}, () => ({stat:'' as Stat | '', text:''})));
const error = ref('');
const invalid = ref('');
const form = ref<HTMLFormElement>();
const id = crypto.randomUUID();
function editValue(i:number, event:Event) {
  const row = rows.value[i]!;
  const input = event.target as HTMLInputElement;
  if (row.stat && !flatStat(row.stat)) input.value = input.value.replace(/[％%]$/, '');
  row.text = input.value;
}
function clearError() {
  error.value = '';
  invalid.value = '';
}
function focusField(field:string) {
  const el = form.value?.querySelector<HTMLElement>('#'+field);
  (el?.querySelector('button') ?? el)?.focus();
}
function fail(field:string, reason:string) {
  error.value = reason;
  invalid.value = field;
  focusField(field);
}
watch([choice,level,main], clearError);
watch(choice, () => {
  if (!set.value.slots.includes(slot.value)) slot.value = set.value.slots[0]!;
});
watch(cap, (current,previous) => {
  level.value = level.value === previous ? current : Math.min(level.value,current);
});
watch(slot, () => {
  clearError();
  main.value = options.value[0]!;
});
watch(main, stat => {
  const conflict = rows.value.find(row => row.stat === stat);
  if (conflict) Object.assign(conflict,{stat:'',text:''});
});

function changeStat(i:number, stat:Stat | '') {
  clearError();
  const row = rows.value[i]!;
  if (stat === row.stat) return;
  const other = stat && rows.value.find(r => r.stat === stat);
  if (other) {
    const old = {...row};
    Object.assign(row,other);
    Object.assign(other,old);
  } else Object.assign(row,{stat,text:''});
  if (stat) nextTick(() => form.value?.querySelector<HTMLInputElement>('#sub-value-'+i)?.focus({preventScroll:true}));
}
function readRow(i:number) {
  const {stat,text} = rows.value[i]!;
  if (!stat) return;
  const field = 'sub-value-'+i;
  const clean = text.normalize('NFKC').trim().replace(/^(\d{1,3}),(\d{3})$/,'$1$2');
  const input = /^\d+(\.\d{1,2})?$/.test(clean) ? Number(clean) : NaN;
  if (!(input > 0)) return fail(field,'请填写有效的'+statOption(stat)+'数值');
  const match = resolveRoll(rank.value,level.value,stat,input);
  if (!match) {
    const value = maxSubValue(rank.value,level.value,stat);
    const reason = input > renderedNumber(stat,value) ? '最高 '+formatAffix({stat,value}) : '数值不符';
    return fail(field,'+'+level.value+' '+statOption(stat)+reason);
  }
  return match;
}
function advance(i:number, event:KeyboardEvent) {
  if (event.isComposing) return;
  clearError();
  if (!readRow(i)) return;
  const next = rows.value[i+1];
  if (next) focusField((next.stat ? 'sub-value-' : 'sub-type-')+(i+1));
  else (event.target as HTMLInputElement).blur();
}
function submit() {
  if (props.busy) return;
  clearError();
  const entries = [];
  for (const [i,row] of rows.value.entries()) {
    if (!row.stat) continue;
    const entry = readRow(i);
    if (!entry) return;
    entries.push(entry);
  }
  const sizes = [2,3,4].filter(n => possibleUpgrades(rank.value,level.value,n).length);
  if (!sizes.includes(entries.length)) {
    const empty = rows.value.findIndex(row => !row.stat);
    return fail(empty < 0 ? 'yr-subs' : 'sub-type-'+empty,'+'+level.value+' 需 '+sizes.join(' 或 ')+' 条副词条');
  }
  const plan = planRolls(rank.value,level.value,entries.map(row => row.counts));
  if (!plan.valid) {
    const count = plan.actual.size === 1 ? '已强化 '+[...plan.actual][0]+' 次' : '强化次数不符';
    return fail('yr-subs',count+'，需 '+plan.expected.join(' 或 ')+' 次');
  }
  const subs = entries.map(({affix},i) => ({...affix, upgrades:plan.upgrades[i]}));
  emit('save',{id, set:set.value.id, slot:slot.value, rarity:rank.value, level:level.value,
    main:affix.value, subs, note:'', locked:false});
}
</script>

<template>
  <ArtifactWarehouseDialog title="手动导入" icon="pen" :name="set.pieces[slot]?.name" :busy="busy" @close="emit('close')">
    <form id="yr-editor" ref="form" aria-label="手动导入圣遗物" novalidate @submit.prevent="submit" @change="clearError" @input="clearError">
      <div class="yr-edit-body" :inert="busy">
        <div class="yr-edit-head">
          <label>套装
            <AppSelect v-model="choice" :options="setOptions" label="套装" search-mode="off" fit-options/>
          </label>
          <label>强化等级
            <AppSelect id="yr-level" v-model="level" :options="levels" label="强化等级" search-mode="off" fit-options/>
          </label>
        </div>
        <div id="yr-pieces" role="group" aria-label="选择圣遗物部位">
          <button v-for="(name,i) in slots" :key="i" type="button" :aria-pressed="slot===i" :disabled="!set.slots.includes(i)" @click="slot=i">
            <span class="yr-icon"><ArchiveImage v-if="set.pieces[i]" :src="set.pieces[i]!.image" alt=""/></span>
            {{ name }}<svg aria-hidden="true"><use href="#yr-check"/></svg>
          </button>
        </div>
        <h2>主词条</h2>
        <div class="yr-edit-grid yr-main-line">
          <AppSelect id="yr-main-stat" v-model="main" label="主词条" :options="mainOptions"
            :disabled="mainOptions.length===1" search-mode="off" fit-options/>
          <output class="yr-number" id="yr-main-value" aria-label="主词条数值" aria-live="polite">{{ formatAffix(affix) }}</output>
        </div>
        <div class="yr-sub-head">
          <h2 id="yr-subs-title">副词条</h2>
          <span id="yr-sub-error" role="alert">{{ error || props.error }}</span>
        </div>
        <div id="yr-subs" role="group" aria-labelledby="yr-subs-title" :aria-invalid="invalid==='yr-subs'">
          <div v-for="(row,i) in rows" :key="i" class="yr-edit-grid">
            <AppSelect :id="'sub-type-'+i" :class="{'yr-empty':!row.stat}" :label="'副词条 '+(i+1)"
              :model-value="row.stat" :options="subOptions" search-mode="off" fit-options
              :aria-invalid="invalid==='sub-type-'+i" aria-describedby="yr-sub-error" @change="changeStat(i,$event)"/>
            <label class="yr-number">
              <input :id="'sub-value-'+i" :value="row.text" :disabled="!row.stat" type="text" placeholder="数值" maxlength="8"
                :inputmode="row.stat && !flatStat(row.stat) ? 'decimal' : 'numeric'" :enterkeyhint="i===3 ? 'done' : 'next'"
                :aria-label="'副词条 '+(i+1)+' 数值'" :aria-invalid="invalid==='sub-value-'+i" aria-describedby="yr-sub-error" autocomplete="off"
                @input="editValue(i,$event)"
                @keydown.enter.prevent="advance(i,$event)">
              <span v-if="row.stat && !flatStat(row.stat)">%</span>
            </label>
          </div>
        </div>
      </div>
      <div class="yr-submit">
        <button id="yr-cancel" type="button" :disabled="busy" @click="emit('close')">取消</button>
        <button class="yr-primary" :disabled="busy">{{ busy ? '保存中…' : '保存圣遗物' }}</button>
      </div>
    </form>
  </ArtifactWarehouseDialog>
</template>

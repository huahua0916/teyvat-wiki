<script setup lang="ts">
import type { Build, calculate } from '~/calculator/engine';
import type { CharacterSet } from '~/composables/useCharacterSets';
import { damageLink } from '~/utils/damage-route';
import { attackTabs, damageGroups, damageMetrics, formatDamage, relativeDamage,
  type AttackTab, type DamageMetric, type DamageSetup } from '~/calculator/ganyu/damage-report';
import { auras, buffValues, enemyLevels, enemyResistanceFields, equipmentBuffControls, fullBuffDamage,
  sharedBuffControls } from '~/calculator/ganyu/combat.js';
import { equipmentParty, partyElementTypes } from '~/calculator/equipment-party';
import { partyRequirementsFor } from '~/calculator/ganyu/talent-groups.js';

const props = defineProps<{ uid:string; items:(CharacterSet & {build?:Build})[] }>();
const setup = defineModel<DamageSetup>('setup', {required:true});
const display = defineModel<{tab:AttackTab;hit:string;metric:DamageMetric;base:string}>('display', {required:true});
const open = ref(false);
const enemy = computed(() => setup.value.enemy);
const party = computed(() => equipmentParty(setup.value));
const builds = computed(() => props.items.map(item => ({
  ...item.build!, sharedBuffs:setup.value.shared, equipmentBuffs:setup.value.equipment,
})));
const needs = computed(() => partyRequirementsFor(builds.value, setup.value));
const arrowHits = computed(() => setup.value.shared.arrowHits !== 0);
const columns = computed(() => builds.value.map((b,index) => {
  const result:ReturnType<typeof calculate> = fullBuffDamage(b, enemy.value, b, party.value, undefined);
  const groups = damageGroups(result, arrowHits.value);
  const rows = groups.filter(g => display.value.tab === 'normal' ? g.secondary : g.key === display.value.tab)
    .flatMap(g => g.rows.filter(row => !row.missed).map(row => ({...row, group:g.key})));
  return { item:props.items[index]!, rows };
}));
const rows = computed(() => columns.value[0]?.rows ?? []);
const activeIndex = computed(() => Math.max(0, rows.value.findIndex(row => row.id === display.value.hit)));
const active = computed(() => rows.value[activeIndex.value]);
const scores = computed(() => columns.value.map(({item,rows}) => ({item, value:rows[activeIndex.value]?.[display.value.metric] ?? 0})));
const base = computed(() => scores.value.find(s => s.item.key === display.value.base) ?? scores.value[0]!);
const high = computed(() => Math.max(1, ...scores.value.map(s => s.value)));
const physical = computed(() => active.value?.kind === '物伤');
const resFields = enemyResistanceFields as {key:'physicalRes'|'cryoRes';label:string;options:number[]}[];
const auraOptions = Object.entries(auras).map(([value, label]) => ({ value, label: label.split(' · ')[0]! }));
const teamOptions = [{ value: '', label: '无' }, ...partyElementTypes.map(value => ({ value, label: value }))];
const metricOptions = (Object.keys(damageMetrics) as DamageMetric[]).map(value => ({ value, label: damageMetrics[value] }));
const auraName = computed(() => auras[enemy.value.aura as keyof typeof auras]?.split(' · ')[0]);
type Control = {key:string; label:string; max:number; choices?:string[]; locked?:boolean; hint?:string; base:number};
type Block = {title:string; items:Control[]};
// Merge identical effects across sets. The engine still evaluates each build
// with its own refinement, unlocked talents, available buffs and stack cap.
const controls = computed(() => {
  const result = new Map<string, {title:string; scope:'shared'|'equipment'; items:(Control & {value:number})[]}>();
  function collect(scope:'shared'|'equipment', blocks:Block[]) {
    const values = buffValues(blocks, setup.value[scope]) as Record<string,number>;
    for (const {title,items} of blocks) {
      for (const c of items) {
        if (c.locked) continue;
        if (['a1','arrowHits','bloomWeakspot','bloomElectro','bloomPyro'].includes(c.key) && display.value.tab !== 'charged') continue;
        if (c.key === 'superconduct' && display.value.tab !== 'normal') continue;
        if (c.key === 'weakspot' && !['normal','charged'].includes(display.value.tab)) continue;
        const group = result.get(title) ?? { title, scope, items:[] };
        if (!group.items.some(item => item.key === c.key)) {
          group.items.push({...c, value:values[c.key] ?? c.base});
          result.set(title, group);
        }
      }
    }
  }
  for (const build of builds.value) collect('shared',sharedBuffControls(build,enemy.value));
  for (const build of builds.value) collect('equipment',equipmentBuffControls(build,party.value));
  return [...result.values()];
});
function switchTab(key:AttackTab) {
  if (key !== display.value.tab) {
    display.value.tab = key;
    display.value.hit = '';
  }
}
function change(event:Event, scope:'shared'|'equipment', control:Control) {
  const el = event.target as HTMLInputElement;
  const value = el.type === 'checkbox' ? Number(el.checked) : Number(el.value);
  const valid = Math.max(0, Math.min(control.max, value));
  if (el.type === 'number') el.value = String(valid);
  setup.value[scope][control.key] = valid;
}
</script>

<template>
  <section class="ca-condition">
    <button type="button" class="ca-options" :aria-expanded="open" aria-controls="damage-settings" @click="open=!open">
      <b>
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round">
          <path d="M3 7h3m6 0h9M3 17h9m6 0h3"/><circle cx="9" cy="7" r="3"/><circle cx="15" cy="17" r="3"/>
        </svg>计算条件
      </b>
      <span>Lv.{{ enemy.level }} · {{ physical ? '物抗 ' + enemy.physicalRes : '冰抗 ' + enemy.cryoRes }}% · {{ auraName }} <i class="chevron" /></span>
    </button>
    <div class="ca-body" id="damage-settings" v-show="open">
      <div class="ca-controls">
        <label class="y-field">敌人等级
          <AppSelect compact fit-options search-mode="off" v-model="enemy.level" label="敌人等级"
            :options="enemyLevels.map(({ level }) => ({ value: level, label: level + ' 级' }))" />
        </label>
        <label class="y-field">命中前附着
          <AppSelect compact fit-options search-mode="off" v-model="enemy.aura" label="命中前附着" :options="auraOptions" />
        </label>
        <template v-for="field in resFields" :key="field.key">
          <label v-if="field.key === 'cryoRes' || display.tab === 'normal'" class="y-field">{{ field.label }}
            <AppSelect compact fit-options search-mode="off" v-model="enemy[field.key]" :label="field.label"
              :options="field.options.map(value => ({ value, label: value + '%' }))" />
          </label>
        </template>
      </div>
      <template v-for="group in controls" :key="group.title">
        <h3>{{ group.title }}</h3>
        <label v-for="c in group.items" :key="c.key" class="y-field">
          <span>{{ c.label }}<small v-if="c.hint">{{ c.hint }}</small></span>
          <input v-if="c.max === 1 && !c.choices" type="checkbox" :checked="!!c.value" @change="change($event,group.scope,c)">
          <input v-else-if="c.max > 100" type="number" min="0" :max="c.max" :value="c.value" @change="change($event,group.scope,c)">
          <AppSelect v-else compact fit-options search-mode="off" :label="c.label"
            :model-value="c.value" @change="setup[group.scope][c.key] = $event"
            :options="Array.from({ length: c.max + 1 }, (_, value) => ({ value, label: c.choices?.[value] ?? value + ' 层' }))" />
        </label>
      </template>
      <h3>队友元素</h3>
      <div class="ca-party">
        <label v-for="(_,i) in setup.partyElements" :key="i" class="y-field">队友 {{ i+1 }}
          <AppSelect compact fit-options search-mode="off" v-model="setup.partyElements[i]"
            :label="'队友 ' + (i + 1) + ' 元素'" :options="teamOptions" />
        </label>
      </div>
      <label v-if="needs.natlan" class="y-field">同元素纳塔队友
        <AppSelect compact fit-options search-mode="off" v-model="setup.partyTraits.natlan" label="同元素纳塔队友"
          :options="Array.from({ length: party.same + 1 }, (_, value) => ({ value, label: value + ' 人' }))" />
      </label>
      <label v-if="needs.energy" class="y-field">队友能量上限合计
        <input type="number" min="0" max="300" v-model.number="setup.partyTraits.energy" />
      </label>
      <label v-if="needs.moon" class="y-field">月兆
        <AppSelect compact fit-options search-mode="off" v-model="setup.partyTraits.moon" label="月兆"
          :options="['无月兆', '初辉', '满辉'].map((label, value) => ({ value, label }))" />
      </label>
    </div>
  </section>

  <section class="y-panel ca-table" aria-label="伤害明细">
    <div class="y-tabs" role="group" aria-label="攻击方式">
      <button v-for="(name,key) in attackTabs" :key="key" type="button" :aria-pressed="display.tab === key" @click="switchTab(key)">{{ name }}</button>
    </div>
    <div class="table-scroll">
      <table class="y-table" :style="{'--columns':items.length}" :data-sets="items.length" :aria-label="attackTabs[display.tab] + '的' + damageMetrics[display.metric]">
        <thead><tr><th scope="col">选择对比项</th><th v-for="item in items" :key="item.key" scope="col">{{ item.name }}</th></tr></thead>
        <tbody>
          <template v-for="(row,i) in rows" :key="row.id">
            <tr class="ca-hit" :class="{'ca-active':activeIndex === i, 'ca-divider':i && rows[i-1]?.group !== row.group}" @click="display.hit = row.id">
              <th scope="row">
                <button type="button" class="ca-row" :aria-pressed="activeIndex === i" :aria-label="'对比'+row.title">
                  <span class="ca-check" aria-hidden="true">{{ activeIndex === i ? '✓' : '' }}</span>{{ row.short }}
                </button>
              </th>
              <td v-for="col in columns" :key="col.item.key">
                <span class="yh-amount" :data-kind="row.kind">{{ formatDamage(col.rows[i]![display.metric]) }}</span>
              </td>
            </tr>
            <tr v-if="row.reaction" class="ca-extra">
              <th scope="row">{{ row.reactionLabel }}伤害</th>
              <td v-for="col in columns" :key="col.item.key"><span class="yh-amount" data-kind="冰伤">{{ formatDamage(col.rows[i]!.reaction) }}</span></td>
            </tr>
          </template>
        </tbody>
      </table>
    </div>
  </section>

  <section v-if="active" class="y-panel ca-out" aria-label="对比结果">
    <div class="ca-title y-between"><h3>{{ active.title }}<small v-if="active.tag">{{ active.tag }}</small></h3>
      <AppSelect class="ca-pick" compact fit-options search-mode="off" v-model="display.metric" label="伤害类型" :options="metricOptions" />
    </div>
    <div aria-live="polite">
      <NuxtLink v-for="{item,value} in scores" :key="item.key" class="y-score" :class="{'y-topscore':value === high}" :to="damageLink(uid,'single',[item.key])">
        <ArchiveImage v-if="item.weapon" :src="item.weapon.image" class="y-pic" alt="" />
        <b>{{ item.name }}</b><strong class="yh-amount" :data-kind="active.kind">{{ formatDamage(value) }}</strong>
        <small>{{ item.weapon?.name }}</small>
        <span v-if="item.key === base.item.key" class="y-delta y-muted">基准</span>
        <span v-else class="y-delta" :class="{'y-up':value>base.value,'y-down':value<base.value}">{{ relativeDamage(value, base.value) }}</span>
        <span class="y-svg"><i class="chevron" /></span>
        <span aria-hidden="true" class="y-track"><span :style="{width:100*value/high+'%'}"></span></span>
      </NuxtLink>
    </div>
    <label class="ca-base y-between"><small>对比基准</small>
      <AppSelect class="ca-pick" compact fit-options search-mode="off" v-model="display.base" label="对比基准"
        :options="items.map(item => ({ value: item.key, label: item.name }))" />
    </label>
  </section>
</template>

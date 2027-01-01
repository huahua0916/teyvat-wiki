<script setup lang="ts">
import DamageConditionList from './DamageConditionList.vue';
import { ganyuActorBenefit } from '~/calculator/damage/config/pilots/ganyu';
import { weaponGroups, visibleWeaponFields } from '~/calculator/damage/config/weapons/groups';
import { artifactGroups } from '~/calculator/damage/config/artifacts/groups';
import { weaponComparisonLines } from '~/calculator/damage/compare-gains';
import { artifactBenefitLines } from '~/calculator/damage/config/artifacts/benefits';
import { passiveLayout, readStacks } from '~/calculator/ganyu/damage-weapon.js';
import { evaluate, noCrit } from '~/calculator/ganyu/single-report.js';
import { isSkillEffect, supportColumn } from '~/calculator/damage/support/view';
import type { SupportRow } from '~/calculator/damage/support/types';
import { attackTabs, damageGroups,
  type ComparisonItem, type DamageMetric, type DamageSetup } from '~/calculator/ganyu/damage-report';
import { equipmentKeys, auras, buffValues, enemyLevels, enemyResistanceFields, comparisonBuffControls, weaponById,
  sharedBuffControls } from '~/calculator/ganyu/combat.js';
import { equipmentParty, partyElementTypes } from '~/calculator/equipment-party';

const equipmentGroups = { ...weaponGroups, ...artifactGroups };
const props = defineProps<{ uid:string; items:ComparisonItem[] }>();
const setup = defineModel<DamageSetup>('setup', {required:true});
// Comparison pickers update nested values in place. Keep the state on entry
// separate so repeated resets cannot mutate the starting equipment or team.
const initial = structuredClone(toRaw(setup.value));
const display = defineModel<{tab:string;hit:string;metric:DamageMetric;base:string}>('display', {required:true});
const enemy = computed(() => setup.value.enemy);
const party = computed(() => equipmentParty(setup.value));
const builds = computed(() => props.items.map(item => ({
  ...item.build!, sharedBuffs:setup.value.shared, equipmentBuffs:setup.value.equipment,
})));
const arrowHits = computed(() => setup.value.shared.arrowHits !== 0);
const stacks = computed(() => readStacks(setup.value.equipment));
const trials = computed(() => builds.value.map(b => evaluate({ ...setup.value, stacks:stacks.value }, b, undefined)));
const tabs = computed(() => trials.value.some(t => t.r.rows.some(row => row.group === '装备附加伤害'))
  ? { ...attackTabs, extra:'装备附伤' } : attackTabs);
const tab = computed(() => Object.hasOwn(tabs.value,display.value.tab) ? display.value.tab : 'charged');
const columns = computed(() => trials.value.map(({ r:result, support },index) => {
  const groups = damageGroups(result, arrowHits.value);
  const rows = groups.filter(g => tab.value === 'normal' ? g.secondary : g.key === tab.value)
    .flatMap(g => g.rows.filter(row => !row.missed).map(row => ({...row, group:g.key, noCrit:noCrit(row)})));
  // Each tab groups attacks with the same Superconduct resistance. Show the
  // proc once, including zero against an immune enemy, outside the direct hits.
  const proc = rows.find(row => row.superconduct);
  const separate = proc ? [{
    id:'superconduct-' + display.value.tab, group:proc.group, element:'cryo', kind:'冰伤',
    title:'单次超导伤害', short:'单次额外伤害', reactionTag:'超导', split:'reaction' as const, noCrit:true,
    expected:proc.reaction, crit:proc.reaction,
  }] : [];
  const effects = (support as SupportRow[]).filter(isSkillEffect).filter(r => r.group === 'normal'
    ? (r.action === 'charged' ? 'charged' : 'normal') === tab.value : r.group === tab.value);
  return { item:props.items[index]!, rows:[...rows, ...separate, ...effects.map(r => supportColumn(r,'cryo'))] };
}));
const resFields = enemyResistanceFields as {key:'physicalRes'|'cryoRes';label:string;options:number[]}[];
const hasPhysicalHit = computed(() => columns.value.some(column => column.rows.some(row => row.element === 'physical')));
const auraOptions = Object.entries(auras).map(([value, label]) => ({ value, label: label.split(' · ')[0]! }));
const teamOptions = [{ value: '', label: '无' }, ...partyElementTypes.map(value => ({ value, label: value }))];
const auraName = computed(() => auras[enemy.value.aura as keyof typeof auras]?.split(' · ')[0]);
type Control = {key:string; label:string; comparisonLabel?:string; min?:number; max:number; limit?:number; choices?:string[]; locked?:boolean; hint?:string; base:number};
type Block = {title:string; items:Control[]};
function resetEquipment(title:string) {
  const equipment = { ...setup.value.equipment };
  for (const build of builds.value) {
    // Include conditional fields hidden by the current selection.
    for (const equipmentBuffs of [setup.value.equipment, {}]) {
      const blocks = comparisonBuffControls({ ...build, equipmentBuffs }, party.value) as Block[];
      for (const block of blocks) if (block.title === title) {
        for (const key of equipmentKeys(block.items)) {
          if (Object.hasOwn(initial.equipment, key)) equipment[key] = initial.equipment[key]!;
          else delete equipment[key];
        }
      }
    }
  }
  setup.value.equipment = equipment;
}
function resetAll() { setup.value = structuredClone(initial); }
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
        const existing = group.items.find(item => item.key === c.key);
        if (!existing) {
          group.items.push({...c, value:values[c.key] ?? c.base});
          result.set(title, group);
        } else if ((c.limit ?? c.max) > (existing.limit ?? existing.max)) {
          existing.limit = c.limit ?? c.max;
          if (c.max > existing.max) {
            existing.max = c.max;
            existing.choices = c.choices;
          }
          if (setup.value[scope][c.key] != null) existing.value = values[c.key] ?? c.base;
        }
      }
    }
  }
  for (const build of builds.value) collect('shared',sharedBuffControls(build,enemy.value));
  for (const build of builds.value) collect('equipment',comparisonBuffControls(build,party.value));
  return [...result.values()].map(group => group.scope === 'shared' ? group :
    { ...group, items: visibleWeaponFields(group.items) });
});
const equipmentBenefits = computed(() => {
  const results = new Map<string,string[]>();
  trials.value.forEach((trial,i) => {
    const add = (title:string, key:string, lines:string[]) => {
      if (!lines.length) return;
      const id = title + '.' + key;
      const existing = results.get(id) ?? [];
      for (const line of lines) existing.push(props.items[i]!.name + ' · ' + line);
      results.set(id,existing);
    };
    const { build, suits, r } = trial;
    const weapon = weaponById.get(build.weaponId)!;
    const layout = passiveLayout(weapon,build.refinement,stacks.value,trial);
    for (const [key,lines] of weaponComparisonLines(layout,build.refinement)) add(weapon.name,key,lines);
    for (const group of suits) for (const field of group.items) {
      const lines = [...artifactBenefitLines(field,r.panel ?? undefined)];
      if (group.note && !lines.length && field === group.items[0]) lines.push(group.note);
      add(group.title,field.key,lines);
    }
  });
  return results;
});
function actorBenefits(c:Control & {value:number}) {
  const active = builds.value.flatMap((build,i) => {
    const line = ganyuActorBenefit(c.key, c.value, arrowHits.value, build);
    return line ? [{ name:props.items[i]!.name, line }] : [];
  });
  if (active.length === builds.value.length && active.length && active.every(entry => entry.line === active[0]!.line)) return ['当前' + active[0]!.line];
  return active.map(({ name, line }) => name + ' · ' + line);
}
function controlOptions(c:Control) {
  const min = c.min ?? 0;
  return Array.from({ length:c.max - min + 1 }, (_, i) => {
    const value = min + i;
    return { value, label:c.choices?.[value] ?? value + ' 层', disabled:value > (c.limit ?? c.max) };
  });
}
function change(event:Event, scope:'shared'|'equipment', control:Control) {
  const el = event.target as HTMLInputElement;
  const value = el.type === 'checkbox' ? Number(el.checked) : Number(el.value);
  const valid = Math.max(control.min ?? 0, Math.min(control.max, control.key === 'totalEnergy' ? Math.trunc(value) : value));
  if (el.type === 'number') el.value = String(valid);
  setup.value[scope][control.key] = valid;
}
</script>

<template>
  <DamageCompareView :uid="uid" :tabs="tabs" :tab="tab" :columns="columns" v-model:display="display">
    <template #summary="{ active }">
      <template v-if="active?.support">按各配装的面板与天赋计算</template>
      <template v-else>Lv.{{ enemy.level }} · {{ active?.kind === '物伤' ? '物抗 ' + enemy.physicalRes : '冰抗 ' + enemy.cryoRes }}% · {{ auraName }}</template>
    </template>
    <template #default>
      <div class="ca-controls">
        <label class="y-field">敌人等级
          <AppSelect compact fit-options search-mode="off" v-model="enemy.level" label="敌人等级"
            :options="enemyLevels.map(({ level }) => ({ value: level, label: level + ' 级' }))" />
        </label>
        <label class="y-field">
          <span>命中前附着<small>决定本次攻击的元素反应</small></span>
          <AppSelect compact fit-options search-mode="off" v-model="enemy.aura" label="命中前附着" :options="auraOptions" />
        </label>
        <template v-for="field in resFields" :key="field.key">
          <label v-if="field.key === 'cryoRes' || hasPhysicalHit" class="y-field">{{ field.label }}
            <AppSelect compact fit-options search-mode="off" v-model="enemy[field.key]" :label="field.label"
              :options="field.options.map(value => ({ value, label: value + '%' }))" />
          </label>
        </template>
      </div>
      <div class="ca-reset">
        <button type="button" @click="resetAll">全部重置</button>
      </div>
      <template v-for="group in controls" :key="group.title">
        <h3 class="y-between">{{ group.title }}<button v-if="group.scope==='equipment'" type="button"
          :aria-label="'还原' + group.title" @click="resetEquipment(group.title)">还原本项</button></h3>
        <DamageConditionList :rows="group.items" :links="equipmentGroups" v-slot="{ row: c, sub }">
          <label :data-key="c.key" class="y-field">
            <span>{{ sub?.label ?? c.label }}<small v-if="sub?.hint ?? c.hint">{{ sub?.hint ?? c.hint }}</small>
              <small v-for="(line,i) in group.scope === 'shared' ? actorBenefits(c) : equipmentBenefits.get(group.title + '.' + c.key)" :key="i" class="current-benefit">{{ line }}</small>
            </span>
            <input v-if="c.max === 1 && !c.choices" type="checkbox" :aria-label="c.comparisonLabel ?? c.label" :checked="!!c.value" @change="change($event,group.scope,c)">
            <input v-else-if="c.max > 100" type="number" :aria-label="c.label" :min="c.min ?? 0" :max="c.max" :value="c.value" @change="change($event,group.scope,c)">
            <AppSelect v-else compact fit-options search-mode="off" :label="c.comparisonLabel ?? c.label"
              :model-value="c.value" @update:model-value="setup[group.scope][c.key] = $event"
              :options="controlOptions(c)" />
          </label>
        </DamageConditionList>
      </template>
      <h3 class="y-between">队友元素<button type="button" aria-label="重置队伍"
        @click="setup.partyElements = [...initial.partyElements]">还原本项</button></h3>
      <div class="ca-party">
        <label v-for="(_,i) in setup.partyElements" :key="i" class="y-field">队友 {{ i+1 }}
          <AppSelect compact fit-options search-mode="off" v-model="setup.partyElements[i]"
            :label="'队友 ' + (i + 1) + ' 元素'" :options="teamOptions" />
        </label>
      </div>
    </template>
  </DamageCompareView>
</template>

<style scoped>
.y-field small.current-benefit { color: var(--y-link); font-weight: 500; font-variant-numeric: tabular-nums; }
</style>

<script setup lang="ts">
import DamageConditionList from './DamageConditionList.vue'
import { characterGroups } from '~/calculator/damage/config/character-groups'
import { weaponGroups } from '~/calculator/damage/config/weapons/groups'
import { artifactGroups } from '~/calculator/damage/config/artifacts/groups'
import type { ConditionLinks, Subcondition } from '~/calculator/damage/condition-list'
import { elementSlots, partyElementTypes } from '~/calculator/equipment-party'
import { enemyLevels, enemyResistanceFields } from '~/calculator/ganyu/combat.js'
import { conditionImage } from '~/calculator/damage/config/condition-images'
import { actorBenefitLines, actorHint } from '~/calculator/damage/actor-hints'
import { actionControls, actionValue } from '~/calculator/damage/config/conditions'
import { equipmentComparisonLines } from '~/calculator/damage/compare-gains'
import { elementNames, auraNames } from '~/calculator/damage/scene'
import type { Scene, Control, Element } from '~/calculator/damage/contract'
import type { Report } from '~/calculator/damage/evaluate'

const props = defineProps<{
  reports: Report[]
  category: string
  compare?: boolean
  initial?: Scene
  baseline?: Report
  partyText?: string
}>()
const scene = defineModel<Scene>('scene', { required: true })
const imageUrl = usePublicImageUrl()
const actor = computed(() => props.reports[0]?.profile.character)
const actions = computed(() => actor.value && actionControls(actor.value.key))
// Actor and equipment trials compare to the captured build. Both builds
// share an environment, whose reset point is the original scene.
const before = computed(() => props.initial ?? props.baseline?.scene)
const attackKeys = new Set(['actor.hp', 'shield', 'backstage'])
const inAttackSection = (c: Control) => props.category === 'actor' && attackKeys.has(c.key)
const hints: Record<string, string> = {
  superconduct: '此前已触发超导，敌人物抗 −40%',
  doubleSwirl: '感电或冻结底层有水时，额外计算一次水扩散',
  geoShred: '敌人岩元素抗性降低 20%',
  'actor.hp': '武器与圣遗物效果按命中时的血量判定',
  shield: '用于护盾相关的共鸣与装备效果',
  backstage: '用于区分场上与后台生效的加成',
  'party.gather': '自动计算愿力，关闭后可在角色页手动设置',
  'party.witch': '解锁角色强化，魔导·秘仪还需要另一名魔导角色',
  'party.moon': '按角色和队友人数选择，仅影响角色天赋与命座',
  'party.fontaine': '按枫丹与非枫丹队友人数计算天赋增益',
}

function choices(c: Control) {
  const min = c.min ?? 0
  const titles = c.key === 'party.moon' ? ['无月兆', '初辉', '满辉']
    : c.key === 'party.fontaine' ? ['0 人', '1 人', '2 人', '3 人'] : c.choices
  if (!titles && (c.max > 15 || (c.max === 1 && !min))) return
  return Array.from({ length: c.max - min + 1 }, (_, i) => {
    const value = min + i
    return { value, label: titles?.[value] ?? value + (c.manual ? ' ' : '') + (c.unit ?? ''), disabled: value > (c.limit ?? c.max) }
  })
}
function initialValue(c: Control, start: Scene) {
  const trait = c.key.startsWith('party.') ? start.partyTraits?.[c.key.slice(6)] : undefined
  const fallback = c.key === 'enemy.aboveHalf' ? Number((start.values['enemy.hp'] ?? 100) > 50)
    : c.key === 'enemy.hp' ? 100 : c.min ?? 0
  return start.values[c.key] ?? trait ?? fallback
}
function conditionEdited(c: Control) {
  if (props.compare) return false
  if (props.category === 'actor') {
    const action = actions.value?.get(c.key)
    if (action && props.initial) return actionValue(props.initial, action) !== c.value
    const saved = props.baseline?.controls.find(item => item.key === c.key)
    return !!saved && saved.value !== c.value
  }
  const start = before.value
  return !!start && c.value !== initialValue(c, start)
}
function conditionHint(c: Control) {
  const result = props.reports[0]!
  if (!props.compare && props.reports.length > 1 && !result.controls.some(item => item.key === c.key)) {
    return '仅影响基准配装'
  }
  return actorHint(c, result, props.compare) ?? c.hint ?? hints[c.key]
}
function conditionHints(c: Control) {
  if (props.compare && (c.key.startsWith('actor.') || c.group === 'party' || c.key.startsWith('enemy.'))) {
    // A shared selector may come from the build with the largest limit.
    // Its constellation bonuses still belong only to the builds that unlocked them.
    const lines = props.reports.flatMap((report, i) => {
      const own = report.controls.find(item => item.key === c.key)
      if (!own) return []
      const hint = actorHint(own, report, true) ?? own.hint ?? hints[own.key]
      return hint ? [{ hint, name: report.build.name || '配装 ' + (i + 1) }] : []
    })
    if (lines.length && (lines.length < props.reports.length || lines.some(line => line.hint !== lines[0]!.hint))) {
      return lines.map(line => line.name + ' · ' + line.hint)
    }
  }
  const hint = conditionHint(c)
  return hint ? [hint] : []
}
const equipmentLines = computed(() => props.compare && ['artifact','weapon'].includes(props.category)
  ? props.reports.map(r => equipmentComparisonLines(r,props.category)) : [])
function conditionBenefits(c: Control) {
  if (c.key.startsWith('actor.') || c.group === 'party') {
    if (!props.compare) {
      const report = props.reports[0]!
      const own = report.controls.find(item => item.key === c.key)
      return own ? actorBenefitLines(own, report, '当前') : []
    }
    return props.reports.flatMap((report, i) => {
      const own = report.controls.find(item => item.key === c.key)
      const prefix = (report.build.name || '配装 ' + (i + 1)) + ' · '
      return own ? actorBenefitLines(own, report).map(line => prefix + line) : []
    })
  }
  return equipmentLines.value.flatMap((lines,i) => {
    const name = props.reports[i]!.build.name || '配装 ' + (i + 1)
    return (lines.get(c.key) ?? []).map(line => name + ' · ' + line)
  })
}
const links = computed<ConditionLinks>(() => {
  if (props.category === 'weapon') return weaponGroups
  if (props.category === 'artifact') return artifactGroups
  return actor.value ? characterGroups(actor.value.key) : {}
})
const controls = computed(() => {
  if (!props.compare && props.category === 'artifact') return []
  const map = new Map<string, Control>()
  for (const report of props.reports) for (const c of report.controls) {
    const group = c.key === 'superconduct' || c.key.startsWith('enemy.') ? 'enemy' : c.group || 'actor'
    if (group !== props.category) continue
    const current = map.get(c.key)
    if (!current) map.set(c.key, c)
    else {
      // max describes the whole selector. A constellation can raise only
      // the effective limit, without changing that selector's option list.
      const limit = Math.max(current.limit ?? current.max, c.limit ?? c.max)
      const options = current.max < c.max ? c : current
      const requested = scene.value.values[c.key]
      const value = requested === c.value && c.value > current.value ? c.value : current.value
      map.set(c.key, { ...options, value, limit })
    }
  }
  return [...map.values()].map(c => {
    const different = props.compare && props.reports.some(r => r.controls.some(item => item.key === c.key && item.value !== c.value))
    const hints = conditionHints(c)
    return {
      ...c, options: choices(c), edited: conditionEdited(c),
      picture: !props.compare && props.category === 'actor' ? conditionImage(actor.value!.key, c.key) : '',
      descriptions: hints, benefits: conditionBenefits(c),
      different,
    }
  })
})
// Keep per-build and baseline-only hints when two loadouts differ.
function descriptions(c: { descriptions: string[] }, sub?: Subcondition) {
  if (sub?.hint == null || c.descriptions.length > 1 || c.descriptions[0] === '仅影响基准配装') return c.descriptions
  return sub.hint ? [sub.hint] : []
}
const settings = computed(() => controls.value.filter(c => props.compare || !inAttackSection(c)))
const attackConditions = computed(() => controls.value.filter(inAttackSection))
const hasProc = computed(() => props.reports.some(report => report.rows.some(row => row.split === 'reaction')))
const reactionNotes = computed(() => [...new Set(props.reports.flatMap(report => report.reactionNotes))])
const teamOptions = ['', ...partyElementTypes].map(value => ({ value, label: value || '未选择' }))
const members = computed(() => elementSlots(scene.value.teamEnabled === false ? [] : scene.value.partyElements))
const initialMembers = computed(() => elementSlots(before.value?.teamEnabled === false ? [] : before.value?.partyElements))
const resonance = computed(() => props.partyText || props.reports[0]?.resonance.effects.map(r => r.name).join(' · ')
  || (members.value.every(Boolean) ? '未触发元素共鸣' : '满编后计算元素共鸣'))
const auraOptions = Object.entries(auraNames).map(([value, label]) => ({ value, label }))
const elements = Object.keys(elementNames) as Element[]
function withCurrent(values: number[], current: number) {
  return values.includes(current) ? values : [...values, current]
}
const levelOptions = computed(() => withCurrent(enemyLevels.map(x => x.level), scene.value.level)
  .map(value => ({ value, label: props.compare ? value + ' 级' : 'Lv.' + value })))
const resistances = computed(() => elements.filter(el => el === 'physical' || elementNames[el] === actor.value?.element)
  .reverse().map(el => {
    const physical = el === 'physical'
    const values = enemyResistanceFields.find(f => f.key === (physical ? 'physicalRes' : 'cryoRes'))!.options
    return {
      el, label: physical ? '物理抗性' : elementNames[el] + '元素抗性',
      options: withCurrent(values, scene.value.resistance[el]).map(value => ({ value, label: value + '%' })),
    }
  }))

const checked = (event: Event) => +(event.target as HTMLInputElement).checked
function readNumber(event: Event, min: number, max: number, previous: number) {
  const field = event.target as HTMLInputElement
  const n = Number.isFinite(field.valueAsNumber) ? field.valueAsNumber : previous
  const value = Math.min(max, Math.max(min, Math.trunc(n)))
  field.value = String(value)
  return value
}
function update(patch: Partial<Scene>) { scene.value = { ...scene.value, ...patch } }
function set(key: string, value: number) {
  const values = { ...scene.value.values, [key]: value }
  // Turning a shared switch back to its initial setting clears its edit marker.
  if (!props.compare && props.initial && !Object.hasOwn(props.initial.values, key) &&
    ['party', 'reaction', 'enemy'].includes(props.category)) {
    const control = controls.value.find(c => c.key === key)
    if (control && value === initialValue(control, props.initial)) delete values[key]
  }
  update({ values })
}
function teammate(index: number, value: string) {
  const partyElements = [...members.value]
  partyElements[index] = value
  update({ partyElements, teamEnabled: true })
}
function resistance(el: Element, value: number) {
  // Legacy snapshots may still carry immunity. Selecting a preset must clear it.
  const immune = { ...scene.value.immune }
  delete immune[el]
  update({ resistance: { ...scene.value.resistance, [el]: value }, immune })
}
function globalAura(aura: string) { update({ aura, reactions: {}, auras: {} }) }
</script>

<template>
  <template v-if="category === 'party'">
    <div v-if="!compare" class="line setname">
      <b>队友元素</b><small>{{ actor?.name }} · {{ actor?.element }}元素</small>
    </div>
    <div :class="compare ? 'ca-party' : 'members'" role="group" aria-label="队友元素">
      <label v-for="(type, i) in members" :key="i" :class="{ 'y-field': compare }"
        :data-edited="!!before && type !== initialMembers[i]">
        队友 {{ i + 1 }}
        <AppSelect compact fit-options search-mode="off" :label="'队友 ' + (i + 1) + ' 元素'"
          :class="{ vacant: !type }" :model-value="type" :options="teamOptions" @change="teammate(i, $event)" />
      </label>
    </div>
    <p v-if="!compare" aria-live="polite">{{ resonance }}</p>
  </template>

  <template v-if="category === 'enemy'">
    <div :class="compare ? 'ca-controls' : 'members enemy-values'" role="group" aria-label="敌人属性">
      <label :class="{ 'y-field': compare }" :data-edited="!!before && scene.level !== before.level">敌人等级
        <AppSelect compact fit-options search-mode="off" label="敌人等级" :model-value="scene.level"
          :options="levelOptions" @change="update({ level: $event })" />
      </label>
      <label v-if="compare" class="y-field">命中前附着
        <AppSelect compact fit-options search-mode="off" label="命中前附着" :options="auraOptions"
          :model-value="scene.aura" @change="globalAura" />
      </label>
      <label v-for="f of resistances" :key="f.el" :class="{ 'y-field': compare }"
        :data-edited="!!before && scene.resistance[f.el] !== before.resistance[f.el]">
        {{ f.label }}
        <AppSelect compact fit-options search-mode="off" :label="f.label" :options="f.options"
          :model-value="scene.immune[f.el] ? undefined : scene.resistance[f.el]" @change="resistance(f.el, $event)">
          {{ scene.immune[f.el] ? '免疫' : scene.resistance[f.el] + '%' }}
        </AppSelect>
      </label>
    </div>
  </template>

  <label v-if="category === 'reaction' && !compare" class="setting" :data-edited="!!before && scene.aura !== before.aura">
    <span><b>命中前附着</b><small>决定本次攻击的元素反应</small></span>
    <AppSelect compact fit-options search-mode="off" label="命中前附着" :options="auraOptions"
      :model-value="scene.aura" @change="globalAura" />
  </label>

  <DamageConditionList :rows="settings" :links="links">
    <template #default="{ row: c, sub, expanded }">
      <label :data-key="c.key" :class="compare ? 'y-field' : 'setting'" :data-edited="c.edited"
        :data-multiline="!expanded && !compare && c.benefits.length > 1 || undefined">
        <img v-if="!sub && c.picture" :src="imageUrl(c.picture, 'webp')" alt="">
        <span>
          <template v-if="compare">{{ sub?.label ?? c.label }}</template><b v-else>{{ sub?.label ?? c.label }}</b>
          <small v-for="line in descriptions(c, sub)" :key="line">{{ line }}</small>
          <small v-for="(line,i) in expanded ? [] : c.benefits" :key="i" class="current-benefit">{{ line }}</small>
          <small v-if="c.different">{{ scene.values[c.key] == null ? '当前显示首套的设置，' : '' }}各套装按自身上限生效。</small>
        </span>
        <AppSelect v-if="c.options" compact fit-options search-mode="off" :label="c.label"
          :options="c.options" :model-value="c.value" @update:model-value="(c.different || $event !== c.value) && set(c.key, $event)" />
        <input v-else-if="c.max === 1" type="checkbox" :role="compare ? undefined : 'switch'" :aria-label="c.label"
          :checked="!!c.value" @change="set(c.key, checked($event))">
        <span v-else class="number-wrapper">
          <input class="condition-number" type="number" :min="c.min ?? 0" :max="c.max" :value="c.value" :aria-label="c.label"
            @change="set(c.key, readNumber($event, c.min ?? 0, c.max, c.value))">{{ c.unit }}
        </span>
      </label>
    </template>
    <template #benefits="{ rows: fields }">
      <div v-if="fields.some(c => c.benefits.length)" class="condition-benefits" aria-live="polite">
        <template v-for="field in fields" :key="field.key">
          <small v-for="(line,i) in field.benefits" :key="i" :data-benefit="field.key" class="current-benefit">{{ line }}</small>
        </template>
      </div>
    </template>
  </DamageConditionList>
  <small v-if="compare && category === 'weapon' && settings.some(c => c.manual)" class="passive-note">
    被动按此处设置计算，与队伍和共鸣独立
  </small>
  <section v-if="category === 'actor' && !compare && attackConditions.length" class="hit-conditions" aria-labelledby="hit-title">
    <h4 id="hit-title">攻击条件</h4>
    <label v-for="c of attackConditions" :key="c.key" class="setting" :data-edited="c.edited">
      <span><b>{{ c.label }}</b><small v-for="line in c.descriptions" :key="line">{{ line }}</small>
        <small v-for="(line,i) in c.benefits" :key="i" class="current-benefit">{{ line }}</small>
      </span>
      <input v-if="c.max === 1" type="checkbox" role="switch" :aria-label="c.label" :checked="!!c.value"
        @change="set(c.key, checked($event))">
      <template v-else>
        <input class="condition-number" type="number" :min="c.min ?? 0" :max="c.max" :value="c.value" :aria-label="c.label"
          @change="set(c.key, readNumber($event, c.min ?? 0, c.max, c.value))">{{ c.unit }}
      </template>
    </label>
  </section>

  <template v-if="category === 'reaction'">
    <p v-for="note of reactionNotes" :key="note" class="reaction-tip">{{ note }}</p>
    <p v-if="hasProc" class="reaction-tip">剧变伤害单独列出。点击额外伤害数值可查看各段公式。</p>
  </template>
</template>

<style scoped>
:is(.setting,.y-field,.condition-benefits) small.current-benefit { color: var(--y-link); font-weight: 500; font-variant-numeric: tabular-nums; }
.settings .setting > span.number-wrapper:not(.app-select), .y-field > .number-wrapper {
  flex: none; display: inline-flex; align-items: center; gap: 4px;
}
@container (max-width: 365px) {
  /* Let both gains use the space below the selector on narrow phones. */
  .settings .setting[data-multiline] { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; row-gap: 0; }
  .setting[data-multiline] > img { grid-area: 1 / 1 / 3 / 2; }
  .setting[data-multiline] > :is(.app-select, input, .number-wrapper) { grid-area: 1 / 3 / 3 / 4; max-width: none; }
  .setting[data-multiline] > span:not(.app-select,.number-wrapper) { display: contents; }
  .setting[data-multiline] :is(b, small) { grid-column: 2; }
  .setting[data-multiline] small.current-benefit { grid-column: 2 / -1; }
}
:is(.setting,.y-field) input.condition-number {
  width: 74px; min-height: 28px; padding: 4px 6px; text-align: right;
  font-size: 13px; font-weight: 500; font-variant-numeric: tabular-nums;
  border: 1px solid var(--y-stroke); border-radius: 8px; color: var(--y-link); background: transparent;
}
.condition-number:disabled { opacity: .55; }
</style>

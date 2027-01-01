<script setup lang="ts">
import DamageSupportDetails from './DamageSupportDetails.vue'
import { formatSupport, supportDelta, supportHits } from '~/calculator/damage/support/view'
import type { SupportRow } from '~/calculator/damage/support/types'
import { computed, ref } from 'vue'
import { damageLink } from '~/utils/damage-route'
import { damageTone, type ReactionFamily } from '~/calculator/damage/reaction-view'
import { damageMetrics, damageMetricOptions, formatDamage, relativeDamage, type ComparisonItem, type DamageMetric } from '~/calculator/ganyu/damage-report'

type Row = Partial<Record<DamageMetric, number>> & {
  support?: SupportRow
  id: string; group: string; title: string; short: string; element: string; kind: string; tag?: string
  noCrit?: boolean
  formTag?: string
  reactionTag?: string; reactionFamily?: ReactionFamily; split?: 'reaction'
}
type Column = { item: ComparisonItem; rows: Row[]; caption?: string }
const props = defineProps<{
  uid: string
  avatar?: string
  tabs: Record<string, string>
  tab: string
  columns: Column[]
}>()
const display = defineModel<{tab:string; hit:string; metric:DamageMetric; base:string}>('display', { required: true })
const emit = defineEmits<{ detail: [column: number, id: string] }>()
defineSlots<{ summary(props: {active?: Row}): unknown; default(): unknown }>()
const inspecting = ref<number>()
const open = ref(false)
const absolute = ref(false)
const baseOptions = computed(() => props.columns.map(({item}) => ({value:item.key, label:item.name})))

// A constellation, weapon or reaction can produce a hit in only one build.
// Join by source ID, preserving table order and distinguishing missing rows from zero.
const rows = computed(() => {
  const headers = new Map<string, Row>()
  const columns = props.columns.map(({item, caption, rows}, index) => {
    const byId = new Map<string, Row>()
    for (const row of rows) {
      byId.set(row.id, row)
      if (!headers.has(row.id)) headers.set(row.id, row)
    }
    return {index, item, caption, byId}
  })
  return [...headers.values()].map(row => {
    const cells = columns.map(({index, item, caption, byId}) => {
      const hit = byId.get(row.id)
      const value = hit?.support?.value ?? (hit?.noCrit && display.value.metric === 'crit' ? undefined : hit?.[display.value.metric])
      return {index, item, caption, hit, value}
    })
    const mixed = !!props.avatar && cells.some(cell => cell.hit && cell.hit.tag !== row.tag)
    const mixedReaction = cells.some(({hit}) => hit && (hit.reactionTag !== row.reactionTag
      || row.reactionFamily === 'stellar' && hit.element !== row.element))
    return {...row, cells, mixed, mixedReaction}
  })
})
const active = computed(() => rows.value.find(r => r.id === display.value.hit) ?? rows.value[0])
const tableMetric = computed(() => rows.value.every(row => row.support) ? '技能效果' : damageMetrics[display.value.metric])
const scores = computed(() => {
  const cells = active.value?.cells ?? []
  return props.avatar ? [...cells].sort((a,b) => (b.value ?? -1) - (a.value ?? -1)) : cells
})
const base = computed(() => active.value?.cells.find(s => s.item.key === display.value.base) ?? active.value?.cells[0])
function format(row:Row|undefined, value:number) {
  return row?.support ? formatSupport(row.support,value) : formatDamage(value)
}
const supportDetail = computed(() => {
  if (inspecting.value == null || !active.value?.support) return
  const row = active.value, item = row.cells[inspecting.value]?.hit
  if (!item?.support) return
  const previous = base.value?.hit?.support
  const comparing = inspecting.value !== base.value?.index
  const group = item.support.action === 'charged' ? 'aimed' : item.support.action ?? item.support.group
  const items = supportHits({ support:[item.support] }, { support: previous ? [previous] : [] }, group, item.element)
  return { id:row.id, rows:items, comparing }
})
const high = computed(() => Math.max(1, ...scores.value.map(s => s.value ?? 0)))
function switchTab(tab: string) {
  if (tab !== props.tab) display.value = {...display.value, tab, hit:''}
}
function select(hit: string) { display.value = {...display.value, hit} }
function inspect(index: number, id: string) {
  select(id)
  if (rows.value.find(row => row.id === id)?.support) inspecting.value = index
  else emit('detail',index,id)
}
function diff(value?: number, basis?: number) {
  if (value == null || basis == null) return '—'
  if (!absolute.value) return relativeDamage(value,basis)
  if (active.value?.support) return supportDelta(active.value.support,value - basis)
  const delta = Math.round(value)-Math.round(basis)
  return (delta > 0 ? '+' : '') + formatDamage(delta)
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
      <span><slot name="summary" :active="active" /><i class="chevron" /></span>
    </button>
    <div class="ca-body" id="damage-settings" v-show="open"><slot /></div>
  </section>

  <section class="y-panel ca-table" :class="{'ca-roster':avatar}" aria-label="伤害明细">
    <div class="y-tabs" role="group" aria-label="攻击方式">
      <button v-for="(name,key) in tabs" :key="key" type="button" :aria-pressed="tab === key" @click="switchTab(key)">{{ name }}</button>
    </div>
    <div class="table-scroll">
      <table class="y-table" :style="{'--columns':columns.length}" :data-sets="columns.length" :aria-label="tabs[tab] + '的' + tableMetric">
        <thead><tr><th scope="col">选择对比项</th><th v-for="{item} in columns" :key="item.key" scope="col">{{ item.name }}</th></tr></thead>
        <tbody>
          <template v-for="(row,i) in rows" :key="row.id">
            <tr class="ca-hit" :data-hit="row.id" :class="{'ca-active':active === row, 'ca-divider':i && rows[i-1]?.group !== row.group}" @click="select(row.id)">
              <th scope="row">
                <button type="button" class="ca-row" :aria-pressed="active === row" :aria-label="'对比'+row.title">
                  <span class="ca-check" aria-hidden="true">{{ active === row ? '✓' : '' }}</span>
                  <span class="ca-label">{{ row.short }}<small v-if="row.formTag" class="damage-form-tag">{{ row.formTag }}</small><small v-if="row.reactionTag && !row.mixedReaction"
                    class="damage-reaction-tag" :data-reaction="row.reactionTag" :data-damage-element="row.element" :data-damage-reaction="row.reactionFamily">{{ row.reactionTag }}</small></span>
                </button>
              </th>
              <td v-for="{index,item,hit,value} in row.cells" :key="item.key">
                <span v-if="value == null" class="y-muted">{{ hit?.noCrit ? '不可暴击' : '不适用' }}</span>
                <button v-else-if="avatar || hit?.support" type="button" class="ca-amount yh-amount" title="查看计算详情" :data-damage-element="hit?.element"
                  :data-damage-reaction="hit?.reactionFamily"
                  :aria-label="[item.name,row.title,hit?.reactionTag,format(hit,value)].filter(Boolean).join(' · ')+'，查看计算详情'"
                  @click.stop="inspect(index,row.id)">
                  <span class="damage-value" :data-damage-tone="hit?.support ? undefined : damageTone(hit)" :data-damage-element="hit?.support ? hit.element : undefined">{{ format(hit,value) }}</span><small v-if="row.mixed">{{ hit?.tag }}</small>
                  <small v-if="row.mixedReaction && hit?.reactionTag" class="damage-reaction-tag" :data-reaction="hit.reactionTag" :data-damage-element="hit.element" :data-damage-reaction="hit.reactionFamily">{{ hit.reactionTag }}</small>
                </button>
                <span v-else class="yh-amount damage-value" :data-damage-element="hit?.element" :data-damage-tone="damageTone(hit)">{{ format(hit,value) }}</span>
              </td>
            </tr>
          </template>
        </tbody>
      </table>
    </div>
  </section>

  <section v-if="active && base" class="y-panel ca-out" aria-label="对比结果">
    <div class="ca-title y-between"><h3>{{ avatar && !active.mixedReaction ? active.short : active.title }}<small v-if="active.formTag" class="damage-form-tag">{{ active.formTag }}</small><small v-if="active.tag && active.tag !== active.reactionTag && !active.mixed">{{ active.tag }}</small>
      <small v-if="active.reactionTag && !active.mixedReaction" class="damage-reaction-tag" :data-reaction="active.reactionTag" :data-damage-element="active.element" :data-damage-reaction="active.reactionFamily">{{ active.reactionTag }}</small></h3>
      <AppSelect v-if="!active.support" class="ca-pick" compact fit-options search-mode="off" :model-value="display.metric" label="伤害类型"
        :options="damageMetricOptions" @change="display={...display,metric:$event}" />
    </div>
    <div aria-live="polite">
      <NuxtLink v-for="{item,value,caption,hit} in scores" :key="item.key" class="y-score" :class="{'y-topscore':value === high}"
        :to="item.to ?? damageLink(uid,'single',[item.key],avatar)">
        <ArchiveImage v-if="item.weapon?.image" :src="item.weapon.image" class="y-pic" alt="" />
        <b>{{ item.name }}</b><strong class="yh-amount damage-value" :data-damage-element="value == null ? undefined : hit?.element"
          :data-damage-tone="value == null || hit?.support ? undefined : damageTone(hit)"
          :data-damage-reaction="value == null ? undefined : hit?.reactionFamily">{{ value == null ? (hit?.noCrit ? '不可暴击' : '不适用') : format(hit,value) }}</strong>
        <small>{{ caption || item.weapon?.name }}<span v-if="active.mixedReaction && hit?.reactionTag"
          class="damage-reaction-tag" :data-reaction="hit.reactionTag" :data-damage-element="hit.element" :data-damage-reaction="hit.reactionFamily">{{ hit.reactionTag }}</span></small>
        <span v-if="item.key === base.item.key" class="y-delta y-muted">基准</span>
        <span v-else class="y-delta" :class="{'y-up':value!=null && base.value!=null && value>base.value,'y-down':value!=null && base.value!=null && value<base.value}">
          {{ diff(value,base.value) }}
        </span>
        <span class="y-svg"><i class="chevron" /></span>
        <span aria-hidden="true" class="y-track"><span :style="{width:100*(value ?? 0)/high+'%'}"></span></span>
      </NuxtLink>
    </div>
    <div class="ca-base y-between">
      <small>对比基准 <button v-if="avatar" type="button" @click="absolute=!absolute">{{ absolute ? '切为百分比' : '切为差值' }}</button></small>
      <AppSelect class="ca-pick" compact fit-options search-mode="off" :model-value="base.item.key" label="对比基准"
        :options="baseOptions" @change="display={...display,base:$event}" />
    </div>
  </section>
  <div v-if="supportDetail" class="damage-single">
    <DamageSupportDetails v-bind="supportDetail" @close="inspecting=undefined" />
  </div>
</template>

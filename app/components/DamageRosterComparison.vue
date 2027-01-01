<script setup lang="ts">
import { computed, shallowRef, toRaw } from 'vue'
import type { LoadoutProfile } from '~/calculator/loadout'
import type { Scene } from '~/calculator/damage/contract'
import type { DamageLine } from '~/calculator/damage/settle'
import { isSkillEffect, supportColumn, supportElement } from '~/calculator/damage/support/view'
import type { SupportRow } from '~/calculator/damage/support/types'
import { evaluateForms } from '~/calculator/damage/forms'
import { highlightIds, hitCountSuffix } from '~/calculator/damage/config/highlights'
import { extraReactions, reactionFamilyNames, reactionTitle, reactionView } from '~/calculator/damage/reaction-view'
import { attackLabels, auraNames, elementNames, isPilot } from '~/calculator/damage/scene'
import { trialScene, unionRows } from '~/calculator/damage/trial'
import { damageNames, type ComparisonItem, type DamageMetric } from '~/calculator/ganyu/damage-report'
import '~/calculator/ganyu/report.css'
import '~/calculator/ganyu/single.css'

const props = defineProps<{
  profile: LoadoutProfile
  uid: string
  items: ComparisonItem[]
}>()
const scene = defineModel<Scene>('scene', {required:true})
const display = defineModel<{tab:string; hit:string; metric:DamageMetric; base:string}>('display', {required:true})
const initial = toRaw(scene.value)
const avatar = props.profile.character.key
const selected = shallowRef<{index:number; id:string}>()
const reports = computed(() => props.items.map(item => evaluateForms(props.profile,{ ...item.build!, name:item.name },scene.value)))
const rows = computed(() => unionRows(reports.value))
const detail = computed(() => {
  if (!selected.value) return
  const { index, id } = selected.value
  const report = reports.value[index]
  if (!report) return
  const basis = reports.value[Math.max(0,props.items.findIndex(item => item.key === display.value.base))]
  const baseline = basis !== report ? basis : undefined
  const choices = baseline ? unionRows([report,baseline]) : report.rows
  const row = choices.find(hit => hit.id === id)
  if (row) return {report, baseline, row, rows:choices, comparing:!!baseline}
})
const notes = computed(() => [...new Set(reports.value.flatMap(report => report.notes))])
const groups = computed(() => {
  const available = reports.value.flatMap(report => report.controls.map(c => c.group))
  const sections: [string,string][] = [
    ['actor',props.profile.character.name], ['weapon','武器'], ['artifact','圣遗物'],
    ['party','队伍'], ['reaction','附着与元素反应'],
  ]
  return sections.filter(([group]) => {
    if (group === 'reaction') return reports.value.some(report =>
      report.reactionNotes.length || report.rows.some(row => row.split === 'reaction') ||
      report.controls.some(c => c.group === 'reaction' && c.key !== 'superconduct' && !c.key.startsWith('enemy.')))
    return group !== 'weapon' && group !== 'artifact' || available.includes(group)
  })
})
const highlights = computed(() => highlightIds(reports.value))
function inTab(row: DamageLine, tab: string) {
  if (row.split) return false
  if (tab === 'main') return highlights.value.has(row.id)
  return tab === row.group
}
const element = supportElement(props.profile.character.element)
const support = computed(() => reports.value.flatMap(report => report.support))
function includesEffect(row: SupportRow, key: string) {
  return isSkillEffect(row) && (key === 'main' ? !!row.main : row.group === key)
}
const tabs = computed(() => Object.fromEntries(
  Object.entries(attackLabels)
    .filter(([key]) => rows.value.some(row => inTab(row,key)) || support.value.some(row => includesEffect(row,key))),
))
const tab = computed(() => Object.hasOwn(tabs.value,display.value.tab) ? display.value.tab : Object.keys(tabs.value)[0]!)
const extras = computed(() => extraReactions(
  reports.value, new Set(rows.value.filter(row=>inTab(row,tab.value)).map(row=>row.id)),
))
function elements(row: DamageLine) {
  return [row.element]
}
function summary(id?: string) {
  if (support.value.some(row => row.id === id)) return '按各配装的面板与天赋计算'
  const active = reports.value.flatMap(report => report.rows.filter(row => row.id === id))
  const types = [...new Set(active.flatMap(elements))]
  const resistances = types.map(el => {
    const name = el === 'physical' ? '物' : elementNames[el]
    return name + (scene.value.immune[el] ? '免疫' : '抗 ' + scene.value.resistance[el] + '%')
  })
  const auras = new Set(active.map(row => row.details.aura))
  const aura = auras.size > 1 ? '分段附着' : auraNames[[...auras][0] ?? scene.value.aura]
  return ['Lv.'+scene.value.level,...resistances,aura].join(' · ')
}
function present(row: DamageLine) {
  const reaction = reactionView(row)
  const kinds = [...new Set(elements(row).map(e => damageNames[e]))]
  const kind = reaction.reactionFamily ? reactionFamilyNames[reaction.reactionFamily] : kinds.join('＋')
  const tag = [kind, row.noCrit ? '不可暴击' : ''].filter(Boolean).join(' · ')
  return {
    id:row.id, group:row.group, formTag:row.split ? undefined : row.formTag, short:extras.value.get(row.id) ?? reactionTitle(row) + hitCountSuffix(row), title:row.label + hitCountSuffix(row), element:row.element, tag, kind, noCrit:row.noCrit, ...reaction,
    expected:row.expected, crit:row.crit, split:row.split,
  }
}
const columns = computed(() => reports.value.map((report,index) => {
  const item = props.items[index]!
  const weapon = props.profile.weaponById.get(report.build.weaponId)!
  return {
    item: {...item, weapon},
    caption: weapon.name+' · 精'+report.build.refinement+' · '+(item.artifacts || '无套装效果'),
    rows: [
      ...report.rows.filter(row => inTab(row,tab.value) || extras.value.has(row.id)).map(present),
      ...report.support.filter(row => includesEffect(row,tab.value)).map(row => supportColumn(row,element)),
    ],
  }
}))
function show(index:number, id:string) { selected.value = {index,id} }
function reset(group:string) {
  scene.value = trialScene(scene.value,initial,[group])
}
</script>

<template>
  <small v-if="!isPilot(avatar)" class="ca-notice">各配装按自身的天赋、命座和装备结算，未解锁的条件不生效。</small>
  <DamageCompareView :uid="uid" :avatar="avatar" :tabs="tabs" :tab="tab" :columns="columns"
    v-model:display="display" @detail="show">
    <template #summary="{ active }">{{ summary(active?.id) }}</template>
    <template #default>
      <DamageConditions compare category="enemy" :reports="reports" v-model:scene="scene" />
      <div class="ca-reset">
        <button type="button" @click="reset('enemy')">还原敌人</button>
        <button type="button" @click="scene=initial">全部重置</button>
      </div>
      <template v-for="[group,title] in groups" :key="group">
        <h3 class="y-between">{{ title }}<button type="button" @click="reset(group)">还原本项</button></h3>
        <small v-if="group==='weapon' || group==='artifact'">{{ scene.fullBuffs ? '各套装优先使用已保存的设置，未设置的常用增益默认开启。' : '未调整的条件沿用各套装的已保存设置。' }}</small>
        <DamageConditions compare :category="group" :reports="reports" v-model:scene="scene" />
      </template>
    </template>
  </DamageCompareView>
  <details v-if="notes.length" class="ca-notes">
    <summary>计算说明（{{ notes.length }}）</summary>
    <p v-for="note in notes" :key="note">{{ note }}</p>
  </details>
  <div v-if="detail && selected" class="damage-single">
    <DamageBreakdown v-bind="detail" @select="show(selected.index,$event)" @close="selected=undefined" />
  </div>
</template>

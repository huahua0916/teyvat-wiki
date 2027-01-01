<script setup>
import { rosterSession } from '~/calculator/damage/single.js'

const props = defineProps({ profile: Object, build: Object })
const scene = defineModel('scene', { required: true })
const adapter = rosterSession(props.profile)
const rawRows = hits => hits.filter(hit => !hit.support).map(hit => hit.raw)
const findRow = (id, result, baseline) =>
  result.rows.find(row => row.id === id) ?? baseline.rows.find(row => row.id === id)
</script>

<template>
  <DamageSingle :profile="profile" :adapter="adapter" :build="build" v-model:setup="scene">
    <template #conditions="{ tab, result, baseline, initial, now, partyText, adjust }">
      <DamageConditions
        v-if="!['sim', 'weapon', 'artifact'].includes(tab)"
        :category="tab"
        :reports="tab === 'party' || tab === 'enemy' ? [result, baseline] : [result]"
        :baseline="baseline"
        :initial="initial.scene"
        :scene="now.scene"
        :party-text="partyText"
        @update:scene="adjust('scene', null, $event)"
      />
      <p v-if="tab === 'actor' && result.notes.length" class="passive-note">{{ result.notes.join(' ') }}</p>
    </template>
    <template #details="{ detail, hits, result, baseline, comparing, sim, rolls, select, close }">
      <DamageBreakdown
        :key="detail"
        :row="findRow(detail, result, baseline)"
        :rows="rawRows(hits)"
        :report="result"
        :baseline="baseline"
        :comparing="comparing"
        :sim="sim"
        :rolls="rolls"
        @select="select"
        @close="close"
      />
    </template>
  </DamageSingle>
</template>

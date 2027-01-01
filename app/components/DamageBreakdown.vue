<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import DamageDetails from './DamageDetails.vue'
import type { Report } from '~/calculator/damage/evaluate'
import type { DamageLine } from '~/calculator/damage/settle'
import { breakdownTrace } from '~/calculator/damage/breakdown'
import type { trialRolls } from '~/calculator/ganyu/damage-trial'

const props = defineProps<{
  row: DamageLine
  report: Report
  baseline?: Report
  rows?: DamageLine[]
  sim?: boolean
  comparing?: boolean
  rolls?: ReturnType<typeof trialRolls>
}>()
const emit = defineEmits<{ close: [], select: [id: string] }>()
// The comparison page can also open this dialog without owning a selected row.
const selected = ref(props.row.id)
watch(() => props.row.id, id => { selected.value = id })
function select(id: string) {
  selected.value = id
  emit('select', id)
}
const active = computed(() => props.report.rows.find(row => row.id === selected.value)
  ?? props.baseline?.rows.find(row => row.id === selected.value) ?? props.row)
const trace = computed(() => breakdownTrace(
  active.value, props.report, props.baseline && (props.comparing || props.sim) ? props.baseline : undefined,
  props.rows ?? props.report.rows, !!props.sim, props.rolls,
))
</script>

<template>
  <DamageDetails
    :key="active.id"
    :id="active.id"
    :trace="trace"
    :rows="rows ?? report.rows"
    :enemy="report.scene"
    :comparing="trace.compare"
    :sim="sim"
    :rolls="rolls"
    @close="$emit('close')"
    @select="select"
  />
</template>

<script setup lang="ts" generic="T extends { key: string; label: string }">
import { conditionList, type ConditionLinks, type Subcondition } from '~/calculator/damage/condition-list'

const props = defineProps<{ rows: readonly T[]; links: ConditionLinks }>()
defineSlots<{
  default(props: { row: T; sub?: Subcondition; expanded: boolean }): unknown
  benefits?(props: { rows: T[] }): unknown
}>()
const groups = computed(() => conditionList(props.rows, props.links))
</script>

<template>
  <template v-for="{ main, grouped, rows: fields } in groups" :key="main.key">
    <!-- Keep the main control mounted when its children appear or disappear. -->
    <div v-if="grouped" class="condition-group" role="group" :aria-label="main.label + '设置'" :data-condition="main.key">
      <template v-for="field in fields" :key="field.key">
        <slot :row="field" :sub="field === main ? undefined : links[field.key]" :expanded="fields.length > 1" />
      </template>
      <slot v-if="fields.length > 1" name="benefits" :rows="fields" />
    </div>
    <slot v-else :row="main" :expanded="false" />
  </template>
</template>

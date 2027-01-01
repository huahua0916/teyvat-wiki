<script setup lang="ts">
import { computed } from 'vue'
import { formatSupport, type supportHits } from '~/calculator/damage/support/view'

type Effect = ReturnType<typeof supportHits>[number]
const props = defineProps<{
  id: string
  rows: Array<Effect | { id:string, support?:undefined }>
  comparing?: boolean
  sim?: boolean
}>()
defineEmits<{close:[], select:[id:string]}>()
const options = computed(() => props.rows.filter((row):row is Effect => !!row.support))
const active = computed(() => options.value.find(r => r.id === props.id)!)
const sides = computed(() => {
  const row = active.value
  return [
    ...(props.comparing ? [{ title: props.sim ? '模拟前' : '基准', item:row.previous }] : []),
    { title: props.sim && props.comparing ? '模拟后' : '当前', item:row.vanished ? undefined : row },
  ]
})
</script>

<template>
  <DamageModal title="计算详情" class="support-detail" @close="$emit('close')">
    <AppSelect v-if="options.length > 1" label="查看效果" compact search-mode="off"
      :model-value="id" :options="options.map(r => ({ value:r.id, label:r.label }))" @change="$emit('select',$event)" />
    <b v-else>{{ active.label }}</b>
    <section v-for="{title,item} in sides" :key="title">
      <header>{{ title }}
        <span v-if="item" class="damage-value" :data-damage-element="item.element">{{ formatSupport(item.support) }}</span>
        <small v-else>无此项</small>
      </header>
      <p v-if="item">{{ item.support.note }}</p>
    </section>
  </DamageModal>
</template>

<style scoped>
section { margin-top: 12px; border-top: 1px solid var(--rule); padding-top: 10px; }
header { display:flex; justify-content:space-between; align-items:baseline; font-weight:600; }
header span { font-size:17px; font-weight:500; }
p { margin:4px 0 0; color:var(--body); font-size:13px; overflow-wrap:anywhere; }
</style>

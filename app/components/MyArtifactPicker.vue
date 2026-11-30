<script setup lang="ts">
import { slots, type OwnedArtifact } from '../domain/my-artifacts';
const props = defineProps<{
    slot: number;
}>();
const emit = defineEmits<{
    close: [
    ];
    select: [
        item: OwnedArtifact
    ];
}>();
const dialog = ref<HTMLDialogElement>();
onMounted(() => dialog.value?.showModal());
onBeforeUnmount(() => dialog.value?.close());
</script>
<template><dialog ref="dialog" class="artifact-picker" aria-labelledby="artifact-picker-title" @cancel.prevent="emit('close')"><header><div><small>MY ARTIFACTS</small><h2 id="artifact-picker-title">选择{{ slots[slot] }}</h2><p>选入属性副本，试算不会修改仓库原件。</p></div><button aria-label="关闭圣遗物选择" @click="emit('close')">×</button></header><MyArtifactInventory :pick-slot="slot" @select="emit('select',$event)"/></dialog></template>
<style scoped>
.artifact-picker{width:min(1040px,calc(100vw - 24px));max-height:88dvh;border:1px solid #dce3d3;border-radius:14px;padding:20px;color:var(--ink);background:#f9faf4;overflow:auto}.artifact-picker::backdrop{background:#233b3266;backdrop-filter:blur(3px)}header{display:flex;justify-content:space-between;align-items:center;gap:12px}header small{font-size:9px;letter-spacing:2px;color:#8c9b7c}h2{font-size:24px;margin:6px 0}header p{font-size:12px;color:#829171;margin:0}header button{border:0;background:#edf2e7;width:36px;height:36px;border-radius:50%;font-size:22px;color:var(--green);cursor:pointer}@media(max-width:650px){.artifact-picker{padding:14px;max-height:90dvh}}
</style>

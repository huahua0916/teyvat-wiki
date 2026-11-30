<script setup lang="ts">
import { lockCollectionScroll } from "../services/collection-scroll-lock";
defineProps<{ title: string; description?: string; busy?: boolean }>();
const emit = defineEmits<{ close: [] }>();
const dialog = ref<HTMLDialogElement>();
const titleId = useId();
let trigger: HTMLElement | null = null;
let unlock: (() => void) | undefined;
onMounted(() => {
  trigger = document.activeElement as HTMLElement;
  unlock = lockCollectionScroll();
  dialog.value?.showModal();
});
onBeforeUnmount(() => {
  dialog.value?.close();
  unlock?.();
  trigger?.focus({ preventScroll: true });
});
</script>
<template>
  <dialog ref="dialog" class="collection-dialog" :aria-labelledby="titleId" @cancel.prevent="!busy && emit('close')">
    <header><div><h2 :id="titleId">{{ title }}</h2><p v-if="description">{{ description }}</p></div><button type="button" :disabled="busy" aria-label="关闭弹窗" @click="emit('close')">×</button></header>
    <div class="collection-dialog-body"><slot /></div>
    <footer v-if="$slots.footer"><slot name="footer" /></footer>
  </dialog>
</template>
<style scoped>
.collection-dialog{box-sizing:border-box;width:min(880px,calc(100vw - 24px));max-height:90dvh;padding:0;border:1px solid #dce3d3;border-radius:14px;color:var(--ink);background:#fbfcf7;overflow:hidden}.collection-dialog[open]{display:flex;flex-direction:column}.collection-dialog::backdrop{background:#233b3266;backdrop-filter:blur(3px)}header{display:flex;justify-content:space-between;gap:12px;padding:18px 20px 12px;border-bottom:1px solid #e2e7d9;flex-shrink:0}h2{font-size:24px;margin:0}header p{font-size:12px;color:#7a8a70;margin:5px 0 0}header button{flex-shrink:0;width:34px;height:34px;border:0;border-radius:50%;background:#edf2e7;color:var(--green);font-size:22px;cursor:pointer}.collection-dialog-body{padding:16px 20px;overflow:auto;overscroll-behavior:contain}footer{padding:12px 20px;border-top:1px solid #e2e7d9;display:flex;justify-content:flex-end;gap:8px;flex-shrink:0}@media(max-width:650px){header{padding:14px}h2{font-size:21px}.collection-dialog-body{padding:12px}footer{padding:12px}}
</style>

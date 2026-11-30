<script setup lang="ts">
import { artifactCatalog, slots, statLabels, type OwnedArtifact } from '../domain/my-artifacts';
const props = defineProps<{ item: OwnedArtifact; busy?: boolean; error?: string }>();
const emit = defineEmits<{ close: []; confirm: [] }>();
const dialog = ref<HTMLDialogElement>();
const cancel = ref<HTMLButtonElement>();
const set = computed(() => artifactCatalog.find(set => set.id === props.item.set)!);
const piece = computed(() => set.value.pieces[props.item.slot]);
let trigger: HTMLElement | null = null;
function dismiss() { if (!props.busy) emit('close'); }
onMounted(() => {
  trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  dialog.value?.showModal();
  cancel.value?.focus({ preventScroll: true });
});
onBeforeUnmount(() => {
  dialog.value?.close();
  if (trigger?.isConnected) trigger.focus({ preventScroll: true });
});
</script>

<template>
  <Teleport to="body">
    <dialog ref="dialog" class="artifact-delete-dialog" aria-labelledby="artifact-delete-title" aria-describedby="artifact-delete-description" :aria-busy="busy" @cancel.prevent="dismiss" @click="event => event.target === dialog && dismiss()">
      <header>
        <h2 id="artifact-delete-title">删除这件圣遗物？</h2>
        <button class="close-button" :disabled="busy" aria-label="关闭删除确认" @click="dismiss">×</button>
      </header>
      <div class="delete-piece">
        <ArchiveImage :src="piece?.image || ''" :alt="piece?.name || set.name" />
        <div><strong>{{ piece?.name || set.name }}</strong><p>{{ set.name }}</p><small>{{ slots[item.slot] }} · {{ item.rarity }} 星 · +{{ item.level }}</small></div>
      </div>
      <p class="delete-main">{{ statLabels[item.main.stat] }} <strong>{{ item.main.value }}</strong></p>
      <p id="artifact-delete-description">删除后无法撤销。已选入计算器的属性副本不受影响。</p>
      <p v-if="error" class="delete-error" role="alert">{{ error }}</p>
      <footer>
        <button ref="cancel" autofocus :disabled="busy" @click="dismiss">保留</button>
        <button class="confirm-delete" :disabled="busy || item.locked" @click="emit('confirm')">{{ busy ? '删除中…' : '确认删除' }}</button>
      </footer>
    </dialog>
  </Teleport>
</template>

<style scoped>
.artifact-delete-dialog { width: min(380px, calc(100vw - 32px)); max-height: calc(100dvh - 40px); margin: auto; padding: 22px; overflow: auto; border: 1px solid #dce3d3; border-radius: 16px; background: #fffef9; color: var(--ink); box-shadow: 0 20px 70px #203b3326; }
.artifact-delete-dialog::backdrop { background: #233b3255; backdrop-filter: blur(2px); }
header { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
h2 { font-size: 20px; margin: 0; }
button { min-height: 42px; border: 1px solid #d7dfce; border-radius: 8px; padding: 8px 14px; background: transparent; color: var(--green); font: inherit; font-size: 12px; cursor: pointer; }
button:disabled { opacity: .45; cursor: not-allowed; }
button:focus-visible { outline: 2px solid #7c997f; outline-offset: 3px; }
.close-button { min-height: 32px; width: 32px; padding: 0; border: 0; font-size: 22px; }
.delete-piece { display: flex; align-items: center; gap: 12px; margin: 18px 0 10px; padding: 12px; border-radius: 10px; background: #f1f3e9; }
.delete-piece :deep(img) { width: 52px; height: 52px; object-fit: contain; }
.delete-piece strong { font-size: 14px; }
.delete-piece p { margin: 4px 0; font-size: 11px; color: #718264; }
.delete-piece small { font-size: 10px; color: #849176; }
.delete-main { display: flex; justify-content: space-between; font-size: 12px; color: #61785c; margin: 10px 0 14px; }
#artifact-delete-description { margin: 0; font-size: 12px; line-height: 1.8; color: #7c8871; }
.delete-error { font-size: 12px; color: #a1483d; line-height: 1.7; }
footer { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-top: 20px; }
.confirm-delete { background: #a85849; border-color: #a85849; color: #fff; }
.confirm-delete:hover:not(:disabled) { background: #954839; }
@media(max-width:650px) { .artifact-delete-dialog { padding: 18px; } footer button { min-height: 44px; } }
</style>

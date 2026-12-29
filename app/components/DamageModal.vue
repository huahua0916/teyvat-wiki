<script setup>
import { onMounted, onBeforeUnmount, ref } from 'vue';
defineProps({ title: String });
const emit = defineEmits(['close']);
const dialog = ref();
onMounted(() => dialog.value.showModal());
onBeforeUnmount(() => dialog.value?.close());
function outside(e) {
  if (e.target !== dialog.value) return;
  const r = dialog.value.getBoundingClientRect();
  if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) emit('close');
}
</script>
<template>
  <dialog ref="dialog" class="base-dialog" :aria-label="title" @click="outside" @cancel.prevent="$emit('close')">
    <div class="base-heading">
      <h3>{{ title }}</h3>
      <slot name="heading" /><button :aria-label="'关闭' + title" @click="$emit('close')">
        <svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18" /></svg>
      </button>
    </div>
    <div class="base-body"><slot /></div>
    <slot name="footer" />
  </dialog>
</template>

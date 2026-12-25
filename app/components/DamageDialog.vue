<script setup>
import { ref, onMounted, onBeforeUnmount } from 'vue';
defineProps({ label: { type: String, required: true } });
defineEmits(['dismiss']);
const modal = ref();
onMounted(() => modal.value.showModal());
onBeforeUnmount(() => modal.value?.close());
</script>

<template>
  <dialog
    class="bow-shade"
    ref="modal"
    :aria-labelledby="label"
    @cancel.prevent="$emit('dismiss')"
    @click.self="$emit('dismiss')"
  >
    <slot />
  </dialog>
</template>

<script setup lang="ts">
defineProps<{title:string; icon:string; name?:string; busy?:boolean}>();
const emit = defineEmits<{close:[]}>();
const dialog = ref<HTMLDialogElement>();
onMounted(() => dialog.value?.showModal());
onBeforeUnmount(() => dialog.value?.close());
</script>

<template>
  <dialog ref="dialog" id="yr-window" aria-labelledby="yr-title" autofocus
    @cancel.prevent="!busy && emit('close')" @click.self="!busy && emit('close')">
    <header class="yr-window-head">
      <svg aria-hidden="true"><use :href="'#yr-'+icon"/></svg>
      <h2 id="yr-title">{{ title }}</h2>
      <span v-if="name" id="yr-picked-name" aria-live="polite">{{ name }}</span>
      <button type="button" id="yr-dismiss" aria-label="关闭" :disabled="busy" @click="emit('close')">
        <svg aria-hidden="true"><use href="#yr-close"/></svg>
      </button>
    </header>
    <slot/>
  </dialog>
</template>

<script setup lang="ts">
const props = defineProps<{ src: string; alt: string; eager?: boolean }>();
const imageUrl = usePublicImageUrl();
const failed = ref(false);
watch(
  () => props.src,
  () => {
    failed.value = false;
  },
);
</script>
<template>
  <img
    v-if="src && !failed"
    :src="imageUrl(src)"
    :alt="alt"
    :loading="eager ? 'eager' : 'lazy'"
    decoding="async"
    @error="failed = true"
  />
  <span
    v-else
    class="image-placeholder"
    :aria-label="`${alt}，暂无图片`"
    role="img"
    >✧</span
  >
</template>

<script setup lang="ts">
const props = defineProps<{ src: string; alt: string; eager?: boolean }>();
const imageUrl = usePublicImageUrl();
const format = ref<"webp" | "original" | "failed">("webp");
const original = computed(() => imageUrl(props.src));
const url = computed(() => format.value === "webp" ? imageUrl(props.src, "webp") : original.value);
watch(
  () => props.src,
  () => {
    format.value = "webp";
  },
);
function retryOriginal() {
  format.value = url.value === original.value ? "failed" : "original";
}
</script>
<template>
  <img
    v-if="src && format !== 'failed'"
    :src="url"
    :alt="alt"
    :loading="eager ? 'eager' : 'lazy'"
    decoding="async"
    @error="retryOriginal"
  />
  <span
    v-else
    class="image-placeholder"
    :aria-label="`${alt}，暂无图片`"
    role="img"
    >✧</span
  >
</template>

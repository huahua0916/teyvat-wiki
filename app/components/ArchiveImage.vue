<script setup lang="ts">
import exceptions from "#build/card-widths.json";
const props = defineProps<{ src: string; alt: string; eager?: boolean; card?: boolean }>();
const imageUrl = usePublicImageUrl();
const format = ref<"webp" | "original" | "failed">("webp");
const original = computed(() => imageUrl(props.src));
const url = computed(() => format.value === "webp" ? imageUrl(props.src, "webp") : original.value);
const srcset = computed(() => {
  if (import.meta.dev || !props.card || format.value !== "webp" || !/^\/images\/.+\.(png|webp)$/i.test(props.src)) return undefined;
  const width = (exceptions as Record<string, number>)[props.src] ?? 256;
  const candidates = ([96, 160, 320] as const).filter(size => size < width)
    .map(size => `${imageUrl(props.src, size)} ${size}w`);
  return [...candidates, `${url.value} ${width}w`].join(", ");
});
watch(
  () => props.src,
  () => {
    format.value = "webp";
  },
);
function retryOriginal() {
  format.value = format.value === "webp" && (srcset.value || url.value !== original.value) ? "original" : "failed";
}
</script>
<template>
  <img
    v-if="src && format !== 'failed'"
    :src="url"
    :srcset="srcset"
    :sizes="srcset ? 'auto, (max-width: 760px) 24vw, (max-width: 1100px) 23vw, 208px' : undefined"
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

<script setup lang="ts">
const props = defineProps<{ src: string; alt: string; eager?: boolean }>();
const tile = useMaterialSprite(() => props.src);
const failed = ref("");
const image = useTemplateRef<HTMLImageElement>("image");
function useOriginal(element: HTMLImageElement) {
  failed.value = element.getAttribute("src") ?? "";
}
onMounted(() => {
  // The preloaded sheet may have failed before hydration attached the error listener.
  if (image.value?.complete && image.value.currentSrc && !image.value.naturalWidth) useOriginal(image.value);
});
</script>

<template>
  <span v-if="tile && failed !== tile.url" class="material-sprite">
    <img ref="image" :key="tile.url" :src="tile.url" :style="tile.style" :alt="alt"
      :loading="eager ? 'eager' : 'lazy'" decoding="async" @error="useOriginal($event.currentTarget as HTMLImageElement)" />
  </span>
  <ArchiveImage v-else :src="src" :alt="alt" :eager="eager" />
</template>

<style scoped>
.material-sprite { position: relative; display: inline-block; overflow: hidden; }
.material-sprite > img { position: absolute; max-width: none; max-height: none; pointer-events: none; }
</style>

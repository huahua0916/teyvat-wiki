<script setup lang="ts">
import type { ArchiveSprite } from "~/types";
defineProps<{ src: string; alt: string; eager?: boolean; sprite?: ArchiveSprite & { url: string } }>();
</script>

<template>
  <span v-if="sprite?.views[src]" class="detail-sprite-image" :role="alt ? 'img' : undefined"
    :aria-label="alt || undefined" :aria-hidden="alt ? undefined : true">
    <svg :viewBox="sprite.views[src]" aria-hidden="true">
      <image :href="sprite.url" :width="sprite.width" :height="sprite.height" />
    </svg>
  </span>
  <ArchiveImage v-else :src="src" :alt="alt" :eager="eager" />
</template>

<style scoped>
.detail-sprite-image { display: inline-block; }
svg { display: block; width: 100%; height: 100%; overflow: hidden; }
</style>

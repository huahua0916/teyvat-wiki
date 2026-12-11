<script setup lang="ts">
import type { Kind, ResourceKind } from "~/types";

defineProps<{ kind: Kind | ResourceKind; name: string; image?: string; pending: boolean }>();
defineEmits<{ retry: [] }>();
</script>
<template>
  <article class="detail-page has-quick-nav" :data-page-pending="pending ? '' : undefined">
    <DetailQuickNav :kind="kind" :title="name" />
    <div class="empty-state">
      <MaterialSpriteImage v-if="image && kind === 'materials'" class="entry-preview" :src="image" alt="" eager />
      <ArchiveImage v-else-if="image" class="entry-preview" :src="image" alt="" eager />
      <h1>{{ name }}</h1>
      <p role="status">{{ pending ? "正在加载详情…" : "资料暂时无法读取。" }}</p>
      <button v-if="!pending" type="button" class="secondary-button" @click="$emit('retry')">重新加载</button>
    </div>
  </article>
</template>

<style scoped>
.entry-preview { width: 64px; height: 64px; object-fit: contain; }
</style>

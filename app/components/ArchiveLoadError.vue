<script setup lang="ts">
import type { Kind, ResourceKind } from "~/types";

defineProps<{ kind: Kind | ResourceKind; name: string; pending: boolean }>();
defineEmits<{ retry: [] }>();
</script>
<template>
  <article class="detail-page has-quick-nav">
    <DetailQuickNav :kind="kind" :title="name" />
    <div class="empty-state" aria-live="polite">
      <h1>{{ name }}</h1>
      <p>{{ pending ? "正在重新加载资料…" : "资料暂时无法读取。" }}</p>
      <button type="button" class="secondary-button" :disabled="pending" @click="$emit('retry')">重新加载</button>
    </div>
  </article>
</template>

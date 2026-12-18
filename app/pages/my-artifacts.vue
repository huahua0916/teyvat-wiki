<script setup lang="ts">
useSeoMeta({title:'我的圣遗物 · 月海亭', robots:'noindex, nofollow'});
const route = useRoute();
const managing = computed(() => route.query.view === 'manage');
</script>

<template>
  <div class="my-artifacts-page has-quick-nav tool-page">
    <DetailQuickNav section="tools" :title="managing ? '圣遗物管理与备份' : '我的圣遗物'" hide-tool-links/>
    <Suspense :timeout="0">
      <ClientOnly v-if="managing"><LazyMyArtifactInventory/></ClientOnly>
      <LazyArtifactWarehouse v-else/>
      <template #fallback><div data-page-pending aria-busy="true"/></template>
    </Suspense>
  </div>
</template>

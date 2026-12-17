<script setup lang="ts">
useSeoMeta({title:'我的角色 · 月海亭', robots:'noindex, nofollow'});
const route = useRoute();
const plans = computed(() => !route.query.uid && (route.query.view === 'plans' || !!route.query.character));
</script>

<template>
  <div>
    <Suspense :timeout="0">
      <LazyCharacterPlanLibrary v-if="plans"/>
      <LazyCharacterShowcaseLibrary v-else/>
      <template #fallback>
        <div class="has-quick-nav tool-page" data-page-pending>
          <DetailQuickNav section="tools" title="我的角色" :hide-tool-links="!plans" />
          <p role="status">正在加载{{ plans ? '角色方案' : '角色展柜' }}…</p>
        </div>
      </template>
    </Suspense>
  </div>
</template>

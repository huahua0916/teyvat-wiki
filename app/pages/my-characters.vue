<script setup lang="ts">
useSeoMeta({title:'我的角色 · 提瓦特图鉴', robots:'noindex, nofollow'});
const route = useRoute();
const plans = computed(() => !route.query.uid && (route.query.view === 'plans' || !!route.query.character));
</script>

<template>
  <div>
    <LazyCharacterPlanLibrary v-if="plans"/>
    <CharacterShowcaseLibrary v-else/>
  </div>
</template>

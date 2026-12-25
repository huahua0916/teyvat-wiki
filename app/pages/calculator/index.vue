<script setup lang="ts">
import { legacyCalculatorLink } from '~/utils/character-tools';
import { loadoutCharacters } from '~/calculator/loadout';
definePageMeta({
  middleware: [to => {
    const target = legacyCalculatorLink(to.query);
    if (target) return navigateTo(target, { replace: true });
    const { uid, sets } = to.query;
    const query: Record<string,string> = {};
    if (typeof uid === 'string' && /^\d{9,10}$/.test(uid)) {
      query.uid = uid;
      if (typeof sets === 'string' && loadoutCharacters.some(c => c.key === sets)) query.sets = sets;
    }
    if (Object.keys(to.query).some(key => to.query[key] !== query[key]))
      return navigateTo({path:'/calculator', query}, { replace: true });
  }],
});
const route = useRoute();
useSeoMeta({title:'伤害计算 · 月海亭', robots:'noindex, nofollow'});
</script>

<template>
  <ClientOnly>
    <LoadoutSetList v-if="route.query.uid && route.query.sets" :key="route.fullPath"
      :uid="String(route.query.uid)" :avatar="String(route.query.sets)" damage />
    <LoadoutDirectory v-else damage />
    <template #fallback><p data-page-pending role="status">正在读取展柜…</p></template>
  </ClientOnly>
</template>

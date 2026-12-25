<script setup lang="ts">
import { loadoutQuery, loadoutsPath } from '~/utils/character-tools';
import { loadoutCharacters } from '~/calculator/loadout';
import LoadoutSetList from '~/components/LoadoutSetList.vue';

definePageMeta({
  middleware: [to => {
    const query = loadoutQuery(to.query);
    if (query.sets && !loadoutCharacters.some(c => c.key === query.sets)) {
      return navigateTo({ path: loadoutsPath, query: { roster: query.roster } }, { replace: true });
    }
    if (query.character && !loadoutCharacters.some(c => c.key === query.character || c.id === query.character)) {
      return navigateTo(loadoutsPath, { replace: true });
    }
    if (to.path !== loadoutsPath || Object.keys(to.query).some(key => to.query[key] !== query[key])) {
      return navigateTo({ path: loadoutsPath, query, hash: to.hash }, { replace: true });
    }
  }],
});
const route = useRoute();
const character = computed(() => typeof route.query.character === 'string' ? route.query.character : undefined);
const sets = computed(() => typeof route.query.sets === 'string' ? route.query.sets : undefined);
const uid = computed(() => String(route.query.uid || route.query.roster || ''));
useSeoMeta({ title: '角色配装 · 月海亭', robots: 'noindex, nofollow' });
</script>

<template>
  <CharacterLoadoutWorkspace v-if="character && uid" :key="uid + '/' + character" :uid="uid" :avatar="character" />
  <LoadoutSetList v-else-if="sets" :key="route.fullPath" :avatar="sets" :uid="uid" />
  <LoadoutDirectory v-else />
</template>

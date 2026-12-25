<script setup lang="ts">
import { legacyLoadoutLink } from '~/utils/character-tools';

definePageMeta({
  middleware: [to => {
    const target = legacyLoadoutLink(to.query);
    if (target) return navigateTo(target, { replace: true });
  }],
});
useSeoMeta({ title: '我的角色 · 月海亭', robots: 'noindex, nofollow' });
</script>

<template>
  <CharacterShowcaseLibrary />
</template>

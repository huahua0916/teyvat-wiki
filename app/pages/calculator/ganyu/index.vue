<script setup lang="ts">
import { GANYU_ID } from '~/domain/my-characters';
import { legacyCalculatorLink } from '~/utils/character-tools';
import { damageLink, damageRoute } from '~/utils/damage-route';

definePageMeta({
  middleware: [to => {
    if (import.meta.prerender) return;
    const target = legacyCalculatorLink(to.query);
    if (target) return navigateTo(target, { replace: true });
    const screen = damageRoute(to.query);
    if (!screen) {
      const uid = to.query.uid;
      const fallback = typeof uid === 'string' && /^\d{9,10}$/.test(uid)
        ? {path:'/calculator', query:{uid, sets:GANYU_ID}} : '/calculator';
      // Nuxt hydrates the prerendered path before restoring the set query.
      // Only redirect if the URL is still incomplete after that restoration.
      if (import.meta.client && useNuxtApp().isHydrating) {
        const router = useRouter();
        onNuxtReady(() => {
          if (router.currentRoute.value.fullPath === to.fullPath) void router.replace(fallback);
        });
        return;
      }
      return navigateTo(fallback, { replace: true });
    }
    const canonical = damageLink(screen.uid, screen.view, [...screen.keys]);
    if (Object.keys(to.query).some(key => to.query[key] !== canonical.query[key]))
      return navigateTo(canonical, { replace: true });
  }],
});
const route = useRoute();
const screen = computed(() => damageRoute(route.query));
useSeoMeta({ title: () => screen.value?.view === 'compare' ? '甘雨 · 套装对比 · 月海亭' : '甘雨 · 单人伤害计算 · 月海亭', robots: 'noindex, nofollow' });
</script>

<template>
  <ClientOnly>
    <DamageWorkspace v-if="screen" :key="screen.uid" :uid="screen.uid" :view="screen.view" :ids="screen.keys" />
    <template #fallback><p data-page-pending role="status">正在读取套装…</p></template>
  </ClientOnly>
</template>

<script setup lang="ts">
import { GANYU_ID } from '~/domain/my-characters'
import { loadoutCharacters } from '~/calculator/loadout'
import { damageLink, damageRoute } from '~/utils/damage-route'

definePageMeta({
  middleware: [to => {
    if (import.meta.prerender) return
    const { avatar, uid } = to.query
    const screen = damageRoute(to.query)
    if (!screen || typeof avatar !== 'string' || !loadoutCharacters.some(c => c.key === avatar)) {
      const fallback = typeof uid === 'string' && /^\d{9,10}$/.test(uid)
        ? {path:'/calculator', query:{uid}} : '/calculator'
      if (import.meta.client && useNuxtApp().isHydrating) {
        const router = useRouter()
        onNuxtReady(() => {
          if (router.currentRoute.value.fullPath === to.fullPath) void router.replace(fallback)
        })
        return
      }
      return navigateTo(fallback, {replace:true})
    }
    const canonical = damageLink(screen.uid, screen.view, [...screen.keys], avatar)
    if (avatar === GANYU_ID || Object.keys(to.query).some(key => to.query[key] !== canonical.query[key]))
      return navigateTo(canonical, {replace:true})
  }],
})
const route = useRoute()
const actor = computed(() => loadoutCharacters.find(c => c.key === route.query.avatar))
const screen = computed(() => damageRoute(route.query))
useSeoMeta({title: () => (actor.value?.name || '角色') + (screen.value?.view === 'compare' ? ' · 套装对比' : ' · 单人伤害计算') + ' · 月海亭', robots:'noindex, nofollow'})
</script>

<template>
  <ClientOnly>
    <DamageWorkspace v-if="actor && screen" :key="screen.uid + '/' + actor.key" :avatar="actor.key" :uid="screen.uid" :view="screen.view" :ids="screen.keys" />
    <template #fallback><p data-page-pending role="status">正在读取套装…</p></template>
  </ClientOnly>
</template>

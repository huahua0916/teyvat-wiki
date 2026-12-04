<script setup lang="ts">
const route = useRoute();
const archiveNav = [
  { to: "/calculator", name: "伤害计算" },
  { to: "/characters", name: "角色图鉴" },
  { to: "/weapons", name: "武器图鉴" },
  { to: "/artifacts", name: "圣遗物图鉴" },
  { to: "/materials", name: "素材图鉴" },
  { to: "/enemies", name: "敌人图鉴" },
];
const hasPageBar = computed(() => /^\/(characters|weapons|artifacts|materials|enemies|my-artifacts|my-characters|calculator)(\/|$)/.test(route.path));
const isPortal = computed(
  () =>
    route.path === "/" || route.path === "/archive" || route.path === "/guide" || route.path === "/my-artifacts" || route.path === "/my-characters" || route.path === "/calculator",
);
</script>
<template>
  <div class="site-shell" :class="{ 'with-pagebar': hasPageBar }">
    <NuxtLink class="skip-link" :to="{ query: route.query, hash: '#main-content' }" replace
      >跳到主要内容</NuxtLink
    >
    <header class="site-header" :class="{ 'portal-header': isPortal }">
      <NuxtLink to="/" class="brand" aria-label="提瓦特图鉴首页"
        ><span class="brand-mark">✧</span
        ><span>提瓦特图鉴<small>TEYVAT ARCHIVE</small></span></NuxtLink
      >
      <nav v-if="!isPortal" aria-label="主导航">
        <NuxtLink
          v-for="item in archiveNav"
          :key="item.to"
          :to="item.to"
          prefetch
          prefetch-on="interaction"
          :class="{ active: route.path.startsWith(item.to) }"
          >{{ item.name }}</NuxtLink
        >
      </nav>
      <AccountButton class="header-account" />
    </header>
    <main id="main-content"><slot /></main>
    <SiteFooter v-if="route.path === '/'" />
    <AccountDialog />
  </div>
</template>

<style scoped>
.site-header {
  gap: 24px;
}
.site-header nav {
  gap: 24px;
  font-size: 13px;
}
@media (max-width: 1100px) and (min-width: 761px) {
  .site-header {
    gap: 16px;
  }
  .site-header nav {
    gap: 14px;
    font-size: 12px;
  }
  .site-header .brand {
    font-size: 18px;
    gap: 8px;
  }
  .site-header .brand-mark {
    font-size: 36px;
  }
}
@media (max-width: 760px) {
  .site-shell.with-pagebar > .site-header { display: none; }
  .site-header {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    height: auto;
    padding: 14px 0 0;
    gap: 6px 10px;
  }
  .site-header .brand {
    width: auto;
    min-width: 0;
    font-size: 16px;
    gap: 6px;
  }
  .site-header .brand-mark {
    font-size: 28px;
  }
  .site-header .brand small {
    font-size: 5px;
    letter-spacing: 1.4px;
  }
  .site-header .header-account {
    grid-column: 2;
    grid-row: 1;
  }
  .site-header nav {
    grid-column: 1 / -1;
    grid-row: 2;
    gap: 0 12px;
    font-size: 11px;
  }
  .site-header.portal-header {
    padding: 14px 0;
  }
}
</style>

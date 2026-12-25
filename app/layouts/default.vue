<script setup lang="ts">
const route = useRoute();
const isHome = computed(() => route.path === "/");
const lotusMark = useRuntimeConfig().app.baseURL + "yuehaiting/lotus.webp";
const archiveNav = [
  { to: "/calculator", name: "伤害计算" },
  { to: "/characters", name: "角色图鉴" },
  { to: "/weapons", name: "武器图鉴" },
  { to: "/artifacts", name: "圣遗物图鉴" },
  { to: "/materials", name: "素材图鉴" },
  { to: "/enemies", name: "敌人图鉴" },
];
const hasPageBar = computed(() => /^\/(characters|weapons|artifacts|materials|enemies|my-artifacts|my-characters|loadouts|calculator|wishes)(\/|$)/.test(route.path));
const isPortal = computed(
  () =>
    route.path === "/" || route.path === "/archive" || route.path === "/guide" || route.path === "/my-artifacts" || route.path === "/my-characters" || route.path === "/loadouts" || route.path === "/calculator" || route.path === "/wishes",
);
</script>
<template>
  <div class="site-shell" :class="{ 'with-pagebar': hasPageBar }">
    <NuxtLink class="skip-link" :to="{ query: route.query, hash: '#main-content' }" replace
      >跳到主要内容</NuxtLink
    >
    <header class="site-header" :class="{ 'portal-header': isPortal, 'home-masthead': isHome }">
      <NuxtLink to="/" class="brand" aria-label="月海亭首页">
        <span v-if="isHome" class="lotus-mark" aria-hidden="true">
          <img :src="lotusMark" alt="" width="30" height="30" />
        </span>
        <span v-else class="brand-mark" aria-hidden="true">✧</span>
        <span v-if="isHome" class="brand-domain">yuehaiting<span class="domain-suffix">.wiki</span></span>
        <span v-else class="brand-name">月海亭<small>yuehaiting.wiki</small></span>
      </NuxtLink>
      <nav v-if="!isPortal" aria-label="主导航">
        <NuxtLink
          v-for="item in archiveNav"
          :key="item.to"
          :to="item.to"
          prefetch
          :prefetch-on="item.to === '/characters' ? { visibility: true, interaction: true } : 'interaction'"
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
.site-header.home-masthead {
  height: 84px;
  border-bottom-color: #d7dfd6;
}
.home-masthead .brand { gap: 11px; }
.home-masthead .brand-domain {
  font: 400 21px/1.2 Georgia, "Times New Roman", serif;
  letter-spacing: .035em;
  color: #345653;
}
.lotus-mark {
  position: relative;
  flex: none;
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  border-radius: 50%;
  background: linear-gradient(155deg, #5f8386, #345c61 75%);
}
.lotus-mark::before {
  content: "";
  position: absolute;
  inset: 3px;
  border: 1px solid #d8cb9b;
  border-top-color: transparent;
  border-right-color: transparent;
  border-radius: 50%;
  transform: rotate(-22deg);
}
.lotus-mark img { width: 67%; height: 67%; object-fit: contain; }
@media (max-width: 760px) {
  .site-header.home-masthead {
    height: auto;
    padding: 8px 0 4px;
    column-gap: 5px;
    border: 0;
  }
  .home-masthead .brand {
    gap: 8px;
    min-height: 44px;
  }
  .home-masthead .brand-domain {
    font-size: 20px;
    letter-spacing: -.025em;
    color: #294e60;
    white-space: nowrap;
  }
  .home-masthead .domain-suffix {
    color: #566f7b;
    font-size: .8em;
    letter-spacing: 0;
  }
  .home-masthead .lotus-mark {
    width: 34px;
    height: 34px;
    border-radius: 10px 10px 10px 4px;
    background: linear-gradient(145deg, #668ea4, #3f6b80 78%);
  }
  .home-masthead .lotus-mark::before {
    inset: 3px;
    border: 1px solid #d7eaf196;
    border-radius: 7px 7px 7px 2px;
    transform: none;
  }
  .home-masthead .lotus-mark img { width: 75%; height: 75%; }
  .home-masthead .header-account { gap: 3px; }
  .home-masthead :deep(.account-login),
  .home-masthead :deep(.account-register) {
    min-width: 44px;
    min-height: 44px;
    padding: 0 8px;
    border: 0;
    background: transparent;
    color: #425e6c;
    font: 500 13px/1.4 var(--sans, system-ui), sans-serif;
  }
  .home-masthead :deep(.account-register) {
    position: relative;
    isolation: isolate;
    min-width: 49px;
    color: #264c61;
  }
  .home-masthead :deep(.account-register)::before {
    content: "";
    position: absolute;
    z-index: -1;
    inset: 6px 0;
    border: 1px solid #bcd2de;
    border-radius: 7px;
    background: #dfecf3;
  }
  .home-masthead :deep(.account-register:hover:not(:disabled))::before {
    background: #d1e3ee;
  }
}
</style>

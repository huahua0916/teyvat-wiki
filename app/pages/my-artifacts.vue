<script setup lang="ts">
useSeoMeta({title:'我的圣遗物 · 月海亭',robots:'noindex, nofollow'});
</script>
<template>
  <div class="my-artifacts-page has-quick-nav tool-page">
    <DetailQuickNav section="tools" title="我的圣遗物" />
    <nav class="breadcrumb" aria-label="面包屑"><NuxtLink to="/">首页</NuxtLink><span>/</span><span>我的圣遗物</span></nav>
    <header><div><p>PERSONAL COLLECTION</p><h1>我的圣遗物</h1><span>收藏每一件好词条，让下一次配装更轻松。</span></div><span class="collection-mark" aria-hidden="true">✧</span></header>
    <Suspense>
      <LazyMyArtifactInventory/>
      <template #fallback><p data-page-pending role="status">正在加载圣遗物收藏…</p></template>
    </Suspense>
  </div>
</template>
<style scoped>
.my-artifacts-page{padding:24px 0 36px}.breadcrumb{display:flex;gap:12px;font-size:11px;color:#829171;margin-bottom:20px}header{display:flex;align-items:center;justify-content:space-between;margin-bottom:12px}header p{font-size:10px;letter-spacing:2px;color:#b38a45;margin-bottom:12px}h1{font-size:32px;letter-spacing:3px;margin:0 0 8px}header div>span{font-size:12px;color:#81916f}.collection-mark{font-size:70px;color:#d1dcc1}@media(max-width:650px){.my-artifacts-page{padding-top:16px}.breadcrumb{margin-bottom:16px}h1{font-size:26px;margin-bottom:8px}header p{font-size:8px;margin-bottom:8px}.collection-mark{font-size:50px}header div>span{font-size:11px}}
</style>

<script setup lang="ts">
defineProps<{ active: 'single' | 'compare' | 'rank' }>();
const directory = useArchiveReturn('calculator');
</script>

<template>
  <nav class="calculator-mode-nav" aria-label="单人伤害工具">
    <NuxtLink :to="directory" :aria-current="active === 'single' ? 'page' : undefined">单套伤害</NuxtLink>
    <NuxtLink to="/calculator/ganyu?view=compare" :aria-current="active === 'compare' ? 'page' : undefined">套装对比</NuxtLink>
    <NuxtLink to="/calculator/ganyu?view=rank" :aria-current="active === 'rank' ? 'page' : undefined">武器拉表</NuxtLink>
  </nav>
</template>

<style scoped>
.calculator-mode-nav { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); border-bottom: 1px solid var(--line); margin: 5px 0 12px; }
.calculator-mode-nav a { display: grid; min-height: 44px; place-items: center; font-size: 13px; color: #60745f; border-bottom: 2px solid transparent; }
.calculator-mode-nav a[aria-current] { color: var(--green); font-weight: 600; border-bottom-color: currentColor; }
</style>

<script setup lang="ts">
definePageMeta({
  middleware: [to => {
    if (to.query.plan) return navigateTo({ path: '/calculator/ganyu', query: to.query, hash: to.hash }, { replace: true });
  }],
});
const calculatorRoutes = { '10000037': '/calculator/ganyu' };
</script>

<template>
  <CatalogPage kind="characters" :calculator-routes="calculatorRoutes" />
</template>

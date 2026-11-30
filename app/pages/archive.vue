<script setup lang="ts">
const route = useRoute();
// Redirect on the client so static hosting preserves old search query strings.
onMounted(() => {
  void navigateTo(
    { path: "/", query: route.query, hash: "#archive" },
    { replace: true },
  );
});
useSeoMeta({ robots: "noindex" });
</script>
<template><div /></template>

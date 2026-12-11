<script setup lang="ts">
import { corePack } from "#build/talent-sprites.json";
onMounted(() => { void preloadCharacterCores(corePack); });
</script>

<template><CatalogPage kind="characters" /></template>

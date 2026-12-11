<script setup lang="ts">
import files from "#build/artifact-sprites.json";
const sprite = useDetailSprite(files, "artifact-sprites");
</script>

<template><DetailPage kind="artifacts" :sprite-source="sprite" /></template>

<script setup lang="ts">
import { files } from "#build/talent-sprites.json";
const sprite = useDetailSprite(files, "talent-sprites");
</script>

<template><DetailPage kind="characters" :sprite-source="sprite" /></template>

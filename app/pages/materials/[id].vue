<script setup lang="ts">
import { isEnemyDropFamily } from "~/utils/enemy-drop-family";

definePageMeta({ key: route => route.path });
const route = useRoute();
const familyByMaterialId = materialFamilyIndex();
const family = familyByMaterialId.get(String(route.params.id));
</script>
<template>
  <EnemyDropSeriesPage v-if="family && isEnemyDropFamily(family)" :family="family" />
  <GradedMaterialDetail v-else-if="isGradedMaterialFamily(family)" :family="family" />
  <ResourceDetailPage v-else kind="materials" />
</template>

<style src="~/assets/material-detail-desktop.css"></style>

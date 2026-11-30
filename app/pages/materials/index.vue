<script setup lang="ts">
import source from "#build/material-list.json";
import type { ResourceEntry } from "~/types";

const entries = source as ResourceEntry[];
</script>
<template><ResourceCatalog kind="materials" :entries="entries" /></template>

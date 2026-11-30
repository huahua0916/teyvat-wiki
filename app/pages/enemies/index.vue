<script setup lang="ts">
import source from "#build/enemy-list.json";
import type { ResourceEntry } from "~/types";

const entries = source as ResourceEntry[];
</script>
<template><ResourceCatalog kind="enemies" :entries="entries" /></template>

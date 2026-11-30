<script setup lang="ts">
import type { Entry, ResourceEntry } from "~/types";
const props = defineProps<{ entry: Entry | ResourceEntry; index?: number }>();
const color = computed(() => elementColors[props.entry.element] || "#c9a56c");
</script>
<template>
  <NuxtLink
    :to="{ path: `/${entry.kind}/${entry.id}`, query: 'variantElement' in entry && entry.variantElement ? { element: entry.variantElement } : {} }"
    @click.capture="warmArchiveOnClick($event, entry.kind, entry.id)"
    class="entry-card"
    :class="[`rarity-${entry.rarity}`, entry.kind]"
    :style="{ '--element': color }"
  >
    <div class="card-art">
      <span v-if="entry.element" class="element-badge">{{
        entry.element
      }}</span>
      <span class="card-number">{{
        String((index ?? 0) + 1).padStart(2, "0")
      }}</span>
      <ArchiveImage card :src="entry.image" :alt="entry.name" />
      <span
        v-if="entry.rarity"
        class="card-stars"
        :aria-label="`${entry.rarity}星`"
        >{{ "✦".repeat(entry.rarity) }}</span
      >
    </div>
    <div class="card-copy">
      <h3 :title="[entry.name, entry.status].filter(Boolean).join(' · ')">{{ entry.name }}</h3>
      <p>
        {{
          entry.kind === "characters"
            ? [entry.element, entry.weaponType].filter(Boolean).join(" · ")
            : entry.kind === "weapons"
              ? entry.secondary || "无副属性"
              : entry.kind === "artifacts"
                ? entry.secondary || "套装效果"
                : entry.secondary
        }}<span>↗</span>
      </p>
    </div>
  </NuxtLink>
</template>

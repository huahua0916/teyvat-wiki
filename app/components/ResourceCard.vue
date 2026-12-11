<script setup lang="ts">
import type { ResourceEntry } from "~/types";
import { resourceCardSummary } from "~/utils/resource-summary";
const props = defineProps<{ entry: ResourceEntry; first?: boolean }>();
const name = computed(() => props.entry.familyName || props.entry.name);
const image = computed(() => props.entry.weeklyBoss?.image || props.entry.referenceImage?.src || props.entry.image);
const summary = computed(() => resourceCardSummary(props.entry));
function warmDetail(event: MouseEvent) {
  const entry = props.entry;
  if (entry.kind === "materials" && entry.weeklyBoss) warmArchiveOnClick(event, "weekly-bosses", entry.weeklyBoss.id);
  else if (entry.kind === "materials" && isEnemyDropFamily(entry)) warmArchiveOnClick(event, "enemy-drop-series", entry.id);
  else warmArchiveOnClick(event, entry.kind, entry.id);
}
</script>
<template>
  <NuxtLink
    :to="`/${entry.kind}/${entry.id}`"
    :prefetch-on="{ visibility: !!first, interaction: true }"
    @click.capture="warmDetail"
    class="entry-card resource-entry-card"
    :class="[entry.kind, `rarity-${entry.rarity}`]"
    :data-enemy-tier="entry.kind === 'enemies' ? entry.tier : undefined"
    :title="name"
  >
    <div class="card-art">
      <ArchiveImage card
        :src="image"
        :alt="name"
        :class="{ 'weekly-boss-portrait': entry.weeklyBoss?.image }"
      />
      <span v-if="entry.imageUnavailable && !entry.weeklyBoss" class="resource-image-note" :class="{ 'reference-image-label': entry.referenceImage }">{{ entry.referenceImage?.label || "暂无原图" }}</span>
      <span v-else-if="entry.kind === 'materials' && !entry.grouped && !entry.grouping && entry.rarity" class="card-stars" :aria-label="`${entry.rarity}星`">{{ "✦".repeat(entry.rarity) }}</span>
    </div>
    <div class="card-copy">
      <h3>{{ name }}</h3>
      <p v-if="summary" :title="summary">{{ summary }}</p>
    </div>
  </NuxtLink>
</template>
<style scoped>
.resource-entry-card .card-art {
  height: auto;
  aspect-ratio: 1;
}
.resource-entry-card .card-copy p {
  display: block;
  white-space: nowrap;
  text-overflow: ellipsis;
  overflow: hidden;
}
@media (max-width: 760px) {
  .resource-entry-card .card-art > img { padding: 6px; }
}
.resource-entry-card .card-art > .weekly-boss-portrait { padding: 0; }

.resource-entry-card.enemies { border-color: #dfe4d8; }
.resource-entry-card.enemies .card-art > img { display: block; padding: 0; }
.resource-entry-card.enemies .card-copy { padding: 9px 8px; }
.resource-entry-card.enemies .card-copy h3,
.resource-entry-card.enemies .card-copy p {
  display: block;
  height: auto;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  line-height: 1.4;
}
.resource-entry-card.enemies .card-copy h3 {
  font-family: var(--serif);
  font-size: 14px;
  color: #2b3c32;
}
.resource-entry-card.enemies .card-copy p { margin: 3px 0 0; font-size: 11px; color: #64745e; }
@media (max-width: 760px) {
  .resource-entry-card.enemies .card-copy { padding: 6px 5px; }
  .resource-entry-card.enemies .card-copy h3 { font-size: 12px; }
  .resource-entry-card.enemies .card-copy p { font-size: 10px; }
}
</style>

<script setup lang="ts">
import type { ArchiveSprite, Detail } from "~/types";
const props = defineProps<{ section: Detail["sections"][number]; sprite?: ArchiveSprite & { url: string } }>();
const pieces = computed(() => props.section.blocks.map((block) => {
  const [slot, ...name] = block.title.split(" · ");
  return { ...block, slot: name.length ? slot : "", name: name.join(" · ") || slot };
}));
</script>

<template>
  <div v-if="section.title === '套装效果'" class="artifact-effects">
    <div class="section-heading"><h2>套装效果</h2></div>
    <div class="artifact-effect-list">
      <div v-for="block in section.blocks" :key="block.title" class="artifact-effect-row">
        <h3>{{ block.title }}</h3>
        <p><DescriptionText :value="block.description" :terms="block.descriptionTerms" /></p>
      </div>
    </div>
  </div>
  <div v-else-if="section.title === '套装部件'" class="artifact-pieces">
    <div class="section-heading">
      <div class="artifact-pieces-title"><h2>套装部件</h2><span>{{ pieces.length }} 件</span></div>
    </div>
    <ul class="artifact-piece-list">
      <li v-for="piece in pieces" :key="piece.title">
        <figure class="artifact-piece-art">
          <DetailSpriteImage :sprite="sprite" :src="piece.image || ''" alt="" />
          <figcaption v-if="piece.slot" class="artifact-piece-slot">{{ piece.slot }}</figcaption>
        </figure>
        <div>
          <h3 class="artifact-piece-name">{{ piece.name }}</h3>
          <p v-if="piece.description">{{ piece.description }}</p>
        </div>
      </li>
    </ul>
  </div>
  <div v-else>
    <div class="section-heading"><h2>{{ section.title }}</h2></div>
    <div v-for="block in section.blocks" :key="block.title" class="detail-block">
      <h3>{{ block.title }}</h3>
      <p><DescriptionText :value="block.description" :terms="block.descriptionTerms" /></p>
    </div>
  </div>
</template>

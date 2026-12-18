<script setup lang="ts">
import { artifactSets, compactName, formatAffix, names, upgradeMarkers } from '~/domain/artifact-warehouse';
import { slots, type OwnedArtifact, type Stat } from '~/domain/my-artifacts';
const props = defineProps<{item:OwnedArtifact; priority:Stat[]}>();
const set = computed(() => artifactSets.get(props.item.set));
const piece = computed(() => set.value?.pieces[props.item.slot]);
const counts = computed(() => upgradeMarkers(props.item));
</script>

<template>
  <article class="yr-card">
    <header class="yr-cap">
      <strong><span class="artifact-card-name">{{ set?.name }}</span></strong>
      <small>{{ slots[item.slot] }}</small>
      <span class="yr-icon"><ArchiveImage :src="piece?.image || ''" alt=""/></span>
      <span class="yr-enhance">+{{ item.level }}</span>
    </header>
    <div class="yr-attribute" :class="{'is-priority':priority.includes(item.main.stat)}">
      <span><span class="yr-long">{{ names[item.main.stat] }}</span><span class="yr-short">{{ compactName(item.main.stat) }}</span></span>
      <b>+{{ formatAffix(item.main) }}</b>
    </div>
    <div class="yr-affixes">
      <div v-for="(sub,i) in item.subs" :key="sub.stat" class="yr-affix" :class="{'is-priority':priority.includes(sub.stat)}">
        <span><span class="yr-long">{{ names[sub.stat] }}</span><span class="yr-short">{{ compactName(sub.stat) }}</span></span>
        <span class="yr-rolls" role="img" :aria-label="counts[i] ? '强化 '+counts[i]+' 次' : undefined" :aria-hidden="!counts[i]">
          <i v-for="tick in counts[i] || 0" :key="tick"/>
        </span>
        <span>+{{ formatAffix(sub) }}</span>
      </div>
    </div>
  </article>
</template>

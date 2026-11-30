<script setup lang="ts">
import type { EnemyDropSeries } from "~/types";

const props = defineProps<{ group: EnemyDropSeries["groups"][number]; grouped: boolean }>();
const expanded = useArchiveView(`drop-expanded-${props.group.labelId}`, () => false);
</script>
<template>
  <div>
    <div class="drop-subhead">
      <span v-if="grouped">{{ group.minor ? "少量掉落 · " : "" }}{{ group.enemies.length }} 种敌人</span>
      <h3 v-else>敌人掉落</h3>
      <button v-if="group.enemies.length > 4" type="button" class="drop-more"
        :aria-expanded="expanded" :aria-controls="`drop-list-${group.labelId}`" @click="expanded = !expanded">
        {{ expanded ? "收起名单" : `查看全部 ${group.enemies.length} 种敌人` }}
      </button>
    </div>
    <div :id="`drop-list-${group.labelId}`" class="series-portraits">
      <NuxtLink v-for="enemy in (expanded ? group.enemies : group.enemies.slice(0, 4))" :key="enemy.id" :to="`/enemies/${enemy.id}`">
        <ArchiveImage :src="enemy.image" alt="" /><span>{{ enemy.name }}</span>
      </NuxtLink>
    </div>
    <slot />
    <MaterialRegionMap :id="grouped ? undefined : 'locations'" :name="group.name"
      :targets="group.targets" :state-key="`drop-region-${group.labelId}`" />
  </div>
</template>

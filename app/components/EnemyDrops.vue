<script setup lang="ts">
import { NuxtLink } from "#components";
import type { ResourceDetail } from "~/types";
import { groupEnemyDrops } from "~/utils/enemy-drops";
const props = defineProps<{ drops: NonNullable<ResourceDetail["drops"]> }>();
const familyByMaterialId = materialFamilyIndex();
const groups = computed(() => groupEnemyDrops(props.drops, familyByMaterialId));
const selection = useArchiveView("enemy-drop-category", () => "");
const active = computed(() => groups.value.find(group => group.name === selection.value) || groups.value[0]);
const items = computed(() => active.value?.families.flatMap(family => family.items) || []);
const labels: Record<string, string> = { 突破宝石: "宝石", 锻造原胚: "原胚", 圣遗物套装: "圣遗物" };
function dropLink(drop: (typeof props.drops)[number]) {
  if (!drop.kind) return undefined;
  if (drop.kind !== "materials") return `/${drop.kind}/${drop.id}`;
  return {
    ...materialDetailRoute(drop.id),
    hash: familyByMaterialId.get(drop.id)?.grouping === "weekly-boss" ? `#material-${drop.id}` : undefined,
  };
}
</script>
<template>
  <div v-if="groups.length > 1" class="enemy-drop-tabs" role="group" aria-label="掉落类别">
    <button v-for="group in groups" :key="group.name" type="button"
      :aria-pressed="active?.name === group.name" @click="selection = group.name">
      {{ labels[group.name] || group.name }}
    </button>
  </div>
  <ul class="enemy-drop-items" :aria-label="active?.name" aria-live="polite">
    <li v-for="drop in items" :key="drop.id + '/' + drop.kind">
      <component :is="drop.kind ? NuxtLink : 'div'" :to="dropLink(drop)" :title="drop.name"
        class="enemy-drop-item" :class="'rarity-' + drop.rarity">
        <MaterialSpriteImage :src="drop.image || ''" alt="" />
        <span class="enemy-drop-name">{{ drop.name }}</span>
      </component>
    </li>
  </ul>
</template>

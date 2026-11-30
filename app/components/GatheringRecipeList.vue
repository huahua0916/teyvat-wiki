<script setup lang="ts">
import { NuxtLink } from "#components";
import type { GatheringRecipe } from "~/utils/gathering-recipes";
import { unlistedRecipeNames } from "~/utils/gathering-recipes";

const props = defineProps<{ recipes: GatheringRecipe[]; materialId: string; stateKey: string }>();
import entries from "#build/resource-lookup.json";
const { entries: archive } = useCatalog();
const materials = entries.filter(entry => entry.kind === "materials");
const weapons = archive.filter(entry => entry.kind === "weapons");
const items = new Map([...materials, ...weapons].map(entry => [entry.id, entry]));
function itemRoute(id: string) {
  return items.get(id)?.kind === "weapons" ? `/weapons/${id}` : materialDetailRoute(id);
}
const expanded = useArchiveView(props.stateKey, () => false);
const visible = computed(() => expanded.value ? props.recipes : props.recipes.slice(0, 3));
function costs(recipe: GatheringRecipe) {
  const seconds = recipe.seconds;
  const levels = recipe.worldLevels;
  const worldLevel = levels?.length && (levels.length > 1 && levels.every((level, i) => level === levels[0]! + i)
    ? `${levels[0]}–${levels.at(-1)}` : levels.join("、"));
  return [
    seconds && `每份耗时 ${seconds % 60 ? seconds + " 秒" : seconds / 60 + " 分钟"}`,
    recipe.mora && `摩拉 ×${recipe.mora}`,
    recipe.rank && `冒险等阶 ${recipe.rank} 级`,
    worldLevel && `世界等级 ${worldLevel}`,
  ].filter(Boolean).join(" · ");
}
</script>
<template>
  <div class="gathering-recipes">
    <div v-for="(recipe, index) in visible" :key="recipe.key" class="gathering-recipe">
      <h3 v-if="recipe.method !== visible[index - 1]?.method" class="drop-title">{{ recipe.method }}</h3>
      <div class="recipe-equation">
        <template v-for="(side, sideIndex) in [recipe.inputs, recipe.outputs]" :key="sideIndex">
          <template v-if="sideIndex">
            <span aria-label="产出">→</span>
            <span v-if="recipe.random">可能产出</span>
            <span v-if="recipe.primaryOutput">主要产出</span>
            <span v-if="recipe.action">{{ recipe.action }}</span>
          </template>
          <template v-for="(part, partIndex) in side" :key="part.id">
            <span v-if="partIndex">{{ sideIndex && recipe.random ? '、' : '＋' }}</span>
            <component :is="part.id !== materialId && items.has(part.id) ? NuxtLink : 'span'"
              v-bind="part.id !== materialId && items.has(part.id) ? { to: itemRoute(part.id) } : {}"
              class="recipe-part">
              <ArchiveImage v-if="items.has(part.id)" :src="items.get(part.id)!.image" alt="" />
              {{ items.get(part.id)?.name ?? unlistedRecipeNames[part.id] }} ×{{ part.count }}
            </component>
          </template>
        </template>
      </div>
      <small v-if="recipe.seconds || recipe.rank || recipe.mora || recipe.worldLevels?.length">{{ costs(recipe) }}</small>
    </div>
    <button v-if="recipes.length > 3" type="button" class="drop-more" :aria-expanded="expanded" @click="expanded = !expanded">
      {{ expanded ? "收起配方" : `查看全部 ${recipes.length} 种配方` }}
    </button>
  </div>
</template>
<style scoped>
.gathering-recipe + .gathering-recipe { margin-top: 9px; padding-top: 9px; border-top: 1px solid var(--line); }
.recipe-equation { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; color: var(--drop-muted); font-size: 13px; }
.recipe-part { display: inline-flex; align-items: center; gap: 5px; color: var(--ink); }
a.recipe-part { color: var(--green); }
a.recipe-part:is(:hover, :focus-visible) { text-decoration: underline; }
.recipe-part img { width: 30px; height: 30px; object-fit: contain; border-radius: 4px; background: var(--drop-soft); }
.gathering-recipe small { display: block; margin-top: 8px; font-size: 12px; color: var(--drop-muted); }
.gathering-recipes > button { margin-top: 6px; }
</style>

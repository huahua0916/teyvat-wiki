<script setup lang="ts">
import type { CraftRecipe } from "~/types";
const nuxtLink = resolveComponent("NuxtLink");
defineProps<{ recipes: CraftRecipe[]; name: string }>();
</script>
<template>
  <div class="recipe-list">
    <div v-for="recipe in recipes" :key="recipe.id" class="recipe-card">
      <h3>{{ recipe.method || "合成" }} {{ name }} ×{{ recipe.count }}</h3>
      <div class="recipe-items">
        <component
          :is="item.image ? nuxtLink : 'span'"
          v-for="item in recipe.items"
          :key="item.id"
          v-bind="item.image ? { to: materialDetailRoute(item.id) } : {}"
        >
          <ArchiveImage v-if="item.image" :src="item.image" alt="" />
          <span>{{ item.name }}<strong>×{{ item.count }}</strong></span>
        </component>
      </div>
      <p v-if="recipe.mora || recipe.rank">
        <span v-if="recipe.mora">摩拉 ×{{ recipe.mora }}</span>
        <span v-if="recipe.mora && recipe.rank"> · </span>
        <span v-if="recipe.rank">冒险等阶要求 {{ recipe.rank }}</span>
      </p>
    </div>
  </div>
</template>
<style scoped>
.recipe-list {
  display: grid;
  gap: 10px;
}
.recipe-card {
  border: 1px solid var(--line);
  border-radius: 7px;
  background: #fffef9;
  padding: 14px;
}
.recipe-card h3 {
  font-size: 13px;
  margin: 0 0 10px;
}
.recipe-items {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}
.recipe-items > * {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
}
.recipe-items img {
  width: 38px;
  height: 38px;
  object-fit: contain;
}
.recipe-items strong {
  display: block;
  color: #426750;
  margin-top: 3px;
}
.recipe-card p {
  margin: 10px 0 0;
  font-size: 11px;
  color: #88957d;
}
</style>

<script setup lang="ts">
import { NuxtLink } from "#components";
import type { ResourceDetail } from "~/types";
import { groupEnemyDrops } from "~/utils/enemy-drops";
const props = defineProps<{ drops: NonNullable<ResourceDetail["drops"]> }>();
const familyByMaterialId = materialFamilyIndex();
const groups = computed(() => groupEnemyDrops(props.drops, familyByMaterialId));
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
  <div class="enemy-drop-groups">
    <section
      v-for="group in groups"
      :key="group.name"
      class="enemy-drop-group"
      :aria-label="group.name"
    >
      <h3>{{ group.name }}</h3>
      <div class="enemy-drop-items">
        <div
          v-for="family in group.families"
          :key="family.id"
          :class="family.graded ? 'enemy-drop-family' : 'enemy-drop-single'"
        >
          <h4 v-if="family.graded">{{ family.name }}</h4>
          <div
            :class="family.graded ? 'enemy-drop-grades' : 'enemy-drop-single'"
            :style="{ '--drop-grades': family.items.length }"
          >
            <component
              :is="drop.kind ? NuxtLink : 'div'"
              v-for="drop in family.items"
              :key="`${drop.kind}/${drop.id}`"
              :to="dropLink(drop)"
              class="enemy-drop-item"
              :aria-label="drop.kind ? `查看${drop.name}` : undefined"
            >
              <ArchiveImage
                v-if="drop.image"
                :src="drop.image"
                :alt="drop.name"
              />
              <span v-else class="enemy-drop-placeholder" aria-hidden="true"
                >✧</span
              >
              <span class="enemy-drop-copy"
                ><strong>{{ drop.name }}</strong>
                <small
                  v-if="drop.rarity && group.name !== '通用奖励'"
                  class="enemy-drop-stars"
                  :aria-label="`${drop.rarity}星`"
                  >{{ "✦".repeat(drop.rarity) }}</small
                >
                <small v-if="drop.kind === 'artifacts'">套装</small>
              </span>
            </component>
          </div>
        </div>
      </div>
    </section>
  </div>
</template>
<style scoped>
.enemy-drop-groups {
  display: grid;
  gap: 20px;
}
.enemy-drop-group h3 {
  margin: 0 0 10px;
  font-size: 14px;
  color: #426750;
}
.enemy-drop-items {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}
.enemy-drop-single {
  display: contents;
}
.enemy-drop-family {
  grid-column: 1 / -1;
  padding: 12px;
  border: 1px solid var(--line);
  border-radius: 7px;
  background: #fffef9;
}
.enemy-drop-family h4 {
  margin: 0 0 8px;
  font-size: 12px;
  font-weight: 500;
  color: #75856b;
}
.enemy-drop-grades {
  display: grid;
  grid-template-columns: repeat(var(--drop-grades), minmax(0, 1fr));
  gap: 8px;
}
.enemy-drop-item {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  padding: 10px;
  border: 1px solid var(--line);
  border-radius: 6px;
  background: #fffef9;
}
.enemy-drop-grades .enemy-drop-item {
  padding: 4px;
  border-color: transparent;
  background: transparent;
}
a.enemy-drop-item:hover {
  border-color: #a9bc9d;
  background: #f0f4eb;
}
a.enemy-drop-item:focus-visible {
  outline: 2px solid #456d56;
  outline-offset: 2px;
}
.enemy-drop-item img,
.enemy-drop-placeholder {
  width: 44px;
  height: 44px;
  object-fit: contain;
  flex-shrink: 0;
}
.enemy-drop-copy {
  min-width: 0;
}
.enemy-drop-copy strong {
  display: block;
  font-size: 12px;
  font-weight: 500;
  line-height: 1.5;
  overflow-wrap: anywhere;
}
.enemy-drop-copy small {
  display: block;
  font-size: 10px;
  color: #8b987e;
  margin-top: 2px;
}
.enemy-drop-copy .enemy-drop-stars {
  color: #b59a60;
  letter-spacing: 1px;
}
@media (max-width: 760px) {
  .enemy-drop-groups {
    gap: 16px;
  }
  .enemy-drop-items {
    gap: 6px;
  }
  .enemy-drop-item {
    flex-direction: column;
    gap: 4px;
    padding: 8px 4px;
    text-align: center;
  }
  .enemy-drop-copy strong {
    font-size: 11px;
  }
  .enemy-drop-family {
    padding: 9px;
  }
  .enemy-drop-grades {
    gap: 4px;
  }
  .enemy-drop-item img {
    width: 40px;
    height: 40px;
  }
}
@media (max-width: 379px) {
  .enemy-drop-grades {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>

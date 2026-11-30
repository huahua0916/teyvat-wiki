<script setup lang="ts">
import type { EnemyCombat } from "~/types";
const props = defineProps<{ combat?: EnemyCombat | null }>();
const state = ref(0);
const active = computed(
  () => props.combat?.states[state.value] || props.combat?.states[0],
);
</script>
<template>
  <p v-if="!combat" class="resource-note">此敌人的抗性与阶段机制暂未核对。</p>
  <div v-else class="enemy-combat-panel">
    <label v-if="combat.states.length > 1" class="select-control"
      >战斗状态<AppSelect
        v-model="state"
        label="敌人战斗状态"
        archive-menu
        :options="combat.states.map((s, i) => ({ value: i, label: s.name }))"
    /></label>
    <p v-else class="resource-note">{{ active?.name }}</p>
    <dl class="resistance-grid">
      <div v-for="(value, element) in active?.resistances" :key="element">
        <dt>{{ element }}{{ element === "物理" ? "" : "元素" }}抗性</dt>
        <dd>{{ typeof value === "number" ? `${value}%` : value }}</dd>
      </div>
    </dl>
    <ul v-if="combat.notes.length" class="combat-notes">
      <li v-for="note in combat.notes" :key="note">{{ note }}</li>
    </ul>
    <p class="resource-note">
      {{ combat.sourceNote }}
      <a :href="combat.source" target="_blank" rel="noopener noreferrer"
        >查看来源 ↗</a
      >
    </p>
  </div>
</template>
<style scoped>
.resistance-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
  margin: 12px 0;
}
.resistance-grid div {
  padding: 12px;
  border: 1px solid var(--line);
  border-radius: 6px;
  background: #fffef9;
}
.resistance-grid dt {
  font-size: 11px;
  color: #85917b;
}
.resistance-grid dd {
  margin: 5px 0 0;
  font-size: 18px;
  color: #416951;
  font-weight: 600;
}
.combat-notes {
  padding-left: 18px;
  font-size: 12px;
  color: #6f8064;
  line-height: 1.8;
}
@media (max-width: 760px) {
  .resistance-grid {
    gap: 6px;
  }
  .resistance-grid div {
    padding: 9px 6px;
  }
  .resistance-grid dt {
    font-size: 10px;
  }
  .resistance-grid dd {
    font-size: 16px;
  }
}
</style>

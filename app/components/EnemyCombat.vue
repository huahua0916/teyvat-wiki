<script setup lang="ts">
import type { EnemyCombat } from "~/types";
const props = defineProps<{ combat: EnemyCombat }>();
const state = useArchiveView("enemy-combat-state", () => 0);
const active = computed(() => props.combat.states[state.value] || props.combat.states[0]);
const options = computed(() => props.combat.states.map((phase, i) => ({ value: i, label: phase.name })));
</script>
<template>
  <div v-if="active" class="enemy-panel">
    <div class="enemy-subhead">
      <h3>抗性与机制</h3>
      <AppSelect v-if="options.length > 1" v-model="state" label="战斗状态" :options="options" compact archive-menu="responsive" search-mode="off" />
      <small v-else-if="active.name !== '通常状态'">{{ active.name }}</small>
    </div>
    <dl class="enemy-resistances" aria-live="polite">
      <div v-for="(value, element) in active.resistances" :key="element">
        <dt>{{ element }}</dt>
        <dd :class="{ emphasized: typeof value !== 'number' || value < 0 || value >= 50 }">{{ typeof value === "number" ? value + "%" : value }}</dd>
      </div>
    </dl>
    <p v-if="active.description" class="enemy-phase-description" aria-live="polite">{{ active.description }}</p>
    <template v-else>
      <p v-for="note in combat.notes" :key="note" class="enemy-combat-note">{{ note }}</p>
    </template>
  </div>
</template>

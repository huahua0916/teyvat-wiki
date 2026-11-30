<script setup lang="ts">
import type { GearControl } from "~/calculator/gear";
defineProps<{
  controls: GearControl[];
  values: Record<string, number>;
  disabled?: boolean;
  selfHeal: boolean;
}>();
const emit = defineEmits<{ change: [key: string, value: number] }>();
const healingKeys = ["heartHeal", "clamHeal", "songHeal"];
</script>
<template>
  <div class="calc-gear-controls">
    <template v-for="control in controls" :key="control.key">
      <label v-if="control.max === 1 && !control.options" class="calc-check">
        <input
          type="checkbox"
          :checked="!!values[control.key]"
          :disabled="
            disabled || (!selfHeal && healingKeys.includes(control.key))
          "
          @change="
            emit(
              'change',
              control.key,
              ($event.target as HTMLInputElement).checked ? 1 : 0,
            )
          "
        />
        <span
          >{{ control.label
          }}<small v-if="control.note">{{ control.note }}</small></span
        >
      </label>
      <label v-else class="calc-field">
        {{ control.label }}
        <input
          v-if="control.max > 100"
          type="number"
          min="0"
          :max="control.max"
          step="any"
          :value="values[control.key]"
          :disabled="
            disabled || (!selfHeal && healingKeys.includes(control.key))
          "
          @input="
            emit(
              'change',
              control.key,
              ($event.target as HTMLInputElement).value === ''
                ? NaN
                : Number(($event.target as HTMLInputElement).value),
            )
          "
        />
        <AppSelect
          v-else
          :label="control.label"
          :model-value="values[control.key]"
          :disabled="disabled"
          :options="
            Array.from({ length: control.max + 1 }, (_, i) => ({
              value: i,
              label: control.options?.[i] ?? `${i} 层`,
            }))
          "
          @update:model-value="emit('change', control.key, $event)"
        />
        <small v-if="control.note" class="calc-help">{{ control.note }}</small>
      </label>
    </template>
    <p
      v-if="!selfHeal && controls.some((c) => healingKeys.includes(c.key))"
      class="calc-help"
    >
      当前装备没有自身治疗来源，治疗相关效果不可用；不计队友治疗。
    </p>
  </div>
</template>

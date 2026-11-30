<script setup lang="ts">
const props = defineProps<{
  section: string;
  label: string;
  options: { value: string; label: string; count?: string }[];
}>();
const selected = defineModel<string>({ required: true });

function move(event: KeyboardEvent, index: number) {
  const length = props.options.length;
  const destinations: Record<string, number> = {
    ArrowLeft: (index + length - 1) % length,
    ArrowRight: (index + 1) % length,
    Home: 0,
    End: length - 1,
  };
  const next = destinations[event.key];
  if (next === undefined) return;
  event.preventDefault();
  selected.value = props.options[next]!.value;
  (event.currentTarget as HTMLElement).parentElement?.querySelectorAll('button')[next]?.focus();
}
</script>
<template>
  <div role="tablist" :aria-label="label" class="series-tabs">
    <button v-for="(option, index) in options" :key="option.value"
      :id="`${section}-tab-${option.value}`" type="button" role="tab"
      :aria-selected="selected === option.value" :tabindex="selected === option.value ? 0 : -1"
      :aria-controls="`${section}-panel-${option.value}`"
      @click="selected = option.value" @keydown="move($event, index)">
      {{ option.label }} <small v-if="option.count">{{ option.count }}</small>
    </button>
  </div>
</template>

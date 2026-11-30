<script setup lang="ts">
import type { DescriptionTerm } from "~/types";
import { descriptionParts } from "~/utils/description-text";
const props = defineProps<{
  value: string;
  terms?: readonly DescriptionTerm[];
}>();
const parts = computed(() => descriptionParts(props.value, props.terms));
</script>
<template>
  <span class="description-text"
    ><template v-for="(part, index) in parts" :key="index"
      ><strong
        v-if="part.tone"
        class="description-term"
        :data-text-tone="part.tone"
        :data-damage-element="
          part.tone !== 'keyword' && part.tone !== 'stat'
            ? part.tone
            : undefined
        "
        >{{ part.text }}</strong
      ><template v-else>{{ part.text }}</template></template
    ></span
  >
</template>
<style scoped>
.description-text {
  white-space: inherit;
}
.description-term {
  font-weight: 600;
  color: var(--damage-ink);
}
.description-term[data-text-tone="keyword"] {
  color: #916622;
}
.description-term[data-text-tone="stat"] {
  color: #426750;
}
</style>

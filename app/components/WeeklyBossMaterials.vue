<script setup lang="ts">
import type { RouteLocationRaw } from "vue-router";
import type { WeeklyBossDetail } from "~/types";

const props = defineProps<{
  data: WeeklyBossDetail;
  selectedId: string;
  sourcePlan?: { name: string; to: RouteLocationRaw };
  needed: number;
}>();
const route = useRoute();
const router = useRouter();
const entryMaterial = computed(() => props.data.materials.find(m => m.id === props.selectedId)!);
const requestedId = computed(() => {
  const materials = props.data.materials;
  return (materials.find(m => m.id === route.query.material)
    || materials.find(m => route.hash === `#material-${m.id}`)
    || entryMaterial.value).id;
});
// Static pages are rendered for their path. Apply query and fragment selection after hydration.
const hydrated = ref(!useNuxtApp().isHydrating);
const initialId = useState(`weekly-initial-material:${props.selectedId}`, () => requestedId.value);
const activeMaterial = computed(() => {
  const id = hydrated.value ? requestedId.value : initialId.value;
  return props.data.materials.find(m => m.id === id) || entryMaterial.value;
});
onMounted(() => {
  hydrated.value = true;
  // Older links can select a sibling solely by hash. Keep that selection when changing chapters.
  if (!route.query.material && requestedId.value !== props.selectedId) {
    router.replace({ query: { ...route.query, material: requestedId.value }, hash: route.hash });
  }
});

function selectMaterial(id: string) {
  if (id === activeMaterial.value.id) return;
  return router.replace({
    query: { ...route.query, material: id === props.selectedId ? undefined : id },
    hash: route.hash.startsWith("#material-") ? "" : route.hash,
  });
}
function onPickerKey(event: KeyboardEvent, index: number) {
  const materials = props.data.materials;
  const nextIndex: Record<string, number> = {
    ArrowRight: (index + 1) % materials.length,
    ArrowLeft: (index + materials.length - 1) % materials.length,
    Home: 0,
    End: materials.length - 1,
  };
  const next = nextIndex[event.key];
  if (next === undefined) return;
  event.preventDefault();
  const button = event.currentTarget as HTMLButtonElement;
  button.parentElement?.querySelectorAll("button")[next]?.focus();
  selectMaterial(materials[next]!.id);
}
</script>

<template>
  <BossMaterialDetail :material="activeMaterial" :weekly-boss="data.boss" :source-plan="sourcePlan"
    :needed="needed" :plan-material-name="entryMaterial.name">
    <template #drops>
      <div class="weekly-rewards" role="group" :aria-label="`选择${data.boss.name}的掉落材料`">
        <button v-for="(material, index) in data.materials" :key="material.id" type="button"
          :aria-pressed="material.id === activeMaterial.id" @click="selectMaterial(material.id)"
          @keydown="onPickerKey($event, index)">
          <MaterialSpriteImage :src="material.image" alt="" eager />
          <span>{{ material.name }}</span>
        </button>
      </div>
    </template>
  </BossMaterialDetail>
</template>

<style scoped>
.weekly-rewards {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 6px;
}
.weekly-rewards button {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  padding: 5px 3px 6px;
  border: 1px solid var(--line);
  border-radius: 5px;
  background: var(--drop-surface);
  color: var(--ink);
  font-size: 13px;
  line-height: 1.5;
  overflow-wrap: anywhere;
  cursor: pointer;
}
.weekly-rewards button[aria-pressed="true"] {
  border-color: var(--green);
  background: var(--drop-soft);
  color: var(--green);
  font-weight: 600;
}
.weekly-rewards button > :is(img, .material-sprite) { width: 36px; height: 36px; object-fit: contain; }
</style>

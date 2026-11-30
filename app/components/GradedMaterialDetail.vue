<script setup lang="ts">
import type { ResourceDetail } from "~/types";
import { gradedMaterialSections, materialGradeLabels, type GradedMaterialFamily } from "~/utils/graded-materials";

const props = defineProps<{ family: GradedMaterialFamily }>();
const route = useRoute();
const router = useRouter();
const entryId = String(route.params.id);
const members = props.family.members!;
const familyPath = `/materials/${props.family.id}`;
const requestedId = computed(() => members.find(m => m.id === route.query.material)?.id
  ?? members.find(m => route.hash === `#material-${m.id}`)?.id ?? entryId);
// Static HTML represents the incoming path. Apply any query selection after hydration.
const hydrated = ref(!useNuxtApp().isHydrating);
const initialId = useState(`material-initial-grade:${entryId}`, () => requestedId.value);
const selectedId = computed(() => hydrated.value ? requestedId.value : initialId.value);
const { sourcePlan, needed } = useResourcePlanContext(selectedId);

function selectGrade(id: string) {
  const target = materialDetailRoute(id);
  return router.replace({
    path: target.path,
    query: {
      ...route.query,
      ...target.query,
      neededFor: route.query.needed ? route.query.neededFor || selectedId.value : route.query.neededFor,
    },
    hash: route.hash.startsWith("#material-") ? "#resource-overview" : route.hash,
  });
}
onMounted(() => {
  hydrated.value = true;
  if (route.path !== familyPath || (!route.query.material && requestedId.value !== props.family.id)) {
    selectGrade(requestedId.value);
  }
});

// Load the family once so switching grades updates the current page immediately.
const records = await Promise.all(members.map(m => useArchiveData<ResourceDetail>("materials", m.id)));
const selected = computed(() => records[members.findIndex(m => m.id === selectedId.value)]!);
const material = computed(() => selected.value.data.value);
if (import.meta.server && !material.value) setResponseStatus(503);
useHead({ link: [{ rel: "canonical", href: router.resolve(familyPath).href }] });
useSeoMeta({
  title: () => `${material.value?.name || props.family.name} · 素材图鉴`,
  description: () => material.value?.description,
});
const picker = gradedMaterialSections[props.family.subcategory];
const gradeLabels = materialGradeLabels(props.family);

function moveGrade(event: KeyboardEvent, index: number) {
  const count = members.length;
  const next = ({ ArrowRight: (index + 1) % count, ArrowLeft: (index + count - 1) % count,
    Home: 0, End: count - 1 } as Record<string, number>)[event.key];
  if (next === undefined) return;
  event.preventDefault();
  (event.currentTarget as HTMLElement).parentElement?.querySelectorAll("button")[next]?.focus();
  selectGrade(members[next]!.id);
}
</script>

<template>
  <ArchiveLoadError v-if="!material" kind="materials" :name="family.name" :pending="selected.status.value === 'pending'" @retry="selected.refresh()" />
  <GrowthMaterialLayout v-else class="graded-material-detail" :class="picker.pageClass"
    :material="material" :title="family.familyName || family.name" :picker="picker"
    :usage-kind="family.subcategory === '武器突破' ? 'weapons' : 'characters'"
    :usage-label="picker.usage" :source-plan="sourcePlan" :needed="needed">
    <template #picker>
      <div class="material-grades" :class="picker.id" :style="{ '--grade-count': members.length }"
        role="group" :aria-label="`选择${picker.label}`">
        <button v-for="(grade, index) in members" :key="grade.id" type="button"
          :aria-pressed="grade.id === material.id" :aria-label="grade.name"
          @click="selectGrade(grade.id)" @keydown="moveGrade($event, index)">
          <ArchiveImage :src="grade.image" alt="" eager />
          <span>{{ gradeLabels[index] }}</span>
        </button>
      </div>
    </template>
    <template #sources>
      <ExperienceMaterialSources v-if="family.subcategory === '经验与强化'" :material="material" />
      <MaterialDomainSources v-else-if="picker.domain" :material="material" :label="picker.domain" />
      <AscensionGemSources v-else :family="family" :material="material" />
    </template>
  </GrowthMaterialLayout>
</template>

<style scoped>
.material-grades { display: grid; grid-template-columns: repeat(var(--grade-count), minmax(0, 1fr)); gap: 5px; }
.material-grades button {
  display: grid;
  justify-items: center;
  gap: 2px;
  padding: 5px 2px;
  border: 1px solid var(--line);
  border-radius: 5px;
  background: var(--drop-surface);
  color: var(--ink);
  font-size: 13px;
  line-height: inherit;
  cursor: pointer;
}
.material-grades button[aria-pressed="true"] { border-color: var(--green); background: var(--drop-soft); color: var(--green); font-weight: 600; }
.material-grades img { width: 36px; height: 36px; object-fit: contain; }
</style>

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
const selectedMember = computed(() => members.find(m => m.id === selectedId.value));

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
  if (entryId !== props.family.id || (!route.query.material && requestedId.value !== props.family.id)) {
    selectGrade(requestedId.value);
  }
});

const request = useArchiveData<ResourceDetail>("materials", selectedId);
if (import.meta.server) await request;
const { data, status, refresh } = request;
const material = computed(() => data.value?.id === selectedId.value ? data.value : undefined);
const { sourcePlan, needed } = useResourcePlanContext(selectedId);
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
  <GrowthMaterialLayout class="graded-material-detail" :class="picker.pageClass" :aria-busy="status === 'pending'"
    :data-page-pending="!material && status !== 'error' ? '' : undefined"
    :material="material" :title="family.familyName || family.name" :picker="picker"
    :usage-kind="family.subcategory === '武器突破' ? 'weapons' : 'characters'"
    :usage-label="picker.usage" :source-plan="sourcePlan" :needed="needed">
    <template #picker>
      <div class="material-grades" :class="picker.id" :style="{ '--grade-count': members.length }"
        role="group" :aria-label="`选择${picker.label}`">
        <button v-for="(grade, index) in members" :key="grade.id" type="button"
          :aria-pressed="grade.id === selectedId" :aria-label="grade.name"
          @click="selectGrade(grade.id)" @keydown="moveGrade($event, index)">
          <MaterialSpriteImage :src="grade.image" alt="" eager />
          <span>{{ gradeLabels[index] }}</span>
        </button>
      </div>
    </template>
    <template #status>
      <div class="series-box">
        <h1>{{ selectedMember?.name || family.name }}</h1>
        <p role="status">{{ status === 'error' ? '资料暂时无法读取。' : '正在加载这个品阶的资料…' }}</p>
        <button v-if="status === 'error'" class="secondary-button" @click="refresh()">重新加载</button>
      </div>
    </template>
    <template v-if="material" #sources>
      <ExperienceMaterialSources v-if="family.subcategory === '经验与强化'" :material="material" />
      <MaterialDomainSources v-else-if="picker.domain" :material="material" :label="picker.domain" />
      <Suspense v-else>
        <LazyAscensionGemSources :family="family" :material="material" />
        <template #fallback><p class="data-hint" data-page-pending role="status">正在加载获取途径…</p></template>
      </Suspense>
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
.material-grades button > :is(img, .material-sprite) { width: 36px; height: 36px; object-fit: contain; }
</style>

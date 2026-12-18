<script setup lang="ts">
import {
  talentDamageElement,
  talentDamageReactions,
  talentDamageTraits,
} from "~/utils/damage-elements";
import type { DamageElement } from "~/utils/damage-elements";
import type { Kind, Detail, Block } from "~/types";
import { travelerReleaseVersion, variantElement } from "~/utils/traveler-variants";
import { assembleCharacter, type CharacterCore, type CharacterGrowth } from "~/utils/character-archive";
const props = defineProps<{ kind: Kind; spriteSource?: { file: string; url: string } }>();
const route = useRoute();
const { entries, meta } = useCatalog();
const id = String(route.params.id);
const entry = entries.find((e) => e.kind === props.kind && e.id === id);
if (!entry)
  throw createError({ statusCode: 404, message: "没有找到这条资料" });
const isCharacter = props.kind === "characters";
const core = isCharacter ? useArchiveData<CharacterCore>("character-core", id, "high") : undefined;
const growth = isCharacter ? useArchiveData<CharacterGrowth>("character-growth", id) : undefined;
const full = isCharacter ? undefined : useArchiveData<Detail>(props.kind, id);
// Other consumers (such as character showcases) still use the complete record.
if (import.meta.server && isCharacter) prerenderRoutes(`/api/archive/characters/${id}`);
if (import.meta.server) await Promise.all([core, growth, full]);
const { status, refresh } = (core ?? full)!;
const detail = computed(() => {
  if (!core) return full?.data.value;
  const record = core.data.value ?? cachedCharacterCore(id);
  return record ? assembleCharacter(entry, record, growth?.data.value) : undefined;
});
const awaitingGrowth = computed(() => !!growth && !growth.data.value);
const overview = computed(() => detail.value ?? entry);
const sprite = computed(() => {
  const sheet = props.kind === "artifacts" ? detail.value?.artifactSprite : detail.value?.talentSprite;
  if (sheet && props.spriteSource?.file === sheet.file) return { ...sheet, url: props.spriteSource.url };
});
if (import.meta.server && (!detail.value || awaitingGrowth.value)) setResponseStatus(503);
// Keep the traveler's element when returning from a linked material page.
const selectedVariant = useState(`archive-variant:${id}`, () => 0);
watch(
  [() => route.query.element, detail],
  ([element, data]) => {
    const index = data?.variants?.findIndex(
      (variant) => variantElement(variant.name) === element,
    ) ?? -1;
    if (index >= 0) selectedVariant.value = index;
  },
  { immediate: true, flush: "sync" },
);
const currentElement = computed(() => {
  if (detail.value) return variantElement(detail.value.variants?.[selectedVariant.value]?.name || "") || detail.value.element;
  const element = route.query.element;
  if (typeof element === "string" && entry.variantElements?.includes(element)) return element;
  return entry.variantElements?.[selectedVariant.value] || entry.element;
});
const displayName = computed(() => (detail.value?.variants?.length ?? entry.variantElements?.length)
  ? `${overview.value.name}（${currentElement.value}）`
  : overview.value.name);
const sections = computed(
  () =>
    detail.value?.variants?.[selectedVariant.value]?.sections ||
    detail.value?.sections ||
    [],
);
const attributeGroups = computed(
  () =>
    new Map(
      sections.value.flatMap((section) =>
        section.blocks.map((block) => {
          const attributes = block.attributes ?? [];
          const changesWithLevel = (attr: (typeof attributes)[number]) =>
            new Set(attr.values.map((value) => value.trim())).size > 1;
          return [
            block,
            [
              {
                key: "scaling",
                title: "技能倍率",
                note: "随天赋等级变化",
                items: attributes.filter(changesWithLevel),
              },
              {
                key: "fixed",
                title: "固定值",
                note: "不随天赋等级变化",
                items: attributes.filter((attr) => !changesWithLevel(attr)),
              },
            ].filter((group) => group.items.length),
          ] as const;
        }),
      ),
    ),
);
const materials = computed(() => [
  ...(detail.value?.materials || []),
  ...(detail.value?.variants?.[selectedVariant.value]?.materials || []),
]);
const showGrowth = computed(() => materials.value.length > 0 && !detail.value?.weaponProgression);
const isResonance = computed(() => detail.value?.weaponProgression === "resonance");
const effectLevelLabel = computed(() => isResonance.value ? "共鸣等级" : "精炼等级");
watch(selectedVariant, () => {
  talentLevels.value = {};
});
const selectedLevel = ref(0);
watch(detail, (data, previous) => {
  if (data && !previous) selectedLevel.value = Math.max(0, data.stats.length - 1);
}, { immediate: true });
const defaultTalentLevel = 10;
const talentLevels = ref<Record<string, number>>({});
function talentOptions(block: Block) {
  const count = Math.max(
    1,
    ...(block.attributes ?? []).map((attr) => attr.values.length),
  );
  return Array.from({ length: count }, (_, index) => ({
    value: index + 1,
    label: `Lv.${index + 1}`,
  }));
}
const refinementRank = ref(0);
const effectBlocks = computed(() =>
  sections.value.find((section) => section.title === "武器效果")?.blocks ?? [],
);
const selectedRefinement = computed({
  get() {
    if (!isResonance.value) return refinementRank.value;
    const unlocked = detail.value?.stats[selectedLevel.value]?.resonanceLevel ?? 0;
    return effectBlocks.value.findLastIndex((block) => (block.resonanceLevel ?? Infinity) <= unlocked);
  },
  set(index: number) {
    if (!isResonance.value) {
      refinementRank.value = index;
      return;
    }
    const rank = effectBlocks.value[index]?.resonanceLevel;
    const stage = detail.value?.stats.findIndex((stat) => stat.resonanceLevel === rank) ?? -1;
    if (stage >= 0) selectedLevel.value = stage;
  },
});
const talentViews = ref<Record<string, "description" | "values">>({});
const visibleInfo = computed(() => {
  const version = detail.value?.variants?.length && travelerReleaseVersion(currentElement.value);
  return detail.value?.info.filter(
      (item) =>
        props.kind === "artifacts" ||
        !["稀有度", "元素", "武器", "武器类型"].includes(item.label),
    ).map((item) => item.label === "登场版本" && version ? { ...item, value: version } : item) || [];
});
const currentStats = computed(() => detail.value?.stats[selectedLevel.value]);
const growthTalents = computed(
  () =>
    detail.value?.variants?.[selectedVariant.value]?.growthTalents ||
    detail.value?.growthTalents ||
    [],
);
const detailSections = computed(() => {
  const items = sections.value.map((section, index) => ({
    ...section, anchor: `section-${index}`,
  }));
  if (props.kind !== "characters") {
    const storyIndex = items.findIndex((section) => section.title === "武器故事");
    items.splice(storyIndex < 0 ? items.length : storyIndex, 0, {
      anchor: "acquisition", title: "获取途径", blocks: [],
    });
  }
  return items;
});
const anchorItems = computed(() => [
  { id: "detail-overview", label: "页面概览" },
  ...(detail.value?.stats.length ? [{ id: "stats", label: "基础属性" }] : []),
  ...detailSections.value.map((section) => ({
    id: section.anchor,
    label: section.title,
  })),
  ...(showGrowth.value ? [{ id: "materials", label: "养成材料" }] : []),
]);
function attributeContext(block: Block, label: string, blockIndex: number) {
  return {
    characterId: id,
    element:
      detail.value?.variants?.[selectedVariant.value]?.name.match(
        /([风岩雷草水火冰])元素/,
      )?.[1] ??
      detail.value?.element ??
      "",
    weaponType: detail.value?.weaponType ?? "",
    normal: blockIndex === 0,
    title: block.title,
    label,
    values: block.attributes?.find((attr) => attr.label === label)?.values,
  };
}
function attributeElement(block: Block, label: string, blockIndex: number) {
  return talentDamageElement(attributeContext(block, label, blockIndex));
}
function sectionElements(blocks: Block[]): DamageElement[] {
  return [
    ...new Set(
      blocks
        .flatMap((block, index) =>
          (block.attributes ?? []).map((attr) =>
            attributeElement(block, attr.label, index),
          ),
        )
        .filter((element): element is DamageElement => !!element),
    ),
  ].sort((a, b) => Number(a === "physical") - Number(b === "physical"));
}
useSeoMeta({
  title: () => `${displayName.value} · ${kindLabels[props.kind]}图鉴`,
  description: () => detail.value?.description,
});
</script>
<template>
  <article
    v-if="detail || status !== 'error'"
    class="detail-page has-quick-nav"
    :data-archive-kind="kind"
    :data-page-pending="!detail || (awaitingGrowth && growth?.status.value !== 'error') ? '' : undefined"
    :class="{ 'artifact-detail': kind === 'artifacts' }"
    :style="{ '--element': elementColors[currentElement] || '#c9a56c' }"
  >
    <DetailQuickNav :kind="kind" :title="displayName" />
    <div class="detail-layout">
      <DetailAnchorNav :items="anchorItems" />
      <div class="detail-content">
        <section id="detail-overview" class="detail-hero" :class="{ 'overview-with-stats': kind !== 'artifacts' && (detail?.stats.length ?? true) }" tabindex="-1">
          <div class="detail-art" :class="kind">
            <div class="detail-ring" />
            <DetailSpriteImage v-if="kind !== 'artifacts' || detail || !spriteSource" :sprite="sprite" :src="overview.image" :alt="overview.name" eager /><span
              class="detail-stars"
              >{{ "✦".repeat(overview.rarity) }}</span
            >
          </div>
          <div class="detail-intro">
            <div v-if="detail?.subtitle" class="eyebrow">{{ detail.subtitle }}</div>
            <h1>{{ displayName }}</h1>
            <p v-if="overview.status" class="entry-status detail-status">
              {{ overview.status }}
            </p>
            <div v-if="kind !== 'artifacts'" class="detail-tags">
              <span v-if="currentElement">{{ currentElement }}元素</span
              ><span v-if="overview.weaponType">{{ overview.weaponType }}</span
              ><span>{{ overview.rarity }} 星</span>
            </div>
            <p
              v-if="kind !== 'artifacts' && overview.description"
              class="description"
            >
              {{ overview.description }}
            </p>
            <dl v-if="detail && kind !== 'weapons'" class="info-grid">
              <div v-for="item in visibleInfo" :key="item.label">
                <dt>{{ item.label }}</dt>
                <dd>{{ item.value }}</dd>
              </div>
            </dl>
          </div>
        </section>
        <p v-if="!detail" class="data-hint" role="status">{{ kind === 'characters' ? '正在加载角色属性与技能…' : kind === 'weapons' ? '正在加载武器属性与效果…' : '正在加载套装效果与部件…' }}</p>
        <template v-else>
        <section
          v-if="detail.stats.length"
          id="stats"
          class="detail-section"
          tabindex="-1"
        >
          <div class="section-heading">
            <h2>基础属性</h2>
            <label class="select-control"
              >{{ isResonance ? '共鸣阶段' : '等级与突破' }}<AppSelect
                :label="isResonance ? '共鸣阶段' : '等级与突破'"
                :search-mode="kind === 'artifacts' ? 'auto' : 'off'"
                :compact="kind !== 'artifacts'"
                :archive-menu="kind === 'artifacts' ? true : 'responsive'"
                v-model="selectedLevel"
                :options="
                  detail.stats.map((row, index) => ({
                    value: index,
                    label: row.label,
                  }))
                "
            /></label>
          </div>
          <div class="stats-grid" :class="{ 'character-stats-grid': kind === 'characters' }">
            <div v-for="stat in currentStats?.values" :key="stat.label">
              <span>{{ stat.label }}</span
              ><strong>{{ stat.value }}</strong>
            </div>
          </div>
        </section>
        <section
          v-for="(section, index) in detailSections"
          :id="section.anchor"
          :key="section.anchor"
          class="detail-section"
          tabindex="-1"
        >
          <ArtifactSetSection v-if="kind === 'artifacts' && section.anchor !== 'acquisition'" :section="section" :sprite="sprite" />
          <div v-else-if="kind !== 'artifacts'" class="section-heading" :class="{ 'character-talent-heading': kind === 'characters' && section.title === '天赋与技能' }">
            <h2>{{ section.title }}</h2>
            <ScalingLegend
              v-if="kind === 'characters' && section.title === '天赋与技能' && sectionElements(section.blocks).length"
              kind="talent"
              compact
              :elements="sectionElements(section.blocks)"
            />
            <label
              v-if="section.title === '武器效果' && section.blocks.length > 1"
              class="select-control"
              >{{ effectLevelLabel }}<AppSelect
                :label="effectLevelLabel"
                :placeholder="isResonance ? '尚未解锁' : undefined"
                archive-menu="responsive"
                compact
                v-model="selectedRefinement"
                :options="
                  section.blocks.map((block, i) => ({
                    value: i,
                    label: isResonance ? `共鸣 ${block.resonanceLevel} 级` : `精炼 ${i + 1} 阶`,
                  }))
                "
            /></label>
          </div>
          <p v-if="detail.enhancement?.unlockRequired && section.title === '天赋与技能'" class="archive-section-note">
            天赋与命之座展示解锁强化后的效果。
          </p>
          <template v-if="section.title === '武器效果'">
            <p v-if="detail.refinementNote" class="archive-section-note">{{ detail.refinementNote }}</p>
            <p v-if="isResonance && selectedRefinement < 0" class="archive-section-note">达到共鸣 1 级后解锁「旅者之路」。</p>
            <p v-if="detail.refinementMaterial" class="archive-section-note">精炼材料 ·
              <NuxtLink :to="`/materials/${detail.refinementMaterial.id}`">{{ detail.refinementMaterial.name }} ↗</NuxtLink>
            </p>
          </template>
          <ScalingLegend
            v-if="kind !== 'characters' && section.title !== '武器效果' && section.blocks.some((b) => b.attributes?.length)"
            kind="talent"
            :elements="sectionElements(section.blocks)"
          />
          <ArchiveAcquisition v-if="section.anchor === 'acquisition'" :items="detail.acquisition || []" :kind="kind" />
          <div
            v-else-if="kind !== 'artifacts'"
            :id="section.title === '武器故事' ? `story-${id}` : undefined"
            class="detail-blocks"
            :class="{ 'piece-grid': section.title === '套装部件' }"
          >
            <div
              v-for="(block, blockIndex) in section.title === '武器效果'
                ? section.blocks.slice(
                    selectedRefinement,
                    selectedRefinement + 1,
                  )
                : section.blocks"
              :key="
                section.title === '武器效果' ? 'weapon-effect' : block.title
              "
              class="detail-block"
              :class="{ 'talent-block': kind === 'characters' && section.title === '天赋与技能' && block.attributes?.length }"
              :data-talent-view="talentViews[`${index}:${blockIndex}`] || 'description'"
              :id="
                kind === 'characters' && section.title === '天赋与技能'
                  ? `skill-${index}-${blockIndex}`
                  : undefined
              "
              tabindex="-1"
            >
              <div
                class="block-heading"
                :class="{
                  'has-talent-level': block.attributes?.some(
                    (attr) => attr.values.length > 1,
                  ),
                }"
              >
                <DetailSpriteImage
                  v-if="block.image"
                  :sprite="sprite"
                  :src="block.image"
                  :class="{ 'talent-icon': kind === 'characters' }"
                  :alt="block.title"
                />
                <span v-else-if="kind !== 'weapons'" class="block-number">{{
                  String(blockIndex + 1).padStart(2, "0")
                }}</span>
                <h3>{{ block.title }}</h3>
                <label
                  v-if="
                    block.attributes?.some((attr) => attr.values.length > 1)
                  "
                  class="select-control talent-level-control"
                >
                  天赋等级<AppSelect
                    :label="`${block.title} · 天赋等级`"
                    archive-menu="responsive"
                    :search-mode="kind === 'characters' ? 'off' : 'auto'"
                    :compact="kind === 'characters'"
                    :model-value="
                      talentLevels[`${index}:${blockIndex}`] ??
                      defaultTalentLevel
                    "
                    :options="talentOptions(block)"
                    @update:model-value="
                      talentLevels[`${index}:${blockIndex}`] = $event
                    "
                  />
                </label>
              </div>
              <div
                v-if="kind === 'characters' && section.title === '天赋与技能' && block.attributes?.length"
                class="talent-view-switch"
                role="group"
                :aria-label="`${block.title} · 查看内容`"
              >
                <button type="button"
                  :aria-pressed="(talentViews[`${index}:${blockIndex}`] || 'description') === 'description'"
                  :aria-controls="`skill-description-${id}-${index}-${blockIndex}`"
                  @click="talentViews[`${index}:${blockIndex}`] = 'description'"
                >天赋介绍</button>
                <button type="button"
                  :aria-pressed="talentViews[`${index}:${blockIndex}`] === 'values'"
                  :aria-controls="`skill-values-${id}-${index}-${blockIndex}`"
                  @click="talentViews[`${index}:${blockIndex}`] = 'values'"
                >具体倍率</button>
              </div>
              <p class="skill-description" :id="`skill-description-${id}-${index}-${blockIndex}`">
                <ScalingText
                  v-if="section.title === '武器效果'"
                  :value="block.description"
                  rich
                  :description-terms="block.descriptionTerms"
                  :variants="section.blocks.map((b) => b.description)"
                  kind="refinement"
                  :level-label="effectLevelLabel"
                  :show-direction="false"
                  :context="id"
                /><DescriptionText
                  v-else-if="
                    ['天赋与技能', '命之座', '套装效果'].includes(section.title)
                  "
                  :value="block.description"
                  :terms="block.descriptionTerms"
                /><template v-else>{{ block.description }}</template>
              </p>
              <div v-if="block.attributes?.length" class="talent-values" :id="`skill-values-${id}-${index}-${blockIndex}`">
                <section
                  v-for="group in attributeGroups.get(block)"
                  :key="group.key"
                  class="talent-value-group"
                  :class="group.key"
                  :aria-label="`${block.title} · ${group.title}`"
                >
                  <h4>
                    {{ group.title }}<small v-if="kind !== 'characters'">{{ group.note }}</small>
                  </h4>
                  <dl>
                    <div
                      v-for="attr in group.items"
                      :key="attr.label"
                      class="talent-value-row"
                    >
                      <dt>{{ attr.label }}</dt>
                      <dd>
                        <ScalingText
                          :value="
                            attr.values[
                              attr.values.length === 1
                                ? 0
                                : (talentLevels[`${index}:${blockIndex}`] ??
                                    defaultTalentLevel) - 1
                            ] ?? '该等级无数据'
                          "
                          :variants="attr.values"
                          :reactions="
                            talentDamageReactions(
                              attr.label,
                              attributeContext(block, attr.label, blockIndex),
                            )
                          "
                          :traits="
                            talentDamageTraits(
                              attributeContext(block, attr.label, blockIndex),
                            )
                          "
                          :element="
                            attributeElement(block, attr.label, blockIndex)
                          "
                          kind="talent"
                          :show-direction="kind !== 'characters'"
                          :context="`${id}:${selectedVariant}`"
                        />
                      </dd>
                    </div>
                  </dl>
                </section>
              </div>
            </div>
          </div>
        </section>
        <section
          v-if="showGrowth"
          id="materials"
          class="detail-section"
          tabindex="-1"
        >
          <div class="section-heading"><h2>养成材料计算</h2></div>
          <GrowthCalculator
            v-if="kind !== 'artifacts'"
            :key="id + ':' + selectedVariant"
            :kind="kind"
            :entry-id="id"
            :variant-element="detail.variants?.length ? currentElement : undefined"
            :rarity="detail.rarity"
            :name="displayName"
            :materials="materials"
            :talents="growthTalents"
            :families="detail.growthFamilies || []"
          />
        </section>
        <div v-if="awaitingGrowth" class="data-hint" role="status">
          <template v-if="growth?.status.value === 'error'">
            养成资料暂时无法读取。
            <button type="button" class="secondary-button" @click="growth.refresh()">重新加载养成资料</button>
          </template>
          <template v-else>正在加载养成资料…</template>
        </div>
        <p v-if="kind === 'characters' && !sections.length && !awaitingGrowth" class="data-hint">
          来源未提供此条目的独立天赋与命之座，等待补充。
        </p>
        <aside class="detail-source">
          genshin-db {{ meta.sourceVersion }} · <a :href="meta.supplement" target="_blank" rel="noopener noreferrer">7.3 游戏配置 ↗</a>
          <template v-if="kind === 'artifacts'"> · 已核对套装效果与部件。</template>
          <template v-else-if="kind !== 'characters'">
            · 导入日期 {{ meta.importedAt.slice(0, 10) }}。数值按来源整理，图片优先使用本地缓存，缺失时使用来源地址。
          </template>
          <template v-if="detail.enhancement">
            <br />天赋与命之座另参考
            <a :href="detail.enhancement.source" target="_blank" rel="noopener noreferrer">Project Amber {{ detail.enhancement.version }} ↗</a>。
          </template>
        </aside>
        </template>
      </div>
    </div>
  </article>
  <ArchiveEntryState v-else :kind="kind" :name="entry.name" :pending="false" @retry="refresh()" />
</template>

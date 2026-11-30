<script setup lang="ts">
import meta from "#build/resource-meta.json";
import type { ResourceKind, ResourceDetail, WeeklyBossDetail } from "~/types";
import entries from "#build/resource-lookup.json";
import { specialGrowthMaterials } from "~/data/special-growth-materials";
import { materialAcquisitionSources, resourceMapLocations } from "~/utils/resource-acquisition";
const props = defineProps<{ kind: ResourceKind }>();
const route = useRoute();
const familyByMaterialId = materialFamilyIndex();
const id = String(route.params.id);
const materialFamily = computed(() =>
  props.kind === "materials" ? familyByMaterialId.get(id) : undefined,
);
const entry = entries.find((e) => e.kind === props.kind && e.id === id);
if (!entry)
  throw createError({ statusCode: 404, message: "没有找到这条资料" });
const specialGrowth = props.kind === "materials" && entry.subcategory === "特殊养成" ? specialGrowthMaterials[id] : undefined;
const weeklyBossId = materialFamily.value?.weeklyBoss?.id;
const { data: archiveData, status, refresh } = await useArchiveData<ResourceDetail | WeeklyBossDetail>(
  weeklyBossId ? "weekly-bosses" : props.kind,
  weeklyBossId || id,
);
const weeklyData = computed(() => weeklyBossId ? archiveData.value as WeeklyBossDetail | undefined : undefined);
const detail = computed(() => weeklyData.value
  ? weeklyData.value.materials.find(item => item.id === id)
  : archiveData.value as ResourceDetail | undefined);
if (import.meta.server && !detail.value) setResponseStatus(503);
const expandedDescription = ref(false);
const acquisitionSources = computed(() => detail.value ? materialAcquisitionSources(detail.value) : []);
const showLocations = computed(() => props.kind === "enemies" ||
  resourceMapLocations(detail.value?.location, detail.value?.dropLocations).length > 0);
const label = props.kind === "materials" ? "素材" : "敌人";
const statLevel = ref(1);
watch(detail, (data, previous) => {
  if (data && !previous)
    statLevel.value = data.stats?.some((s) => s.level === 90) ? 90 : data.stats?.[0]?.level || 1;
}, { immediate: true });
const stats = computed(() =>
  detail.value?.stats?.find((s) => s.level === statLevel.value),
);
const usageType = useArchiveView("usage-type", () => "");
const usageLimits = useArchiveView("usage-group-limits", () => ({
  characters: 18,
  weapons: 18,
}));
const uses = computed(() =>
  (detail.value?.usedBy || []).filter(
    (x) => !usageType.value || x.kind === usageType.value,
  ),
);
const usageGroups = computed(() =>
  (
    [
      { kind: "characters", label: "角色" },
      { kind: "weapons", label: "武器" },
    ] as const
  )
    .map((group) => ({
      ...group,
      entries: uses.value.filter((entry) => entry.kind === group.kind),
    }))
    .filter((group) => group.entries.length),
);
const enemyLimit = useArchiveView("enemy-limit", () => 12);
const domainLimit = useArchiveView("domain-limit", () => 8);
const { sourcePlan, needed } = useResourcePlanContext(id);
const memberLink = (memberId: string) => ({
  path: `/materials/${memberId}`,
  query: {
    ...route.query,
    neededFor: route.query.needed ? route.query.neededFor || id : undefined,
  },
});
const anchors = computed(() => [
  { id: "resource-overview", label: "基本信息" },
  ...(props.kind === "materials"
    ? [
        { id: "sources", label: "获取来源" },
        ...(detail.value?.recipes?.length
          ? [{ id: "recipes", label: "制作配方" }]
          : []),
        ...(detail.value?.enemies?.length
          ? [{ id: "drops-from", label: "掉落敌人" }]
          : []),
      ]
    : [
        { id: "drops", label: "掉落预览" },
        { id: "enemy-combat", label: "抗性与机制" },
        ...(detail.value?.stats?.length
          ? [{ id: "enemy-stats", label: "基础数值" }]
          : []),
      ]),
  ...(showLocations.value ? [{
    id: "locations",
    label: props.kind === "materials" ? "采集与分布" : "刷新位置",
  }] : []),
  ...(props.kind === "materials" ? [{ id: "uses", label: "养成用途" }] : []),
]);
const format = (n: number) => n.toLocaleString("zh-CN");
useSeoMeta({
  title: () =>
    materialFamily.value?.grouping === "weekly-boss"
      ? `${materialFamily.value.name} · 周本材料与用途`
      : `${detail.value?.name || entry.name} · ${label}图鉴`,
  description: () => detail.value?.description,
});
</script>
<template>
  <ArchiveLoadError v-if="!detail" :kind="kind" :name="entry.name" :pending="status === 'pending'" @retry="refresh()" />
  <GrowthMaterialLayout
    v-else-if="kind === 'materials' && detail.category === '区域特产'"
    class="regional-specialty-detail"
    :material="detail" :title="detail.name" :type-label="detail.typeText"
    :usage-label="detail.usedBy?.some(entry => entry.kind === 'characters') ? '角色突破' : undefined"
    :source-plan="sourcePlan" :needed="needed"
  >
    <template #sources><MaterialCollectionMap :material="detail" state-key="specialty-region" /></template>
  </GrowthMaterialLayout>
  <LazyGatheringMaterialDetail
    v-else-if="kind === 'materials' && detail.category === '采集与加工'"
    :material="detail" :source-plan="sourcePlan" :needed="needed"
  />
  <LazyConsumableMaterialDetail
    v-else-if="kind === 'materials' && detail.category === '道具与消耗品'"
    :material="detail" :source-plan="sourcePlan" :needed="needed"
  />
  <WeeklyBossMaterials
    v-else-if="materialFamily?.grouping === 'weekly-boss' && weeklyData"
    :data="weeklyData"
    :selected-id="id"
    :source-plan="sourcePlan"
    :needed="needed"
  />
  <BossMaterialDetail
    v-else-if="kind === 'materials' && detail.category === '养成材料' && detail.subcategory === '首领材料'"
    :material="detail"
    :source-plan="sourcePlan"
    :needed="needed"
  />
  <WeaponRefinementMaterial
    v-else-if="kind === 'materials' && detail.category === '养成材料' && detail.subcategory === '武器精炼'"
    :material="detail"
    :source-plan="sourcePlan"
    :needed="needed"
  />
  <LazyForgingBilletMaterial
    v-else-if="kind === 'materials' && detail.category === '养成材料' && detail.subcategory === '锻造原胚'"
    :material="detail"
    :source-plan="sourcePlan"
    :needed="needed"
  />
  <SpecialGrowthMaterial
    v-else-if="specialGrowth"
    :material="detail"
    :content="specialGrowth"
    :source-plan="sourcePlan"
    :needed="needed"
  />
  <article v-else class="detail-page resource-detail has-quick-nav" :class="{ 'material-detail': kind === 'materials' }">
    <DetailQuickNav :kind="kind" :title="detail.name" />
    <div class="detail-layout">
      <DetailAnchorNav :items="anchors" />
      <div class="detail-content">
        <div v-if="sourcePlan" class="resource-context">
          <span
            >来自 {{ sourcePlan.name }} 的养成计算<span v-if="needed">
              · 本次需要 <strong>{{ format(needed) }}</strong></span
            ></span
          ><NuxtLink :to="sourcePlan.to"
            >返回养成计划 ↗</NuxtLink
          >
        </div>
        <section
          v-if="materialFamily?.members && materialFamily.members.length > 1"
          class="material-series-picker"
          aria-label="同系列素材品阶"
        >
          <div class="material-series-title">
            <strong>{{ materialFamily.familyName }}</strong
            ><span>选择品阶查看来源与用途</span>
          </div>
          <div
            class="material-series-options"
            :style="{ '--member-count': materialFamily.members.length }"
          >
            <NuxtLink
              v-for="member in materialFamily.members"
              :key="member.id"
              :to="memberLink(member.id)"
              :class="{ selected: member.id === id }"
              :aria-current="member.id === id ? 'page' : undefined"
              ><ArchiveImage :src="member.image" :alt="member.name" />
              <div>
                <strong>{{ member.name }}</strong
                ><small>{{ "✦".repeat(member.rarity) }}</small>
              </div>
              <span v-if="member.id === id" class="material-selected-mark"
                >✓</span
              ></NuxtLink
            >
          </div>
        </section>
        <section id="resource-overview" class="resource-overview">
          <div class="resource-portrait" :class="kind">
            <ArchiveImage :src="detail.referenceImage?.src || detail.image" :alt="detail.name" eager /><small
              v-if="detail.imageUnavailable"
              class="resource-image-note"
              :class="{ 'reference-image-label': detail.referenceImage }"
              >{{ detail.referenceImage?.label || "暂无原图" }}</small
            ><span v-else-if="detail.rarity" class="resource-stars">{{
              "✦".repeat(detail.rarity)
            }}</span>
          </div>
          <div class="resource-overview-copy">
            <div class="eyebrow">
              {{ kind === "materials" ? "MATERIAL ARCHIVE" : "ENEMY ARCHIVE" }}
            </div>
            <h1>{{ detail.name }}</h1>
            <div class="resource-badges">
              <span>{{ detail.category }}</span
              ><span v-if="kind === 'materials'">{{
                detail.subcategory || detail.typeText
              }}</span
              ><span v-else>{{ detail.tier }}</span
              ><span v-if="detail.family && detail.family !== detail.name">{{
                detail.family
              }}</span>
            </div>
            <p v-if="detail.effect">{{ detail.effect }}</p>
            <p v-if="detail.recordNote" class="resource-note">{{ detail.recordNote }}</p>
            <p v-if="!detail.description?.startsWith('test ')" id="resource-description" :class="{ 'compact-resource-description': (detail.description?.length || 0) > 120, expanded: expandedDescription }">{{ detail.description || "来源暂未提供介绍。" }}</p>
            <button v-if="(detail.description?.length || 0) > 120" class="resource-description-toggle text-button" type="button" :aria-expanded="expandedDescription" aria-controls="resource-description" @click="expandedDescription = !expandedDescription">{{ expandedDescription ? '收起介绍 ↑' : '展开介绍 ↓' }}</button>
            <small v-if="detail.specialNames?.length">{{
              detail.specialNames.join(" / ")
            }}</small>
          </div>
        </section>
        <template v-if="kind === 'materials'">
          <section id="sources" class="resource-section">
            <div class="section-heading">
              <h2>获取来源</h2>
              <span v-if="!detail.acquisitionNote">从这里开始收集</span>
            </div>
            <div v-if="detail.domain" class="resource-domain">
              <div>
                <small>{{ detail.domain.region }} · 秘境挑战</small>
                <h3>{{ detail.domain.name }}</h3>
                <p>{{ detail.domain.challenge }}</p>
              </div>
              <div v-if="detail.days?.length" class="resource-days">
                <DomainOpenStatus :days="detail.days" />
                <span v-for="day in detail.days" :key="day">{{ day }}</span>
              </div>
            </div>
            <p v-if="detail.acquisitionNote && acquisitionSources.length" class="resource-note">游戏来源表记载</p>
            <ul v-if="acquisitionSources.length" class="resource-source-list">
              <li v-for="source in acquisitionSources" :key="source">
                <span>◇</span>{{ source }}
              </li>
            </ul>
            <p v-else-if="!detail.domain && !detail.acquisitionNote" class="resource-note">
              获取方式待补充。
            </p>
            <p v-if="detail.acquisitionNote" class="resource-note">{{ detail.acquisitionNote }}</p>
          </section>
          <section
            v-if="detail.recipes?.length"
            id="recipes"
            class="resource-section"
          >
            <div class="section-heading"><h2>制作配方</h2></div>
            <MaterialRecipes :recipes="detail.recipes" :name="detail.name" />
          </section>
          <section
            v-if="detail.enemies?.length"
            id="drops-from"
            class="resource-section"
          >
            <div class="section-heading">
              <h2>
                掉落敌人 <small>{{ detail.enemies.length }}</small>
              </h2>
              <span>点击查看掉落与位置</span>
            </div>
            <div class="resource-link-grid">
              <NuxtLink
                v-for="enemy in detail.enemies.slice(0, enemyLimit)"
                :key="enemy.id"
                :to="`/enemies/${enemy.id}`"
                class="resource-link-card"
                ><ArchiveImage :src="enemy.image" :alt="enemy.name" />
                <div>
                  <strong>{{ enemy.name }}</strong
                  ><small>{{ enemy.subtitle }}</small>
                </div>
                <span>↗</span></NuxtLink
              >
            </div>
            <button
              v-if="enemyLimit < detail.enemies.length"
              class="text-button resource-more"
              @click="enemyLimit += 24"
            >
              继续展开 · 还有 {{ detail.enemies.length - enemyLimit }} 位敌人 ↓
            </button>
          </section>
        </template>
        <template v-else>
          <section id="drops" class="resource-section">
            <div class="section-heading">
              <h2>掉落预览</h2>
              <span>点击素材查看来源与用途</span>
            </div>
            <p class="resource-note resource-note-top">
              展示可能获得的物品种类；实际数量与概率受敌人等级、世界等级或挑战规则影响，并非每次必掉。
            </p>
            <EnemyDrops v-if="detail.drops?.length" :drops="detail.drops" />
            <p v-else class="resource-note">
              来源暂未提供掉落预览；不代表该敌人没有掉落。
            </p>
          </section>
          <section id="enemy-combat" class="resource-section">
            <div class="section-heading"><h2>抗性与机制</h2></div>
            <EnemyCombat :combat="detail.combat" />
          </section>
          <section
            v-if="detail.stats?.length"
            id="enemy-stats"
            class="resource-section"
          >
            <div class="section-heading">
              <h2>基础数值</h2>
              <AppSelect
                v-model="statLevel"
                label="敌人资料等级"
                archive-menu
                :options="
                  detail.stats.map((s) => ({
                    value: s.level,
                    label: `Lv.${s.level}`,
                  }))
                "
              />
            </div>
            <div v-if="stats" class="resource-stats">
              <div>
                <span>生命值</span><strong>{{ format(stats.hp) }}</strong>
              </div>
              <div>
                <span>攻击力</span><strong>{{ format(stats.attack) }}</strong>
              </div>
              <div>
                <span>防御力</span><strong>{{ format(stats.defense) }}</strong>
              </div>
            </div>
            <p class="resource-note">
              来源中的基础模板数值，不包含深境螺旋、多人模式或特殊挑战的倍率；不代表所有同名个体。
            </p>
          </section>
        </template>
        <ResourceLocation
          v-if="showLocations"
          :location="detail.location"
          :alternatives="detail.dropLocations"
          :name="detail.name"
          :kind="kind"
          :domain-name="detail.domain?.name"
        />
        <section
          v-if="kind === 'enemies' && detail.domainPlaces?.length"
          class="resource-section"
        >
          <div class="section-heading">
            <h2>相关秘境</h2>
            <span>来源收录的挑战敌人表</span>
          </div>
          <div class="resource-domain-list">
            <div
              v-for="domain in detail.domainPlaces.slice(0, domainLimit)"
              :key="domain.name"
            >
              <strong>{{ domain.name }}</strong
              ><span>{{ domain.region }}</span>
            </div>
          </div>
          <button
            v-if="domainLimit < detail.domainPlaces.length"
            class="text-button resource-more"
            @click="domainLimit += 12"
          >
            展开更多秘境 ↓
          </button>
          <p class="resource-note">
            出现在秘境挑战中不代表会掉落大世界同款素材，请以对应挑战奖励为准。
          </p>
        </section>
        <section v-if="kind === 'materials'" id="uses" class="resource-section">
          <div class="section-heading">
            <h2>
              养成用途 <small>{{ detail.usedBy?.length || 0 }}</small>
            </h2>
            <span>返回图鉴设置培养目标</span>
          </div>
          <div v-if="detail.usedBy?.length" class="resource-usage-tabs">
            <button
              v-for="option in [
                { value: '', label: '全部' },
                { value: 'characters', label: '角色' },
                { value: 'weapons', label: '武器' },
              ]"
              :key="option.value"
              :class="{ selected: usageType === option.value }"
              :aria-pressed="usageType === option.value"
              @click="usageType = option.value"
            >
              {{ option.label }}
            </button>
          </div>
          <section
            v-for="group in usageGroups"
            :key="group.kind"
            class="resource-usage-group"
            :aria-label="`${group.label}养成用途`"
          >
            <h3>
              {{ group.label }} <small>{{ group.entries.length }}</small>
            </h3>
            <div class="resource-usage-grid" :data-kind="group.kind">
              <NuxtLink
                v-for="entry in group.entries.slice(0, usageLimits[group.kind])"
                :key="entry.id"
                :to="`/${entry.kind}/${entry.id}#materials`"
                class="resource-usage-card"
                :title="`${entry.name} · ${entry.uses?.join(' · ') || '养成材料'}`"
              >
                <ArchiveImage :src="entry.image" :alt="entry.name" />
                <strong>{{ entry.name }}</strong>
                <small>{{ entry.uses?.join(" · ") }}</small>
              </NuxtLink>
            </div>
            <button
              v-if="usageLimits[group.kind] < group.entries.length"
              class="text-button resource-more"
              @click="usageLimits[group.kind] += 24"
            >
              展开更多{{ group.label }} · 还有
              {{ group.entries.length - usageLimits[group.kind] }} 项 ↓
            </button>
          </section>
          <p v-if="!uses.length" class="resource-note">
            {{
              detail.usedBy?.length
                ? "当前分类没有关联用途。"
                : "当前角色与武器养成数据中没有关联用途；不代表没有烹饪、合成、任务等其他用途。"
            }}
          </p>
        </section>
        <aside class="resource-source-footer">
          资料：genshin-db {{ meta.sourceVersion }} · 导入
          {{ meta.importedAt.slice(0, 10) }} · {{ kind === "materials" ? meta.materialAudit : "来源快照，版本覆盖待核对" }}。
        </aside>
      </div>
    </div>
  </article>
</template>

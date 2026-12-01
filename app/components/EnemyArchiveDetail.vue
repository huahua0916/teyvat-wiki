<script setup lang="ts">
import type { RouteLocationRaw } from "vue-router";
import type { ResourceDetail } from "~/types";
import sharedMapLabels from "#build/shared-enemy-map-labels.json";
import { enemyTierTitle } from "~/utils/enemy-catalog";

const props = defineProps<{
  enemy: ResourceDetail;
  sourcePlan?: { name: string; to: RouteLocationRaw };
  needed: number;
}>();
const metadata = computed(() => {
  const { tier, category, name, family } = props.enemy;
  return [...new Set([enemyTierTitle(tier), category, family !== name ? family : ""].filter(Boolean))].join(" · ");
});
const paragraphs = computed(() => {
  const text = props.enemy.description.trim();
  if (!text || text.startsWith("test ")) return [];
  const lines = text.split(/\n+/).map(line => line.trim()).filter(Boolean);
  return lines.join("").length <= 80 ? [lines.join("")] : lines;
});
const aliases = computed(() => props.enemy.specialNames?.filter(name => name !== props.enemy.name) ?? []);
const location = computed(() => props.enemy.location);
const targets = computed(() => props.enemy.fieldMap ? [props.enemy.fieldMap.target] :
  location.value?.focusTargets.filter(target => target.url && target.pointCount > 0) || []);
const directTarget = computed(() =>
  targets.value.length === 1 && (props.enemy.tier === "首领" || props.enemy.tier === "征讨强敌")
    ? targets.value[0] : undefined);
const mapCaption = computed(() => {
  if (location.value?.kind === "entrance") return "挑战入口";
  if (location.value && sharedMapLabels.includes(location.value.name)) return location.value.name + " · 同类共用点位";
  return "分布地区";
});
const difficultyLabels = ["Ⅰ", "Ⅱ", "Ⅲ", "Ⅳ", "Ⅴ", "Ⅵ"];
const statTable = computed(() => {
  const { overworldStats, domainStats, stats } = props.enemy;
  if (domainStats?.length) {
    return { title: "秘境属性", label: "选择秘境难度", options: domainStats.map(row => ({
      value: row.difficulty, label: `难度 ${difficultyLabels[row.difficulty - 1] ?? row.difficulty} · Lv.${row.level}`, forms: row.forms,
    })).reverse() };
  }
  if (overworldStats?.length) {
    return { title: "大世界属性", label: "选择世界等级", options: overworldStats.map(row => ({
      value: row.world, label: `世界 ${row.world} · Lv.${row.level}`, forms: [{ ...row, name: "" }],
    })).reverse() };
  }
  return { title: "等级属性", label: "选择敌人等级", options: (stats ?? []).map(row => ({
    value: row.level, label: `Lv.${row.level}`, forms: [{ ...row, name: "" }],
  })).reverse() };
});
const selection = useArchiveView(props.enemy.overworldStats?.length ? "enemy-world" : "enemy-stat-level",
  () => statTable.value.options[0]?.value ?? 0);
const selectedRow = computed(() => statTable.value.options.find(row => row.value === selection.value) ?? statTable.value.options[0]);
const formName = useArchiveView("enemy-stat-form", () => "");
const stats = computed(() => selectedRow.value?.forms.find(form => form.name === formName.value) ?? selectedRow.value?.forms[0]);
const combat = computed(() => props.enemy.combat?.states.length ? props.enemy.combat : undefined);
const anchors = computed(() => [
  { id: "resource-overview", label: "敌人简介" },
  { id: "drops", label: "掉落物品" },
  { id: "locations", label: "分布位置" },
  ...(stats.value || combat.value ? [{ id: "enemy-battle", label: "战斗资料" }] : []),
]);
</script>
<template>
  <article class="detail-page enemy-reader has-quick-nav">
    <DetailQuickNav kind="enemies" :title="enemy.name" />
    <div class="detail-layout">
      <DetailAnchorNav :items="anchors" />
      <div class="detail-content">
        <ClientOnly>
          <div v-if="sourcePlan" class="resource-context">
            <span>来自 {{ sourcePlan.name }} 的养成计算<span v-if="needed"> · 本次需要 <strong>{{ needed.toLocaleString("zh-CN") }}</strong></span></span>
            <NuxtLink :to="sourcePlan.to">返回养成计划 ↗</NuxtLink>
          </div>
        </ClientOnly>
        <section id="resource-overview">
          <h2>敌人简介</h2>
          <div class="enemy-panel">
            <div class="enemy-identity">
              <ArchiveImage :src="enemy.image" alt="" eager :data-enemy-tier="enemy.tier" />
              <div><h1>{{ enemy.name }}</h1><p class="enemy-meta">{{ metadata }}</p></div>
            </div>
            <p v-if="paragraphs[0]" class="enemy-prose">{{ paragraphs[0] }}</p>
            <details v-if="paragraphs.length > 1 || aliases.length" class="enemy-record">
              <summary>图鉴记载</summary>
              <p v-for="(line, index) in paragraphs.slice(1)" :key="index" class="enemy-prose">{{ line }}</p>
              <p v-if="aliases.length" class="enemy-alias">别称：{{ aliases.join("、") }}</p>
            </details>
          </div>
        </section>
        <section id="drops">
          <h2>掉落物品</h2>
          <div class="enemy-panel">
            <EnemyDrops v-if="enemy.drops?.length" :drops="enemy.drops" />
            <p v-if="enemy.dropNote || !enemy.drops?.length" class="enemy-muted">{{ enemy.dropNote || '暂无掉落记录。' }}</p>
          </div>
        </section>
        <section id="locations">
          <h2>分布位置</h2>
          <div class="enemy-panel">
            <div v-if="location && directTarget" class="enemy-map-row">
              <div><strong>{{ location.name }}</strong><small>{{ directTarget.region }}<template v-if="location.kind === 'entrance'"> · 挑战入口</template></small></div>
              <a :href="directTarget.url" target="_blank" rel="noopener noreferrer" class="enemy-map-button">打开地图 ↗</a>
            </div>
            <MaterialRegionMap v-else-if="targets.length" :targets="targets" :name="location?.name || enemy.name" :label="mapCaption" state-key="enemy-region">
              <template #default="{ regionKey, region }">
                <details v-if="enemy.patrolRoutes?.[regionKey]?.length" :key="regionKey" class="enemy-patrol">
                  <summary>讨伐路线 · 就近点位</summary>
                  <img v-if="enemy.fieldMap" class="enemy-field-map" :src="enemy.fieldMap.image"
                    :alt="enemy.name + '讨伐点位置，按下方顺序编号'" width="600" height="386" loading="lazy" />
                  <ol :aria-label="region + '讨伐顺序'">
                    <li v-for="(stop, index) in enemy.patrolRoutes[regionKey]" :key="stop.id">
                      <a :href="stop.url" target="_blank" rel="noopener noreferrer" :aria-label="region + '第 ' + (index + 1) + ' 个讨伐点，打开地图'">第 {{ index + 1 }} 处 ↗</a>
                    </li>
                  </ol>
                </details>
              </template>
            </MaterialRegionMap>
            <div v-else class="enemy-map-row">
              <p class="enemy-muted">{{ enemy.locationNote || '暂无已收录的地图点位。' }}</p>
            </div>
            <p v-if="location && enemy.locationNote" class="enemy-muted enemy-map-note">{{ enemy.locationNote }}</p>
            <div v-if="location?.routes.length" class="enemy-routes">
              <a v-for="route in location.routes" :key="route.url" :href="route.url" target="_blank" rel="noopener noreferrer">{{ route.name }} ↗</a>
            </div>
          </div>
        </section>
        <section v-if="stats || combat" id="enemy-battle">
          <h2>战斗资料</h2>
          <div v-if="stats" id="enemy-stats" class="enemy-panel">
            <div class="enemy-subhead">
              <h3>{{ statTable.title }}</h3>
              <AppSelect v-model="selection" :label="statTable.label" :options="statTable.options" compact archive-menu="responsive"
                :search-mode="statTable.options.length > 10 ? 'auto' : 'off'" />
            </div>
            <div v-if="selectedRow && selectedRow.forms.length > 1" class="enemy-stat-forms" role="group" aria-label="选择首领形态">
              <button v-for="form in selectedRow.forms" :key="form.name" type="button"
                :aria-pressed="stats.name === form.name" @click="formName = form.name">{{ form.name }}</button>
            </div>
            <dl class="enemy-stats" aria-live="polite">
              <div><dt>生命值</dt><dd>{{ stats.hp.toLocaleString("zh-CN") }}</dd></div>
              <div><dt>攻击力</dt><dd>{{ stats.attack.toLocaleString("zh-CN") }}</dd></div>
              <div><dt>防御力</dt><dd>{{ stats.defense.toLocaleString("zh-CN") }}</dd></div>
            </dl>
          </div>
          <EnemyCombat v-if="combat" id="enemy-combat" :combat="combat" />
        </section>
      </div>
    </div>
  </article>
</template>
<style src="~/assets/enemy-detail.css"></style>

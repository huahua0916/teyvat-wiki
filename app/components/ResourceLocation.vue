<script setup lang="ts">
import meta from "#build/resource-meta.json";
import type { ResourceLocation } from "~/types";
import { resourceMapLocations } from "~/utils/resource-acquisition";
const props = defineProps<{
  location: ResourceLocation | null;
  alternatives?: ResourceLocation[];
  name: string;
  kind: "materials" | "enemies";
  domainName?: string;
}>();
const route = useRoute();
const copied = ref(false);
const sourceKey = ref("");
const areaKey = ref("");
const keyOf = (l: ResourceLocation) => `${l.labelId}/${l.pointId || ""}`;
const sources = computed(() =>
  resourceMapLocations(props.location, props.alternatives),
);
const current = computed(
  () =>
    sources.value.find((l) => keyOf(l) === sourceKey.value) || sources.value[0],
);
const targets = computed(() => (current.value?.focusTargets || []).filter((t) => t.pointCount > 0 && t.url));
const targetKey = (t: ResourceLocation["focusTargets"][number]) =>
  `${t.mapId}/${t.areaId}`;
const target = computed(
  () =>
    targets.value.find((t) => targetKey(t) === areaKey.value) ||
    targets.value[0],
);
watch(sourceKey, () => {
  areaKey.value = "";
});
async function copyName() {
  try {
    await navigator.clipboard.writeText(props.domainName || props.name);
    copied.value = true;
  } catch {
    copied.value = false;
  }
}
</script>
<template>
  <section v-if="kind === 'enemies' || sources.length" id="locations" class="resource-section resource-location-section">
    <div class="section-heading">
      <h2>{{ kind === "enemies" ? "分布与刷新位置" : "采集与分布" }}</h2>
      <span>米游社 · 提瓦特大地图</span>
    </div>
    <div class="resource-map-panel">
      <template v-if="current && target">
        <div class="resource-map-header">
          <span class="resource-map-symbol" aria-hidden="true">✧</span>
          <div class="resource-map-copy">
            <h3>{{ current.name }}</h3>
            <div class="resource-map-destination">
              <small v-if="targets.length > 1">
                {{ targets.length }} 个地区 · 共 {{ current.pointCount }} 处点位
              </small>
              <template v-else>
                <span
                  >◎ {{ target.region
                  }}<template
                    v-if="
                      target.mapId !== 2 && target.region !== target.mapName
                    "
                  >
                    · {{ target.mapName }}</template
                  ></span
                >
                <small>{{
                  current.kind === "entrance"
                    ? "已匹配挑战入口"
                    : target.pointCount === 1
                      ? "已匹配具体点位"
                      : `${target.pointCount} 处点位`
                }}</small>
              </template>
            </div>
          </div>
        </div>
        <div class="resource-map-controls">
          <div
            v-if="sources.length > 1 || targets.length > 1"
            class="resource-map-selectors"
          >
            <label v-if="sources.length > 1">
              <span>获取来源</span>
              <AppSelect
                :model-value="keyOf(current)"
                label="选择地图来源"
                archive-menu
                :options="
                  sources.map((l) => ({ value: keyOf(l), label: l.name }))
                "
                @update:model-value="sourceKey = String($event)"
              />
            </label>
            <label v-if="targets.length > 1">
              <span>选择地区</span>
              <AppSelect
                :model-value="targetKey(target)"
                label="选择地图地区"
                archive-menu
                :options="
                  targets.map((t) => ({
                    value: targetKey(t),
                    label: `${t.region}${t.mapId !== 2 && t.region !== t.mapName ? ' · ' + t.mapName : ''} · ${t.pointCount} 处`,
                  }))
                "
                @update:model-value="areaKey = String($event)"
              />
            </label>
          </div>
          <a
            :href="target.url"
            target="_blank"
            rel="noopener noreferrer"
            class="primary-button resource-map-open"
            :aria-label="`前往米游社大地图，查看${target.region}${current.kind === 'entrance' ? '挑战入口' : '点位'}`"
          >
            <span class="resource-map-full-label">前往米游社大地图 ↗</span>
            <span class="resource-map-short-label">打开地图 ↗</span>
          </a>
        </div>
      </template>
      <div v-else class="resource-map-copy">
        <h3>
          {{
            domainName
                ? "秘境入口暂未匹配"
                : "暂无可定位的地图点位"
          }}
        </h3>
        <p v-if="domainName">
          可在「{{
            domainName
          }}」挑战获取；当前地图快照尚未匹配到可靠的入口坐标。
        </p>
        <p v-else>
          当前资料还没有匹配到有效坐标，不代表游戏中不存在。{{
            kind === "enemies"
              ? "秘境或剧情限定敌人也可能没有野外刷新点。"
              : "可先查看上方的获取来源。"
          }}
        </p>
        <div class="resource-map-actions">
          <NuxtLink
            v-if="kind === 'materials'"
            :to="{ query: route.query, hash: '#sources' }"
            replace
            class="secondary-button"
            >查看获取来源 ↑</NuxtLink
          >
          <template><button class="secondary-button" @click="copyName">
              {{ copied ? "名称已复制" : "复制名称" }}</button
            ><a
              href="https://act.mihoyo.com/ys/app/interactive-map/index.html?lang=zh-cn#/map/2"
              target="_blank"
              rel="noopener noreferrer"
              class="secondary-button"
              >在地图中查找 ↗</a
            ></template
          >
        </div>
      </div>
    </div>
    <div v-if="current?.routes.length" class="resource-route-links">
      <a
        v-for="route in current.routes"
        :key="route.url"
        :href="route.url"
        target="_blank"
        rel="noopener noreferrer"
        ><span>地图推荐路线</span><strong>{{ route.name }}</strong
        ><i>↗</i></a
      >
    </div>
    <details class="resource-map-notes">
      <summary>
        地图说明 <span>更新于 {{ meta.mapImportedAt.slice(0, 10) }}</span>
      </summary>
      <p v-if="current && target">
        自动选中对应类型并定位、缩放地图。{{
          current.kind === "entrance"
            ? "打开后可查看进入位置与解锁说明。"
            : target.pointCount > 1
              ? "优先定位到本地区点位密集区域。"
              : ""
        }}地下分层和入口路线请在地图中查看。
      </p>
      <p>
        点位数不等于本次可采集或可击败数量，实际分布以地图为准。{{
          kind === "enemies"
            ? "本页不记录击败时间，也不提供实时刷新倒计时。"
            : ""
        }}
      </p>
    </details>
  </section>
</template>

<script setup lang="ts">
import { useLoadoutNavigation } from "~/composables/useLoadoutNavigation";
import type { Kind, ResourceKind } from "~/types";
import type { PageVisit } from "~/utils/page-history";
import { loadoutsPath } from "~/utils/character-tools";
const props = defineProps<{ kind?: Kind | ResourceKind; title: string; section?: 'tools' | 'history'; backAction?: () => void; mobileBack?: () => void; hideToolLinks?: boolean; titleToTop?: boolean }>();
const scrollFromTitle = computed(() => props.section === 'history' || props.titleToTop);
const router = useRouter();
const route = useRoute();
const visits = useState<PageVisit[]>("page-history", () => []);
const archiveReturn = props.kind ? useArchiveReturn(props.kind) : undefined;
const labels: Record<Kind | ResourceKind, string> = {
  characters: "角色",
  weapons: "武器",
  artifacts: "圣遗物",
  materials: "素材",
  enemies: "敌人",
};
const toolLinks = [
  { to: '/my-characters', label: '我的角色' },
  { to: '/my-artifacts', label: '我的圣遗物' },
  { to: loadoutsPath, label: '角色配装' },
  { to: '/calculator', label: '伤害计算' },
];
const { loadoutTarget } = useLoadoutNavigation();
function catalogTarget(key: string) {
  if (key === props.kind) return archiveReturn?.value || `/${key}`;
  return route.path === `/${key}` ? route.fullPath : `/${key}`;
}
function goBack() {
  if (props.backAction) { props.backAction(); return; }
  if(props.mobileBack && window.matchMedia('(max-width: 650px)').matches) {props.mobileBack();return;}
  const previous = visits.value.at(-2);
  const position = router.options.history.state.position;
  if (
    previous &&
    typeof position === "number" &&
    previous.position < position
  ) {
    router.go(previous.position - position);
  } else if (router.options.history.state.back) {
    // Vue Router keeps the preceding entry when this page is reloaded.
    router.back();
  } else {
    router.push(props.section === 'history' ? '/#history' : props.section === 'tools' ? '/' : archiveReturn?.value || "/#archive");
  }
}
function scrollToTop() {
  window.scrollTo({
    top: 0,
    behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
  });
}
</script>
<template>
  <nav class="archive-pagebar" :aria-label="section ? '工具页导航' : kind ? '详情页导航' : '图鉴导航'">
    <button
      class="pagebar-back"
      type="button"
      aria-label="返回上一页"
      title="返回上一页"
      @click="goBack"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="m14 5-7 7 7 7" />
      </svg>
      <span>返回</span>
    </button>
    <button v-if="scrollFromTitle" type="button" class="pagebar-title pagebar-top" :aria-label="title + '，回到顶部'" @click="scrollToTop">
      {{ title }}
    </button>
    <span v-else class="pagebar-title" :title="title">{{ title }}</span>
    <NuxtLink
      class="pagebar-home"
      :to="section === 'history' ? '/#history' : section === 'tools' ? '/#damage-calculator' : '/'"
      aria-label="返回首页"
      title="返回首页"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="m3 10 9-7 9 7M5 9v11h5v-6h4v6h5V9" />
      </svg>
    </NuxtLink>
  </nav>
  <nav v-if="section === 'tools' && !hideToolLinks" class="tool-switcher" aria-label="配装与计算导航">
    <NuxtLink
      v-for="item in toolLinks"
      :key="item.to"
      :to="item.to === loadoutsPath ? loadoutTarget : item.to"
      :replace="item.to === loadoutsPath && route.path === loadoutsPath"
      :aria-current="route.path === item.to || route.path.startsWith(item.to + '/') ? 'page' : undefined"
    >
      {{ item.label }}
    </NuxtLink>
  </nav>
  <nav v-else-if="!kind && !section" class="archive-switcher" aria-label="图鉴分类">
    <NuxtLink
      v-for="(label, key) in labels"
      :key="key"
      :to="catalogTarget(key)"
      :prefetch-on="{ visibility: key === 'characters' && !route.path.startsWith('/characters'), interaction: true }"
      :aria-label="`${label}图鉴`"
      :title="`${label}图鉴`"
      :aria-current="route.path.startsWith(`/${key}`) ? 'page' : undefined"
    >
      {{ label }}
    </NuxtLink>
  </nav>
  <button
    v-if="!scrollFromTitle"
    class="archive-back-top"
    type="button"
    aria-label="回到顶部"
    title="回到顶部"
    @click="scrollToTop"
  >
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M5 4h14M12 20V8m-6 6 6-6 6 6" />
    </svg>
    <span>顶部</span>
  </button>
</template>
<style scoped>
.archive-pagebar {
  position: sticky;
  top: 0;
  z-index: 40;
  display: grid;
  grid-template-columns: 84px minmax(0, 1fr) 84px;
  align-items: center;
  height: var(--archive-bar-height);
  margin-bottom: 16px;
  border-bottom: 1px solid var(--line);
  background: #f7f7f2f5;
  backdrop-filter: blur(16px);
}
.archive-pagebar svg,
.archive-back-top svg {
  width: 20px;
  height: 20px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.7;
  stroke-linecap: round;
  stroke-linejoin: round;
  flex-shrink: 0;
}
.pagebar-back,
.pagebar-home {
  display: flex;
  align-items: center;
  justify-content: center;
  min-width: 44px;
  height: 44px;
  gap: 3px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--green);
  cursor: pointer;
  font: inherit;
  font-size: 13px;
}
.pagebar-back {
  justify-self: start;
  padding: 0 8px 0 0;
}
.pagebar-title {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  text-align: center;
  font-size: 14px;
  font-weight: 600;
  color: #334c40;
}
.pagebar-top { min-height: 44px; background: transparent; }
.pagebar-home {
  justify-self: end;
}
.pagebar-back:hover,
.pagebar-home:hover {
  background: #e9f0e3;
}
.archive-switcher {
  display: none;
}
.tool-switcher {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  margin-bottom: 16px;
  border-bottom: 1px solid var(--line);
}
.tool-switcher a {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 44px;
  color: #78876e;
  font-size: 12px;
  border-bottom: 2px solid transparent;
}
.tool-switcher a[aria-current="page"] {
  color: var(--green);
  font-weight: 600;
  border-bottom-color: var(--green);
}
.archive-back-top {
  position: fixed;
  right: max(14px, calc((100vw - 1440px) / 2 - 24px));
  bottom: calc(18px + env(safe-area-inset-bottom, 0px));
  z-index: 30;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  width: 44px;
  height: 48px;
  color: var(--green);
  background: #fcfcf8f5;
  border: 1px solid var(--line);
  border-radius: 12px;
  box-shadow: 0 3px 12px #283d3512;
  font-family: inherit;
  font-size: 10px;
  cursor: pointer;
}
.archive-back-top:hover {
  background: #e9f0e3;
}
@media (max-width: 760px) {
  .archive-pagebar {
    grid-template-columns: 64px minmax(0, 1fr) 64px;
    box-sizing: content-box;
    padding: var(--page-safe-top, 0px) 12px 0;
    margin: 0 -12px 0;
  }
  .pagebar-title {
    font-size: 14px;
  }
  .archive-switcher {
    display: grid;
    grid-template-columns: repeat(5, minmax(0, 1fr));
    margin-bottom: 8px;
    border-bottom: 1px solid var(--line);
  }
  .archive-switcher a {
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 36px;
    color: #78876e;
    font-size: 12px;
    white-space: nowrap;
    border-bottom: 2px solid transparent;
  }
  .archive-switcher a[aria-current="page"] {
    color: var(--green);
    font-weight: 600;
    border-bottom-color: var(--green);
  }
  .tool-switcher { margin-bottom: 10px; }
  .tool-switcher a { min-height: 36px; font-size: 11px; }
  .archive-back-top {
    right: 12px;
    bottom: calc(16px + env(safe-area-inset-bottom, 0px));
  }
}
</style>

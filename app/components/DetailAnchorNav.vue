<script setup lang="ts">
interface AnchorItem {
  id: string;
  label: string;
  nested?: boolean;
}
const props = defineProps<{ items: AnchorItem[] }>();
const route = useRoute();
const active = ref(props.items[0]?.id ?? "");
let targets: { id: string; element: HTMLElement }[] = [];
let frame = 0;
const track = ref<HTMLElement>();
const indicator = ref({ x: 0, y: 0, width: 0, height: 0 });
const indicatorReady = ref(false);
let resizeObserver: ResizeObserver | undefined;
let pendingTarget: string | undefined;
let settleTimer: ReturnType<typeof setTimeout> | undefined;
function updateIndicator() {
  const link = track.value?.querySelector<HTMLElement>(
    '[aria-current="location"]',
  );
  if (!link) return;
  indicator.value = {
    x: link.offsetLeft,
    y: link.offsetTop,
    width: link.offsetWidth,
    height: link.offsetHeight,
  };
  indicatorReady.value = true;
  const nav = track.value?.parentElement;
  if (nav && window.matchMedia("(max-width: 760px)").matches) {
    const left = link.offsetLeft;
    const right = left + link.offsetWidth;
    if (active.value === props.items[0]?.id) {
      // The router may reset the page position while a later tab is scrolling into view.
      nav.scrollTo({ left: 0, behavior: "instant" });
    } else if (left < nav.scrollLeft || right > nav.scrollLeft + nav.clientWidth) {
      nav.scrollTo({
        left: Math.max(0, left - (nav.clientWidth - link.offsetWidth) / 2),
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "auto"
          : "smooth",
      });
    }
  }
}
function finishNavigation() {
  clearTimeout(settleTimer);
  pendingTarget = undefined;
  onScroll();
}
function navigate(id: string) {
  pendingTarget = id;
  active.value = id;
  clearTimeout(settleTimer);
  settleTimer = setTimeout(finishNavigation, 180);
}
function interruptNavigation() {
  if (pendingTarget) finishNavigation();
}
function onNavigationKey(event: KeyboardEvent) {
  if (
    ["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "].includes(
      event.key,
    )
  )
    interruptNavigation();
}
function updateActive() {
  frame = 0;
  if (pendingTarget) return;
  let id = targets[0]?.id;
  const threshold = window.matchMedia("(max-width: 760px)").matches
    ? Math.max(
        track.value?.parentElement?.getBoundingClientRect().bottom ?? 106,
        parseFloat(
          getComputedStyle(document.documentElement).scrollPaddingTop,
        ) || 0,
      ) + 8
    : 84;
  for (const target of targets) {
    if (target.element.getBoundingClientRect().top <= threshold) id = target.id;
    else break;
  }
  if (id) active.value = id;
}
function onScroll() {
  if (pendingTarget) {
    clearTimeout(settleTimer);
    settleTimer = setTimeout(finishNavigation, 180);
  }
  if (!frame) frame = requestAnimationFrame(updateActive);
}
async function collectTargets() {
  await nextTick();
  targets = props.items.flatMap((item) => {
    const element = document.getElementById(item.id);
    return element ? [{ id: item.id, element }] : [];
  });
  updateActive();
  await nextTick();
  updateIndicator();
}
onMounted(() => {
  void collectTargets();
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll);
  window.addEventListener("wheel", interruptNavigation, { passive: true });
  window.addEventListener("touchstart", interruptNavigation, { passive: true });
  window.addEventListener("keydown", onNavigationKey);
  resizeObserver = new ResizeObserver(updateIndicator);
  if (track.value) resizeObserver.observe(track.value);
});
watch(active, updateIndicator, { flush: "post" });
watch(
  () => props.items,
  () => {
    void collectTargets();
  },
);
onBeforeUnmount(() => {
  window.removeEventListener("scroll", onScroll);
  window.removeEventListener("resize", onScroll);
  window.removeEventListener("wheel", interruptNavigation);
  window.removeEventListener("touchstart", interruptNavigation);
  window.removeEventListener("keydown", onNavigationKey);
  resizeObserver?.disconnect();
  clearTimeout(settleTimer);
  cancelAnimationFrame(frame);
});
</script>
<template>
  <nav class="detail-anchor" aria-label="图鉴锚点目录">
    <div ref="track" class="detail-anchor-track">
      <span
        class="detail-anchor-indicator"
        :class="{ ready: indicatorReady }"
        aria-hidden="true"
        :style="{
          '--anchor-x': `${indicator.x}px`,
          '--anchor-y': `${indicator.y}px`,
          '--anchor-width': `${indicator.width}px`,
          '--anchor-height': `${indicator.height}px`,
        }"
      />
      <NuxtLink
        v-for="item in items"
        :key="item.id"
        :to="{ query: route.query, hash: `#${item.id}` }"
        replace
        :class="{ nested: item.nested }"
        :aria-current="active === item.id ? 'location' : undefined"
        @click="navigate(item.id)"
        >{{ item.label }}</NuxtLink
      >
    </div>
  </nav>
</template>
<style scoped>
.detail-anchor {
  position: sticky;
  top: calc(var(--archive-bar-height, 0px) + 16px);
  align-self: start;
  max-height: calc(100dvh - 60px);
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
  scrollbar-color: #c4d3bd transparent;
  padding: 4px 0;
}
.detail-anchor-track {
  position: relative;
}
.detail-anchor-indicator {
  position: absolute;
  top: 0;
  left: 0;
  width: 2px;
  height: var(--anchor-height);
  background: #426f53;
  border-radius: 2px;
  transform: translateY(var(--anchor-y));
  pointer-events: none;
  opacity: 0;
}
.detail-anchor-indicator.ready {
  opacity: 1;
  transition:
    transform 260ms cubic-bezier(0.22, 1, 0.36, 1),
    height 260ms cubic-bezier(0.22, 1, 0.36, 1),
    width 260ms cubic-bezier(0.22, 1, 0.36, 1);
}
.detail-anchor a {
  display: block;
  border-left: 1px solid #dce3d6;
  padding: 10px 14px;
  color: #899480;
  font-size: 12px;
  line-height: 1.6;
  font-weight: 500;
  overflow-wrap: anywhere;
  transition:
    color 0.15s,
    background 0.15s;
}
.detail-anchor a.nested {
  padding: 8px 14px 8px 25px;
  font-size: 11px;
}
.detail-anchor a:hover {
  color: #365c3d;
  background: #e7f0e250;
}
.detail-anchor a[aria-current="location"] {
  color: #365c3d;
}
@media (max-width: 760px) {
  .detail-anchor {
    position: sticky;
    top: calc(var(--archive-bar-height, 0px) + var(--page-safe-top, 0px));
    z-index: 25;
    overflow-x: auto;
    max-height: none;
    padding: 0 0 3px;
    background: #f7f7f2;
    border-bottom: 1px solid #dce3d6;
    box-shadow: 0 5px 10px -8px #283d3540;
    scrollbar-width: none;
  }
  .detail-anchor-track {
    display: flex;
    width: max-content;
    min-width: 100%;
  }
  .detail-anchor-indicator {
    top: auto;
    bottom: 0;
    width: var(--anchor-width);
    height: 2px;
    transform: translateX(var(--anchor-x));
  }
  .detail-anchor a,
  .detail-anchor a.nested,
  .detail-anchor a[aria-current="location"],
  .detail-anchor a.nested[aria-current="location"] {
    flex-shrink: 0;
    border-left: 0;
    border-bottom: 2px solid transparent;
    padding: 12px 12px 6px;
    font-size: 12px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .detail-anchor a,
  .detail-anchor-indicator.ready {
    transition: none;
  }
}
</style>

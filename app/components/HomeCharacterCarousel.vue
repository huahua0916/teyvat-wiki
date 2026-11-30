<script setup lang="ts">
import slides from "~/data/home-characters.json";
const imageUrl = usePublicImageUrl();
const mobileMedia = "(max-width: 760px)";
const artwork = useTemplateRef<HTMLImageElement>("artwork");
const preloaded = new Set<string>();
const active = ref(0);
const paused = ref(false);
const hovering = ref(false);
const current = computed(() => slides[active.value]!);
const accent = computed(
  () => elementColors[current.value.element] || "#8fa580",
);
let timer: ReturnType<typeof setTimeout> | undefined;
let mounted = false;
let motion: MediaQueryList | undefined;
let touchStart: { x: number; y: number } | undefined;
function stop() {
  clearTimeout(timer);
}
function schedule() {
  stop();
  const visibleArt = artwork.value;
  if (!mounted || paused.value || hovering.value || document.hidden || !visibleArt?.complete) return;
  if (visibleArt.naturalWidth && !usingDataSaver()) preloadNext(visibleArt);
  timer = setTimeout(() => {
    active.value = (active.value + 1) % slides.length;
  }, 6000);
}
function select(index: number) {
  paused.value = true;
  active.value = (index + slides.length) % slides.length;
}
function onPointerDown(event: PointerEvent) {
  if (event.pointerType === "touch")
    touchStart = { x: event.clientX, y: event.clientY };
}
function onPointerUp(event: PointerEvent) {
  if (!touchStart) return;
  const dx = event.clientX - touchStart.x;
  const dy = event.clientY - touchStart.y;
  touchStart = undefined;
  if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy))
    select(active.value + (dx < 0 ? 1 : -1));
}
function onMotionChange() {
  if (motion?.matches) paused.value = true;
}
function usingDataSaver() {
  return (navigator as Navigator & { connection?: { saveData: boolean } }).connection?.saveData === true;
}
function preloadNext(visibleArt: HTMLImageElement) {
  const next = slides[(active.value + 1) % slides.length]!.image;
  const url = visibleArt.currentSrc === visibleArt.src
    ? imageUrl(next)
    : imageUrl(next, window.matchMedia(mobileMedia).matches ? "small" : "webp");
  if (preloaded.has(url)) return;
  preloaded.add(url);
  const image = new Image();
  image.fetchPriority = "low";
  image.src = url;
}
watch([active, paused, hovering], schedule, { flush: "post" });
onMounted(() => {
  mounted = true;
  motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  paused.value = motion.matches || usingDataSaver();
  motion.addEventListener("change", onMotionChange);
  document.addEventListener("visibilitychange", schedule);
  schedule();
});
onBeforeUnmount(() => {
  mounted = false;
  stop();
  motion?.removeEventListener("change", onMotionChange);
  document.removeEventListener("visibilitychange", schedule);
});
</script>
<template>
  <section
    class="home-carousel"
    role="region"
    aria-roledescription="轮播图"
    aria-label="提瓦特角色立绘"
    :style="{ '--slide-accent': accent }"
    tabindex="0"
    @mouseenter="hovering = true"
    @mouseleave="hovering = false"
    @focusin="paused = true"
    @keydown.left.prevent="select(active - 1)"
    @keydown.right.prevent="select(active + 1)"
  >
    <div
      class="home-carousel-stage"
      @pointerdown="onPointerDown"
      @pointerup="onPointerUp"
      @pointercancel="touchStart = undefined"
    >
      <div class="carousel-halo" aria-hidden="true" />
      <span class="carousel-star" aria-hidden="true">✧</span>
      <span class="carousel-edition" aria-hidden="true"
        >TRAVELERS OF TEYVAT</span
      >
      <Transition name="character-fade">
        <picture :key="current.id" class="carousel-picture">
          <source :media="mobileMedia" type="image/webp" :srcset="imageUrl(current.image, 'small')" />
          <source type="image/webp" :srcset="imageUrl(current.image, 'webp')" />
          <img
            ref="artwork"
            class="carousel-art"
            :src="imageUrl(current.image)"
            :alt="`${current.name}角色立绘`"
            :style="{ transform: `translateX(-${current.focus}%)` }"
            decoding="async"
            :fetchpriority="active === 0 ? 'high' : 'auto'"
            draggable="false"
            @load="schedule"
            @error="schedule"
          />
        </picture>
      </Transition>
    </div>
    <div class="carousel-caption">
      <div
        class="carousel-character"
        :aria-live="paused ? 'polite' : 'off'"
        aria-atomic="true"
      >
        <span class="carousel-element">{{ current.element }}</span>
        <div>
          <strong>{{ current.name }}</strong
          ><small>{{ current.title }}</small>
        </div>
      </div>
      <div class="carousel-actions">
        <button
          type="button"
          aria-label="上一位角色"
          @click="select(active - 1)"
        >
          ←
        </button>
        <button
          type="button"
          :aria-label="paused ? '开始自动轮播' : '暂停自动轮播'"
          :aria-pressed="paused"
          @focusin.stop
          @click="paused = !paused"
        >
          <svg v-if="paused" viewBox="0 0 20 20" aria-hidden="true">
            <path d="m7 4 9 6-9 6Z" />
          </svg>
          <svg v-else viewBox="0 0 20 20" aria-hidden="true">
            <path d="M6 4v12M14 4v12" />
          </svg>
        </button>
        <button
          type="button"
          aria-label="下一位角色"
          @click="select(active + 1)"
        >
          →
        </button>
      </div>
    </div>
    <div class="carousel-pagination" aria-label="选择展示角色">
      <button
        v-for="(slide, index) in slides"
        :key="slide.id"
        type="button"
        :aria-label="`展示${slide.name}`"
        :aria-pressed="active === index"
        :title="slide.name"
        @click="select(index)"
      >
        <span />
      </button>
      <small aria-hidden="true"
        >{{ String(active + 1).padStart(2, "0") }} /
        {{ String(slides.length).padStart(2, "0") }}</small
      >
    </div>
  </section>
</template>
<style scoped>
.home-carousel {
  --slide-accent: #8fa580;
  min-width: 0;
}
.home-carousel-stage {
  position: relative;
  height: 360px;
  overflow: hidden;
  isolation: isolate;
  touch-action: pan-y;
  mask-image: linear-gradient(#000 90%, transparent);
}
.carousel-halo {
  position: absolute;
  width: 330px;
  height: 330px;
  border-radius: 50%;
  left: 50%;
  top: 20px;
  transform: translateX(-50%);
  border: 1px solid color-mix(in srgb, var(--slide-accent) 25%, transparent);
  background: radial-gradient(
    circle,
    color-mix(in srgb, var(--slide-accent) 16%, transparent),
    transparent 72%
  );
  transition: background 0.5s;
}
.carousel-halo::after {
  content: "";
  position: absolute;
  inset: 20px;
  border: 1px dashed color-mix(in srgb, var(--slide-accent) 20%, transparent);
  border-radius: 50%;
}
.carousel-picture {
  position: absolute;
  inset: 0;
}
.carousel-art {
  position: absolute;
  left: 50%;
  bottom: 0;
  height: 100%;
  width: auto;
  max-width: none;
  object-fit: contain;
  user-select: none;
}
.carousel-star {
  position: absolute;
  top: 75px;
  left: 12%;
  color: var(--slide-accent);
  font-size: 42px;
  opacity: 0.6;
}
.carousel-edition {
  position: absolute;
  right: 10px;
  top: 18px;
  writing-mode: vertical-rl;
  font-size: 8px;
  letter-spacing: 3px;
  color: #98a28f;
}
.carousel-caption {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  padding: 0 28px;
  margin-top: 0;
}
.carousel-character {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}
.carousel-element {
  width: 30px;
  height: 30px;
  display: grid;
  place-items: center;
  border-radius: 50%;
  border: 1px solid color-mix(in srgb, var(--slide-accent) 35%, transparent);
  color: var(--green);
  font-size: 12px;
}
.carousel-character strong {
  display: block;
  font: 500 18px var(--serif);
  color: var(--ink);
}
.carousel-character small {
  display: block;
  margin-top: 3px;
  font-size: 10px;
  color: var(--muted);
}
.carousel-actions {
  display: flex;
  gap: 4px;
}
.carousel-actions button {
  width: 36px;
  height: 36px;
  display: grid;
  place-items: center;
  background: transparent;
  border: 1px solid var(--line);
  border-radius: 50%;
  color: var(--green);
  font-size: 18px;
}
.carousel-actions button:hover {
  background: #e8eee2;
}
.carousel-actions svg {
  width: 14px;
  height: 14px;
  fill: currentColor;
  stroke: currentColor;
  stroke-width: 1.5;
}
.carousel-pagination {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0;
  margin-top: 9px;
}
.carousel-pagination button {
  display: grid;
  place-items: center;
  width: 27px;
  height: 28px;
  padding: 0;
  background: transparent;
}
.carousel-pagination button span {
  width: 5px;
  height: 5px;
  background: #ccd5c6;
  border-radius: 4px;
  transition:
    width 0.25s,
    background 0.25s;
}
.carousel-pagination button[aria-pressed="true"] span {
  width: 18px;
  background: var(--green);
}
.carousel-pagination small {
  margin-left: 10px;
  color: var(--muted);
  font-size: 9px;
  font-variant-numeric: tabular-nums;
  letter-spacing: 1px;
}
.character-fade-enter-active,
.character-fade-leave-active {
  transition: opacity 0.6s ease;
}
.character-fade-enter-from,
.character-fade-leave-to {
  opacity: 0;
}
@media (max-width: 760px) {
  .home-carousel-stage {
    height: 260px;
  }
  .carousel-halo {
    width: 240px;
    height: 240px;
    top: 10px;
  }
  .carousel-caption {
    padding: 0 4px;
  }
  .carousel-character strong {
    font-size: 16px;
  }
  .carousel-actions button {
    width: 36px;
    height: 36px;
  }
  .carousel-star {
    font-size: 30px;
    left: 7%;
    top: 40px;
  }
  .carousel-edition {
    font-size: 7px;
    top: 30px;
  }
  .carousel-pagination {
    margin-top: 3px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .character-fade-enter-active,
  .character-fade-leave-active,
  .carousel-pagination button span {
    transition: none;
  }
}
</style>

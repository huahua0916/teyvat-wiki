<script setup lang="ts">
const artBase = useRuntimeConfig().app.baseURL + "yuehaiting/";
const views = useSiteViews();
// A fast counter response can arrive before the prerendered page hydrates.
const hydrated = ref(!useNuxtApp().isHydrating);
onMounted(() => { hydrated.value = true; });
const siteViews = computed(() => hydrated.value ? views.value : null);
useSeoMeta({
  title: "月海亭 · 原神图鉴与配装计算",
  description: "以月海亭秘书甘雨为主题的原神同人资料站。翻阅角色与装备卷宗，查养成材料，比较配装伤害。",
});
</script>
<template>
  <div class="home-landing">
    <section class="landing-hero">
      <div class="home-intro">
        <img class="namecard-motif" :src="artBase + 'qilin.webp'" alt="" />
        <div class="intro-title">
          <h1>月海亭</h1>
          <span class="moon-seal" aria-hidden="true">循循<br />守月</span>
        </div>
        <p>随七星秘书甘雨，翻阅亭中卷宗。</p>
        <div class="site-views" role="status">
          <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
            <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
            <circle cx="12" cy="12" r="3" />
          </svg>
          <span>全站累计浏览</span>
          <template v-if="typeof siteViews === 'number'">
            <strong>{{ siteViews.toLocaleString("zh-CN") }}</strong><span>次</span>
          </template>
          <span v-else>{{ siteViews === "unavailable" ? "暂不可用" : "加载中…" }}</span>
        </div>
      </div>
      <NuxtLink
        class="ganyu-scene"
        :to="{ path: '/characters/10000037', state: { viaCharacterCatalog: true } }"
        aria-label="查看甘雨角色图鉴"
      >
        <img
          class="mountain-backdrop"
          :src="artBase + 'misty-peaks.webp'"
          alt=""
          width="720"
          height="343"
        />
        <img
          class="ganyu-portrait"
          :src="artBase + 'ganyu-wish.webp'"
          alt="甘雨祈愿立绘"
          width="1168"
          height="968"
          fetchpriority="high"
        />
        <span class="portrait-caption">
          <span class="portrait-name">甘雨</span>
          <span class="portrait-subtitle">浮生孰来</span>
        </span>
      </NuxtLink>
    </section>
    <div class="home-features">
      <HomeArchivePanel />
      <HomeCalculatorPanel />
      <HomeHistoryPanel />
    </div>
  </div>
</template>
<style scoped>
.home-landing {
  padding: 22px 0 12px;
}
.landing-hero {
  display: grid;
  grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.1fr);
  gap: 32px;
}
.home-intro {
  position: relative;
  isolation: isolate;
  overflow: hidden;
  display: grid;
  gap: 12px;
  padding: 26px 20px;
  border-block: 1px solid #c7d4cc;
  background: linear-gradient(100deg, #fcfcf8 8%, #f3f8f8 75%, #eef6f8);
}
.namecard-motif {
  position: absolute;
  z-index: -1;
  inset: 0 0 0 auto;
  width: 64%;
  height: 100%;
  object-fit: cover;
  object-position: 75% 48%;
  opacity: .285;
  filter: saturate(.58) brightness(1.08);
  mask-image: linear-gradient(90deg, transparent, #000 72%);
  pointer-events: none;
}
.intro-title {
  display: flex;
  align-items: center;
  gap: 10px;
}
.intro-title h1 {
  margin: 0;
  color: #293f3d;
  font: 600 clamp(31px, 3.65vw, 49px)/1.22 var(--serif);
  letter-spacing: .095em;
}
.moon-seal {
  flex: none;
  padding: 2px;
  border: 1px solid #af7c70;
  border-radius: 3px 2px 3px 1px;
  color: #945e53;
  font: 600 10px/1.02 var(--serif);
  transform: rotate(-4deg);
}
.home-intro p {
  grid-column: 1;
  margin: 0;
  color: #576a64;
  font-size: 15px;
  line-height: 1.65;
}
.site-views {
  grid-column: 1;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
  margin-top: -5px;
  color: #5b706b;
  font-size: 12px;
  line-height: 1.5;
}
.site-views svg { margin-inline-end: 2px; }
.site-views strong { color: #506560; font-weight: 600; font-variant-numeric: tabular-nums; }
.ganyu-scene {
  margin: 0;
  position: relative;
  container-type: size;
  isolation: isolate;
  overflow: hidden;
  border-radius: 8px;
  background: linear-gradient(150deg, #6998bd, #8ab6d2 52%, #7ca3c2);
  box-shadow: inset 0 0 0 1px #bfcfc9;
}
.mountain-backdrop {
  position: absolute;
  z-index: -2;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: 58% 67%;
  opacity: .95;
  filter: grayscale(1) contrast(1.4);
  mix-blend-mode: screen;
}
.ganyu-scene::before {
  content: "";
  position: absolute;
  z-index: -1;
  inset: 0;
  background:
    linear-gradient(0deg, #bad9e777, transparent 37%),
    radial-gradient(ellipse at 39% 33%, #effaff44, transparent 59%);
}
.ganyu-scene::after {
  content: "";
  position: absolute;
  inset: 5px;
  border: 1px solid #f4faff78;
  border-radius: 4px;
  pointer-events: none;
}
.ganyu-portrait {
  position: absolute;
  top: -17%;
  left: 25%;
  /* Anchor the portrait to the banner's aspect ratio in both layouts. */
  left: clamp(18%, 6% + 58.2cqh, 27%);
  transform: translateX(-50%);
  /* Preserve the 281px-wide portrait crop at a banner height of 117.47px. */
  height: 198.25%;
  width: auto;
  max-width: none;
  max-height: none;
  filter: drop-shadow(0 3px 4px #38577826);
}
.portrait-caption {
  position: absolute;
  top: 14%;
  right: 7%;
  display: flex;
  flex-direction: row-reverse;
  align-items: flex-start;
  gap: 6px;
  font-family: var(--serif);
  color: #284c66;
  text-shadow: 0 1px 3px #f4faff;
}
.portrait-caption span {
  writing-mode: vertical-rl;
}
.portrait-name {
  font-size: clamp(30px, 3vw, 44px);
  font-weight: 600;
  letter-spacing: .15em;
  line-height: 1.08;
}
.portrait-subtitle {
  margin-top: 4px;
  padding-top: 5px;
  border-top: 1px solid #68869a;
  font-size: 12px;
  color: #425f73;
  letter-spacing: .17em;
  line-height: 1.1;
}
.home-features {
  display: grid;
  gap: 20px;
  margin-top: 24px;
}
@media (min-width: 761px) and (max-width: 1000px) {
  .intro-title { gap: 6px; }
}
@media (max-width: 760px) {
  .home-landing {
    padding-top: 8px;
  }
  .landing-hero {
    grid-template-columns: 1fr;
    grid-auto-rows: 1fr;
    row-gap: 4px;
  }
  .home-intro,
  .ganyu-scene {
    border: 1px solid #c3d4dc;
    border-radius: 8px;
  }
  .home-intro {
    padding: 13px 12px 14px;
    gap: 5px;
  }
  .intro-title { gap: 8px; }
  .intro-title h1 { font-size: 32px; }
  .moon-seal { font-size: 9px; }
  .home-intro p { font-size: 13px; }
  .site-views { margin-top: 2px; }
  .ganyu-scene {
    box-shadow: none;
  }
  .ganyu-scene::after {
    content: none;
  }
  .ganyu-portrait { top: -21%; }
  .home-features {
    gap: 16px;
    margin-top: 18px;
  }
}
</style>

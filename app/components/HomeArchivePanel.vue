<script setup lang="ts">
const { archiveCounts } = useAppConfig();
const categories = [
  {
    kind: "characters",
    name: "角色图鉴",
    shortName: "角色",
    icon: "M12 13a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM5 21v-2a7 7 0 0 1 14 0v2",
    english: "CHARACTERS",
    mark: "♧",
    text: "查阅角色天赋、命之座与突破材料。",
  },
  {
    kind: "weapons",
    name: "武器图鉴",
    shortName: "武器",
    icon: "m14 3 7 0 0 7-9 9-7-7 9-9Zm-7 7 7 7M3 21l6-6M3 17l4 4M11 13l6-6",
    english: "WEAPONS",
    mark: "⚔",
    text: "查看武器属性、精炼效果与突破材料。",
  },
  {
    kind: "artifacts",
    name: "圣遗物图鉴",
    shortName: "圣遗物",
    icon: "M12 9C6 1 3 8 9 12c-8 6-1 9 3 3 6 8 9 1 3-3 8-6 1-9-3-3ZM12 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z",
    english: "ARTIFACTS",
    mark: "❋",
    text: "查阅圣遗物套装效果与获取途径。",
  },
  {
    kind: "materials",
    name: "素材图鉴",
    shortName: "素材",
    icon: "m12 3 9 6-3 11H6L3 9l9-6ZM3 9h18M12 3 8 9l4 11 4-11-4-6",
    english: "MATERIALS",
    mark: "◇",
    text: "按用途查找养成素材与获取来源。",
  },
  {
    kind: "enemies",
    name: "敌人图鉴",
    shortName: "敌人",
    icon: "m4 4 4 3h8l4-3-1 12-7 5-7-5L4 4Zm3 7 3 2m7-2-3 2m-4 3h4",
    english: "ENEMIES",
    mark: "♜",
    text: "查阅敌人资料与掉落素材。",
  },
] as const;
</script>
<template>
  <HomeFeaturePanel
    anchor="archive"
    class="home-archive"
    title="亭藏卷宗"
    eyebrow="YUEHAITING ARCHIVES"
    description="查阅图鉴与养成资料"
  >
    <section class="category-grid" aria-label="图鉴分类">
      <NuxtLink
        v-for="category in categories"
        :key="category.kind"
        :to="`/${category.kind}`"
        prefetch
        :prefetch-on="category.kind === 'characters' ? { visibility: true, interaction: true } : 'interaction'"
        class="category-card"
        :aria-label="category.name"
        ><span class="category-mark" aria-hidden="true">{{
          category.mark
        }}</span>
        <span class="category-mobile-icon" aria-hidden="true"
          ><svg viewBox="0 0 24 24"><path :d="category.icon" /></svg
        ></span>
        <div class="category-top">
          <span>{{ category.english }}</span
          ><span
            >{{ archiveCounts[category.kind] }}
            {{ category.kind === "materials" ? "组素材" : "条资料" }} ↗</span
          >
        </div>
        <h3>
          <span class="category-full-name">{{ category.name }}</span
          ><span class="category-short-name">{{ category.shortName }}</span>
        </h3>
        <span class="category-mobile-count"
          >{{ archiveCounts[category.kind] }}
          {{ category.kind === "materials" ? "组" : "条" }}</span
        >
        <p>{{ category.text }}</p></NuxtLink
      >
    </section>
  </HomeFeaturePanel>
</template>
<style scoped>
.home-archive .category-grid {
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 10px;
  margin-top: 0;
}
.home-archive .category-card {
  min-height: 116px;
  padding: 14px;
  border-radius: 8px;
}
.home-archive .category-top {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.home-archive .category-top span:last-child {
  margin: 0;
}
.home-archive .category-card h3 {
  position: relative;
  margin: 14px 0 5px;
  font-size: 20px;
  color: #41513d;
}
.home-archive .category-card p {
  line-height: 1.7;
}
.home-archive .category-mark {
  right: 12px;
  top: 42px;
  font-size: 52px;
}
@media (max-width: 1000px) and (min-width: 761px) {
  .home-archive .category-card {
    padding: 14px;
  }
  .home-archive .category-card h3 {
    font-size: 18px;
  }
}
.category-mobile-icon,
.category-short-name,
.category-mobile-count {
  display: none;
}
.home-archive .category-card:focus-visible {
  outline: 2px solid var(--green);
  outline-offset: 3px;
}
@media (max-width: 760px) {
  .home-archive .category-grid {
    grid-template-columns: repeat(5, minmax(0, 1fr));
    gap: 6px;
    margin-top: 0;
  }
  .home-archive .category-card {
    display: flex;
    flex-direction: column;
    align-items: center;
    padding: 8px 0;
    min-height: 88px;
    border: 0;
    background: transparent;
    overflow: visible;
    text-align: center;
  }
  .home-archive .category-card:hover {
    background: #e9f3f7;
    transform: none;
  }
  .home-archive .category-top,
  .home-archive .category-mark,
  .home-archive .category-full-name,
  .home-archive .category-card p {
    display: none;
  }
  .home-archive .category-mobile-icon {
    display: grid;
    place-items: center;
    width: 40px;
    max-width: 100%;
    height: 40px;
    border-radius: 12px;
    background: #edf4f7;
    color: #567485;
  }
  .home-archive .category-card:nth-child(2) .category-mobile-icon {
    background: #f6f3ed;
    color: #857453;
  }
  .home-archive .category-card:nth-child(3) .category-mobile-icon {
    background: #f3f0f8;
    color: #81738f;
  }
  .home-archive .category-card:nth-child(4) .category-mobile-icon {
    background: #eff5f2;
    color: #647d73;
  }
  .home-archive .category-card:nth-child(5) .category-mobile-icon {
    background: #f0f4f6;
    color: #647b89;
  }
  .category-mobile-icon svg {
    width: 25px;
    height: 25px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.4;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  .home-archive .category-card h3 {
    font-family: inherit;
    color: #2c4856;
    font-size: 12px;
    line-height: 1.5;
    margin: 7px 0 2px;
    white-space: nowrap;
  }
  .category-short-name {
    display: inline;
  }
  .category-mobile-count {
    display: block;
    font-size: 11px;
    font-variant-numeric: tabular-nums;
    line-height: 1.5;
    color: #566d7a;
    white-space: nowrap;
  }
}
@media (prefers-reduced-motion: reduce) {
  .home-archive .category-card {
    transition: none;
  }
  .home-archive .category-card:hover {
    transform: none;
  }
}
</style>

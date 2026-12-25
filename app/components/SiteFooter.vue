<script setup lang="ts">
import { useLoadoutNavigation } from "~/composables/useLoadoutNavigation";
const { loadoutTarget } = useLoadoutNavigation();

const { catalogMeta: meta } = useAppConfig();
const config = useRuntimeConfig();
const artBase = config.app.baseURL + "yuehaiting/";
</script>
<template>
  <footer class="website-footer">
    <div class="footer-divider" aria-hidden="true"><img :src="artBase + 'lotus.webp'" alt="" width="17" height="13" /></div>
    <div class="footer-main">
      <div class="footer-intro">
        <NuxtLink to="/" class="footer-brand" aria-label="月海亭首页">月海亭</NuxtLink>
        <p class="footer-quote">「不折草，不履虫。」<cite>甘雨名片 · 麟迹</cite></p>
        <img class="footer-flower" :src="artBase + 'qingxin.webp'" alt="" width="38" height="38" />
      </div>
      <div class="footer-navigation">
        <nav aria-labelledby="footer-archives">
          <h2 id="footer-archives"><a href="#archive">亭藏卷宗</a></h2>
          <NuxtLink to="/characters">角色图鉴</NuxtLink>
          <NuxtLink to="/weapons">武器图鉴</NuxtLink>
          <NuxtLink to="/artifacts">圣遗物图鉴</NuxtLink>
          <NuxtLink to="/materials">素材图鉴</NuxtLink>
          <NuxtLink to="/enemies">敌人图鉴</NuxtLink>
        </nav>
        <nav aria-labelledby="footer-loadouts">
          <h2 id="footer-loadouts"><a href="#damage-calculator">配装核算</a></h2>
          <NuxtLink to="/my-characters">我的角色</NuxtLink>
          <NuxtLink to="/my-artifacts">我的圣遗物</NuxtLink>
          <NuxtLink :to="loadoutTarget">角色配装</NuxtLink>
          <NuxtLink to="/calculator">单人伤害计算</NuxtLink>
          <span class="footer-pending">队伍伤害计算 <small>待开放</small></span>
        </nav>
        <nav class="footer-help" aria-labelledby="footer-help-title">
          <h2 id="footer-help-title">帮助与说明</h2>
          <NuxtLink to="/guide">使用指南</NuxtLink>
          <NuxtLink to="/guide#data">数据说明</NuxtLink>
          <NuxtLink to="/guide#about">关于月海亭</NuxtLink>
          <a href="https://github.com/theBowja/genshin-db" target="_blank" rel="noreferrer">数据来源 <span aria-hidden="true">↗</span></a>
        </nav>
      </div>
    </div>
    <div class="footer-bottom">
      <p>非官方同人资料站 · 原神相关内容归原权利人所有</p>
      <p class="footer-meta">
        <span>genshin-db {{ meta.sourceVersion }}</span><span>导入 {{ meta.importedAt.slice(0, 10) }}</span>
      </p>
      <p>{{ meta.coverage }}</p>
      <a v-if="config.public.icpNumber" class="footer-icp" href="https://beian.miit.gov.cn/" target="_blank" rel="noopener noreferrer">
        {{ config.public.icpNumber }}
      </a>
    </div>
  </footer>
</template>
<style scoped>
.website-footer {
  margin: 24px 0 12px;
  padding-bottom: 12px;
  color: #485b50;
}
.footer-divider {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 13px;
}
.footer-divider::before,
.footer-divider::after {
  content: "";
  flex: 1;
  height: 1px;
  background: #dde2d8;
}
.footer-divider img {
  width: 17px;
  height: 13px;
  object-fit: contain;
  filter: brightness(0) saturate(100%) invert(58%) sepia(10%) saturate(460%) hue-rotate(140deg);
}
.footer-main { display: grid; grid-template-columns: minmax(210px, 1fr) minmax(0, 2fr); gap: 24px; }
.footer-intro { position: relative; padding-right: 54px; }
.footer-brand {
  display: inline-flex;
  align-items: center;
  font: 500 21px/1.4 var(--serif);
  letter-spacing: .06em;
  color: #3e5d51;
}
.footer-flower {
  position: absolute;
  top: 3px;
  right: 6px;
  width: 38px;
  height: 38px;
  object-fit: contain;
  opacity: .82;
}
.footer-quote { margin: 4px 0 0; font: 400 13px/1.6 var(--serif); color: #516459; }
.footer-quote cite { display: inline-block; margin-inline-start: 5px; font: normal 11px/1.5 system-ui, sans-serif; color: #647166; }
.footer-navigation {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px 16px;
  padding-inline-start: 20px;
  border-inline-start: 1px solid #dde2d8;
}
.footer-navigation nav { display: flex; flex-direction: column; align-items: stretch; }
.footer-navigation h2 { margin: 0; font: 650 15px/1.4 system-ui, "PingFang SC", sans-serif; color: #405b49; }
.footer-navigation a, .footer-pending { display: flex; align-items: center; gap: 4px; min-height: 32px; font-size: 12px; font-weight: 400; color: #5c6d5d; }
.footer-navigation h2 a { color: inherit; font: inherit; }
.footer-pending small { white-space: nowrap; font-size: 10px; color: #647166; }
.footer-navigation a:hover { color: #36513e; text-decoration: underline; }
.footer-bottom {
  margin-top: 12px; padding-top: 9px; border-top: 1px solid #dde2d8;
  color: #606e63; font-size: 11px; line-height: 1.65;
}
.footer-bottom p { margin: 0; }
.footer-icp { display: inline-block; padding-block: 5px; font-size: 12px; color: #405b49; }
.footer-icp:hover, .footer-icp:focus-visible { text-decoration: underline; }
.footer-meta { display: flex; flex-wrap: wrap; column-gap: 8px; font-variant-numeric: tabular-nums; }
.footer-meta span + span::before { content: "·"; margin-right: 8px; }
@media (max-width: 760px) {
  .website-footer { margin-top: 18px; }
  .footer-main { grid-template-columns: 1fr; gap: 16px; }
  .footer-navigation {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 6px 16px;
    padding: 4px 0 0;
    border-inline-start: 0;
    border-top: 1px solid #dde2d8;
  }
  .footer-navigation .footer-help { grid-column: 1 / -1; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); column-gap: 16px; }
  .footer-help h2 { grid-column: 1 / -1; padding-block: 8px 0; }
  .footer-navigation a, .footer-pending { min-height: 44px; }
  .footer-bottom { margin-top: 2px; }
}
</style>

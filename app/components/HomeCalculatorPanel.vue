<script setup lang="ts">
import { useLoadoutNavigation } from "~/composables/useLoadoutNavigation";
const { loadoutTarget } = useLoadoutNavigation();
</script>

<template>
  <HomeFeaturePanel
    anchor="damage-calculator"
    title="配装核算"
    eyebrow="YUEHAITING WORKROOM"
    description="管理配装，比较伤害"
    tone="calculator"
  >
    <div class="calculator-modes">
      <NuxtLink to="/my-characters" prefetch prefetch-on="interaction" class="calculator-mode mode-single" aria-label="我的角色">
        <div class="mode-top"><svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="10" r="5"/><path d="M6 28v-3a10 10 0 0 1 20 0v3M24 4v8M20 8h8"/></svg><span class="mode-status">UID 展柜</span></div>
        <h3>我的角色 <span aria-hidden="true">↗</span></h3><p>展柜角色 · 当前配装</p><small>按 UID 查看面板与装备</small>
      </NuxtLink>
      <NuxtLink to="/my-artifacts" prefetch prefetch-on="interaction" class="calculator-mode mode-single" aria-label="我的圣遗物">
        <div class="mode-top"><svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 3l4 9 9 4-9 4-4 9-4-9-9-4 9-4z"/></svg><span class="mode-status">本机 / 账号</span></div>
        <h3>我的圣遗物 <span aria-hidden="true">↗</span></h3><p>单件收藏 · 自由配装</p><small>从 UID 展柜导入或手动录入</small>
      </NuxtLink>
      <NuxtLink
        :to="loadoutTarget"
        prefetch
        prefetch-on="interaction"
        class="calculator-mode mode-single mode-plans"
        aria-label="角色配装"
      >
        <div class="mode-top">
          <svg viewBox="0 0 32 32" aria-hidden="true" stroke-linejoin="round">
            <path d="M11 4a5 5 0 0 0 10 0l8 5-4 7-3-2v14H10V14l-3 2-4-7z" />
            <path d="m16 13 3 4-3 4-3-4zM10 24h12" />
          </svg>
          <span class="mode-status">全角色</span>
        </div>
        <h3>角色配装 <span aria-hidden="true">↗</span></h3>
        <p>角色 · 武器 · 圣遗物</p>
        <small>查看属性，分角色保存套装</small>
      </NuxtLink>
      <NuxtLink
        to="/calculator"
        prefetch
        prefetch-on="interaction"
        class="calculator-mode mode-single mode-damage"
        aria-label="单人伤害计算，当前支持甘雨"
      >
        <div class="mode-top">
          <svg viewBox="0 0 32 32" aria-hidden="true">
            <circle cx="16" cy="10" r="5" />
            <path d="M6 28v-3a10 10 0 0 1 20 0v3" />
          </svg>
          <span class="mode-status">
            <span class="mobile-support">支持甘雨</span>
            <span class="desktop-availability">已开放</span>
          </span>
        </div>
        <h3>单人伤害 <span aria-hidden="true">↗</span></h3>
        <p>装备搭配 · 伤害对比</p>
        <small>当前支持甘雨</small>
      </NuxtLink>
      <button
        type="button"
        class="calculator-mode mode-team"
        disabled
        aria-label="队伍伤害，待开放"
      >
        <div class="mode-top">
          <svg viewBox="0 0 32 32" aria-hidden="true">
            <circle cx="16" cy="10" r="4" />
            <path
              d="M8 28v-3a8 8 0 0 1 16 0v3M7 6a4 4 0 0 0 0 8M25 6a4 4 0 0 1 0 8M3 24v-3a5 5 0 0 1 3-4M29 24v-3a5 5 0 0 0-3-4"
            />
          </svg>
          <span class="mode-status">待开放</span>
        </div>
        <h3>队伍伤害</h3>
        <p>队伍搭配 · 协同输出</p>
        <small>功能筹备中</small>
      </button>
    </div>
  </HomeFeaturePanel>
</template>
<style scoped>
.calculator-modes {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 10px;
}
.calculator-mode {
  display: flex;
  flex-direction: column;
  padding: 16px 18px;
  border: 1px solid #dedbcf;
  border-radius: 9px;
  background: #fffef9;
  text-align: left;
  color: var(--ink);
  min-width: 0;
  font-family: inherit;
}
.mode-single {
  transition:
    border-color 0.2s,
    background 0.2s;
}
.mode-single:hover {
  border-color: #9aa98b;
  background: #fff;
}
.mode-single:focus-visible {
  outline: 2px solid var(--green);
  outline-offset: 3px;
}
.mode-team {
  cursor: not-allowed;
  background: #faf8f2;
  opacity: 1;
}
.mode-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 9px;
  gap: 6px;
}
.mode-top svg {
  width: 28px;
  height: 28px;
  fill: none;
  stroke: #71846a;
  stroke-width: 1.5;
  stroke-linecap: round;
}
.mode-team svg {
  stroke: #9a907b;
}
.mode-status {
  padding: 3px 7px;
  border-radius: 4px;
  background: #edf3e7;
  color: #5c7550;
  font-size: 10px;
}
.mode-team .mode-status {
  color: #8b806c;
  background: #eee9df;
}
.calculator-mode h3 {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 21px;
  margin: 0 0 5px;
}
.calculator-mode h3 span {
  font:
    18px Arial,
    sans-serif;
  color: #7d926d;
}
.calculator-mode p {
  font-size: 12px;
  color: #7a836e;
  line-height: 1.6;
}
.calculator-mode small {
  display: block;
  text-wrap: balance;
  margin-top: 5px;
  font-size: 10px;
  color: #8d9484;
}
.mobile-support {
  display: none;
}
@media (min-width: 761px) and (max-width: 1000px) {
  .calculator-mode {
    padding: 14px 10px;
  }
  .calculator-mode h3 {
    font-size: 16px;
  }
  .calculator-mode p {
    font-size: 11px;
  }
}
@media (max-width: 760px) {
  .calculator-modes {
    gap: 6px;
  }
  .calculator-mode {
    align-items: center;
    padding: 8px 0;
    min-height: 88px;
    border: 0;
    background: transparent;
    text-align: center;
  }
  .mode-single:hover {
    background: #edf1f8;
  }
  .mode-top {
    display: contents;
  }
  .mode-top svg {
    order: 0;
    box-sizing: border-box;
    width: 40px;
    height: 40px;
    padding: 7px;
    border-radius: 12px;
    background: #f0f2f8;
    stroke: #697790;
  }
  .mode-plans svg {
    background: #f3f0f8;
    stroke: #81738f;
  }
  .mode-damage svg {
    background: #eaf2f8;
    stroke: #53758d;
  }
  .mode-team svg {
    background: #f6f7f8;
    stroke: #788591;
    border: 1px dashed #cdd5db;
  }
  .calculator-mode h3 {
    order: 1;
    font-family: inherit;
    color: #35475d;
    font-size: clamp(10px, 3.1vw, 12px);
    white-space: nowrap;
    line-height: 1.5;
    margin: 7px 0 2px;
  }
  .mode-status {
    order: 2;
    padding: 0;
    border-radius: 0;
    background: transparent;
    color: #536779;
    font-size: clamp(10px, 3vw, 11px);
    white-space: nowrap;
    line-height: 1.5;
  }
  .mode-team .mode-status {
    background: transparent;
    color: #64717c;
  }
  .mode-team h3 {
    color: #5c6b77;
  }
  .mode-damage .mode-status {
    color: #355f7b;
  }
  .mobile-support {
    display: inline;
  }
  .desktop-availability { display: none; }
  .calculator-mode h3 > span,
  .calculator-mode p,
  .calculator-mode small {
    display: none;
  }
}
@media (prefers-reduced-motion: reduce) {
  .mode-single {
    transition: none;
  }
}
</style>

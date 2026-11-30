<script setup lang="ts">
useSeoMeta({
  title: "提瓦特图鉴 · 探索与计算，从这里开始",
  description: "查阅原神五大图鉴，配置角色装备，计算伤害与对比配装。",
});
</script>
<template>
  <div class="home-landing">
    <section class="landing-hero">
      <div class="landing-copy">
        <div class="eyebrow">YOUR JOURNEY IN TEYVAT</div>
        <h1>关于提瓦特，<br />从这里<span>开始。</span></h1>
        <p>从一份资料，到一次出手。<br />让探索有迹可循，让配装心中有数。</p>
        <div class="landing-signature"><span /> 旅行者的随身资料库</div>
      </div>
      <HomeCharacterCarousel />
    </section>
    <div class="home-features">
      <HomeArchivePanel />
      <HomeCalculatorPanel />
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
  align-items: center;
  gap: 32px;
}
.landing-copy {
  padding: 24px 0;
}
.landing-copy .eyebrow {
  font-size: 10px;
  letter-spacing: 2.3px;
}
.landing-copy h1 {
  font-size: clamp(32px, 4vw, 52px);
  line-height: 1.55;
  color: var(--ink);
  margin: 22px 0;
  letter-spacing: 2px;
}
.landing-copy h1 span {
  color: #6d8868;
}
.landing-copy p {
  font-size: 13px;
  line-height: 2;
  color: #7c8977;
}
.landing-signature {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 28px;
  color: #96a18d;
  font-size: 10px;
  letter-spacing: 1px;
}
.landing-signature span {
  width: 22px;
  height: 1px;
  background: #becbb2;
}
.home-features {
  display: grid;
  gap: 20px;
  margin-top: 24px;
}
@media (max-width: 760px) {
  .home-landing {
    padding-top: 18px;
  }
  .landing-hero {
    grid-template-columns: 1fr;
    gap: 4px;
  }
  .landing-copy {
    padding: 0;
  }
  .landing-copy .eyebrow {
    font-size: 8px;
    letter-spacing: 1.5px;
  }
  .landing-copy h1 {
    font-size: 30px;
    line-height: 1.4;
    margin: 10px 0;
    letter-spacing: 1px;
  }
  .landing-copy h1 br {
    display: block;
  }
  .landing-copy p {
    font-size: 11px;
    line-height: 1.8;
  }
  .landing-copy p br {
    display: none;
  }
  .landing-signature {
    display: none;
  }
  .home-features {
    gap: 16px;
    margin-top: 18px;
  }
}
</style>

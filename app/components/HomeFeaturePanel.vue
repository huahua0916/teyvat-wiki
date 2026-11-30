<script setup lang="ts">
withDefaults(
  defineProps<{
    anchor: string;
    title: string;
    eyebrow: string;
    description: string;
    tone?: "archive" | "calculator";
  }>(),
  { tone: "archive" },
);
</script>
<template>
  <section
    :id="anchor"
    class="home-feature-panel"
    :class="`panel-${tone}`"
    :aria-labelledby="`${anchor}-title`"
  >
    <header class="feature-heading">
      <div class="feature-title">
        <span class="feature-symbol" aria-hidden="true">{{
          tone === "archive" ? "✧" : "↗"
        }}</span>
        <div>
          <div class="eyebrow">{{ eyebrow }}</div>
          <h2 :id="`${anchor}-title`">{{ title }}</h2>
        </div>
      </div>
      <p>{{ description }}</p>
    </header>
    <slot />
  </section>
</template>
<style scoped>
.home-feature-panel {
  --panel-accent: #436652;
  padding: 22px;
  border: 1px solid #d9e2d2;
  border-radius: 14px;
  background: #eef3e9;
  scroll-margin-top: 20px;
}
.panel-calculator {
  --panel-accent: #806945;
  background: #f3f0e8;
  border-color: #e3ddcf;
}
.feature-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 16px;
}
.feature-title {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-shrink: 0;
}
.feature-symbol {
  display: grid;
  place-items: center;
  width: 38px;
  height: 38px;
  border-radius: 10px;
  background: #ffffffa8;
  font-size: 28px;
  color: var(--panel-accent);
}
.feature-heading .eyebrow {
  font-size: 8px;
  letter-spacing: 1.5px;
  margin-bottom: 3px;
  color: var(--panel-accent);
}
.feature-heading h2 {
  font-size: 25px;
  line-height: 1.3;
  color: var(--ink);
}
.feature-heading p {
  color: #7e8874;
  font-size: 11px;
  line-height: 1.6;
}
@media (max-width: 760px) {
  .home-feature-panel {
    padding: 14px;
    border-radius: 12px;
    scroll-margin-top: 14px;
  }
  .feature-heading {
    gap: 8px;
    margin-bottom: 12px;
  }
  .feature-title {
    gap: 8px;
  }
  .feature-symbol {
    width: 30px;
    height: 30px;
    font-size: 23px;
    border-radius: 8px;
  }
  .feature-heading h2 {
    font-size: 22px;
  }
  .feature-heading .eyebrow {
    font-size: 7px;
    letter-spacing: 1px;
  }
  .feature-heading p {
    font-size: 10px;
    text-align: right;
    max-width: 120px;
  }
}
@media (max-width: 360px) {
  .feature-heading {
    align-items: flex-start;
    flex-direction: column;
  }
  .feature-heading p {
    text-align: left;
    max-width: none;
  }
}
</style>

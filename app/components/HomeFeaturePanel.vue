<script setup lang="ts">
const artBase = useRuntimeConfig().app.baseURL + "yuehaiting/";
withDefaults(
  defineProps<{
    anchor: string;
    title: string;
    eyebrow: string;
    description: string;
    tone?: "archive" | "calculator" | "history";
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
        <span class="feature-symbol" aria-hidden="true">
          <svg v-if="tone === 'history'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round">
            <path d="M12 7Q8 4 2 5v14q6-1 10 2 4-3 10-2V5q-6-1-10 2v14" />
            <path d="m17 8 1 2.5 2 1-2 1-1 2.5-1-2.5-2-1 2-1Z" fill="currentColor" stroke="none" />
          </svg>
          <img v-else :src="artBase + (tone === 'archive' ? 'lotus.webp' : 'frost.webp')" alt="" />
        </span>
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
  --panel-accent: #456271;
  --panel-line: #dbe5e9;
  --panel-wash: #f2f7f8;
  --seal-top: #e8f0f3;
  --seal-bottom: #d6e4ea;
  padding: 22px;
  border: 1px solid var(--panel-line);
  border-radius: 14px;
  background: linear-gradient(150deg, #fdfefe, #f8fafb);
  scroll-margin-top: 20px;
}
.panel-calculator {
  --panel-accent: #58627a;
  --panel-line: #e1e4ed;
  --panel-wash: #f5f5fa;
  --seal-top: #ecedf6;
  --seal-bottom: #dfe2f0;
  background: linear-gradient(150deg, #fdfefe, #f9f9fc);
}
.panel-history {
  --panel-accent: #496b61;
  --panel-line: #dbe7e0;
  --panel-wash: #f2f7f4;
  --seal-top: #e9f2ed;
  --seal-bottom: #d9e9e1;
  background: linear-gradient(150deg, #fdfefd, #f8fbf9);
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
  background: linear-gradient(145deg, var(--seal-top), var(--seal-bottom));
  font-size: 28px;
  color: var(--panel-accent);
}
.feature-symbol img { width: 72%; height: 72%; object-fit: contain; filter: brightness(0) saturate(100%) invert(42%) sepia(11%) saturate(795%) hue-rotate(154deg); }
.feature-symbol svg { width: 65%; height: 65%; }
.feature-heading .eyebrow {
  font-size: 8px;
  letter-spacing: 1.5px;
  margin-bottom: 3px;
  color: var(--panel-accent);
}
.feature-heading h2 {
  font-size: 25px;
  line-height: 1.3;
  color: var(--panel-accent);
}
.feature-heading p {
  color: #526779;
  font-size: 11px;
  line-height: 1.6;
}
@media (max-width: 760px) {
  .home-feature-panel {
    padding: 10px;
    border-radius: 10px;
    scroll-margin-top: 14px;
  }
  .feature-heading {
    gap: 8px;
    margin: -10px -10px 5px;
    padding: 9px 11px;
    border-radius: 9px 9px 0 0;
    border-bottom: 1px solid var(--panel-line);
    background: linear-gradient(105deg, var(--panel-wash), #fdfefe);
  }
  .feature-title {
    gap: 8px;
  }
  .feature-symbol {
    width: 30px;
    height: 30px;
    font-size: 23px;
    border-radius: 8px;
    position: relative;
  }
  .feature-symbol::after {
    content: "";
    position: absolute;
    inset: 2px;
    border: 1px solid #ffffff88;
    border-radius: 6px;
    pointer-events: none;
  }
  .feature-heading h2 {
    font-size: 22px;
  }
  .feature-heading .eyebrow {
    font-size: 7px;
    letter-spacing: 1px;
  }
  .feature-heading p {
    font-size: 11px;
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

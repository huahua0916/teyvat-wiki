<script setup lang="ts">
defineProps<{
  error: { statusCode?: number; statusMessage?: string; message?: string };
}>();
</script>
<template>
  <main class="error-page">
    <div class="eyebrow">YUEHAITING.WIKI</div>
    <span class="heading-sigil">✧</span>
    <h1>
      {{
        error.statusCode === 404 ? "这条路，尚未被记录。" : "资料暂时无法读取"
      }}
    </h1>
    <p>{{ error.message || error.statusMessage }}</p>
    <button class="primary-button" @click="clearError({ redirect: '/' })">
      返回图鉴首页 ↗
    </button>
  </main>
</template>

<script setup lang="ts">
const props = defineProps<{ roles?: string[]; sets?: string[]; updated?: string[]; error?: string }>();
const emit = defineEmits<{ close: []; retry: [] }>();
const dialog = useModalDialog();
const changed = computed(() => props.roles?.length || props.sets?.length || props.updated?.length);
const title = computed(() => {
  if (props.error) return '展柜更新失败';
  if (changed.value) return '展柜已更新';
  return props.sets ? '没有新增角色或配装' : '角色数据无变化';
});
</script>

<template>
  <dialog ref="dialog" class="feedback" aria-labelledby="update-title" @cancel.prevent="emit('close')" @click.self="emit('close')">
    <section>
      <h2 id="update-title">
        <svg viewBox="0 0 24 24" :class="{ failed:error }" aria-hidden="true">
          <circle cx="12" cy="12" r="10"/><path :d="error ? 'M12 6.5v7m0 4v.1' : 'M6.8 12.6 10.1 16 17.6 8.5'"/>
        </svg>
        {{ title }}
      </h2>
      <p v-if="error">{{ error }}</p>
      <dl v-else-if="changed">
        <template v-if="roles?.length"><dt>新增角色 {{ roles.length }} 位</dt><dd>{{ roles.join('、') }}</dd></template>
        <template v-if="updated?.length"><dt>更新角色 {{ updated.length }} 位</dt><dd>{{ updated.join('、') }}</dd></template>
        <template v-if="sets?.length"><dt>新增配装 {{ sets.length }} 套</dt><dd>{{ sets.join('、') }}</dd></template>
      </dl>
      <footer>
        <button v-if="error" type="button" @click="emit('close')">取消</button>
        <button type="button" class="primary" autofocus @click="error ? emit('retry') : emit('close')">{{ error ? '重试' : '知道了' }}</button>
      </footer>
    </section>
  </dialog>
</template>

<style scoped>
.feedback{width:min(342px,calc(100vw - 38px));padding:0;border:1px solid var(--show-line);border-radius:15px;background:#fffef9;color:var(--ink);box-shadow:0 14px 48px #1b382637;font:inherit;font-size:13px;line-height:1.5}
.feedback::backdrop{background:#203b315c;backdrop-filter:blur(2px)}
section{padding:20px}
h2{margin:0;display:flex;align-items:center;gap:8px;font-size:16px;font-weight:600}
svg{width:22px;height:22px;stroke:var(--green);stroke-width:1.75;stroke-linecap:round;stroke-linejoin:round;fill:#eaf4e9}
svg.failed{stroke:#ab5736;fill:#f8ede7}
dl{display:grid;grid-template-columns:auto 1fr;gap:9px 12px;margin:16px 0 0}
p,dt{color:var(--show-muted)}
dd{margin:0;text-align:right;font-weight:500;text-wrap:pretty}
footer{display:flex;justify-content:flex-end;gap:10px;margin-top:20px}
button{min-height:38px;min-width:78px;padding:0 14px;border:0;border-radius:8px;background:#eef2e9;color:var(--green);cursor:pointer;font:inherit;font-weight:550}
.primary{color:#fffef9;background:var(--green)}
@media(pointer:coarse){button{min-height:44px}}
</style>

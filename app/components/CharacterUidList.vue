<script setup lang="ts">
import type { RouteLocationRaw } from 'vue-router';

defineProps<{
  accounts: { uid: string; nickname?: string }[];
  target: (uid: string) => RouteLocationRaw;
  showUidLabel?: boolean;
  managing?: boolean;
  busy?: boolean;
}>();
const emit = defineEmits<{ remove: [uid: string] }>();
</script>

<template>
  <ul class="uid-list">
    <li v-for="account in accounts" :key="account.uid">
      <NuxtLink class="uid-link" :to="target(account.uid)"
        :aria-label="'查看'+(account.nickname ? account.nickname+'的' : '')+(showUidLabel ? '展柜角色' : '角色面板')+'，UID '+account.uid">
        <span class="nickname" dir="auto">{{ account.nickname ?? '—' }}</span>
        <span class="uid-number">{{ showUidLabel ? 'UID ' : '' }}{{ account.uid }}</span>
        <svg v-if="!managing" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg>
      </NuxtLink>
      <button v-if="managing" type="button" class="remove" :disabled="busy"
        :aria-label="'移除'+(account.nickname ?? '')+'，UID '+account.uid" @click="emit('remove', account.uid)">
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M8 12h8"/></svg>
      </button>
    </li>
  </ul>
</template>

<style scoped>
.uid-list{list-style:none;margin:0;padding:0;overflow:hidden;background:var(--detail-card-bg);border:1px solid #dedfd8;border-radius:11px}
.uid-list li{display:flex;position:relative;height:54px}
.uid-list li+li::before{content:"";position:absolute;inset:0 16px auto;height:1px;background:#e9e9e3;pointer-events:none}
.uid-link{flex:1;min-width:0;display:flex;align-items:center;gap:10px;padding:0 13px 0 16px}
.uid-link:has(+.remove){padding-right:0}
.uid-list :focus-visible{outline-offset:-3px;border-radius:8px}
.nickname{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:15px;line-height:22px;font-weight:550;color:var(--ink)}
.uid-number{flex:none;white-space:nowrap;font:450 14px/1.45 system-ui,sans-serif;font-variant-numeric:tabular-nums;letter-spacing:.04em;color:#506653}
.uid-list svg{flex:none;width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}
.uid-link svg{color:#668270}
.uid-link:hover svg{color:var(--green);transform:translateX(2px)}
.remove{padding:0;border:0;background:transparent;min-width:44px;min-height:44px;display:grid;place-items:center;color:#a04b3d}
.remove svg{width:18px;height:18px}
@container(max-width:320px){
  .uid-link{padding-inline:13px 9px;gap:6px}
  .nickname{font-size:14px}
  .uid-number{font-size:13px}
}
@container(max-width:280px){
  .uid-link{padding-inline:11px 7px;gap:4px}
  .uid-number{letter-spacing:.015em}
}
</style>

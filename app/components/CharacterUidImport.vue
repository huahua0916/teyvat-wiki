<script setup lang="ts">
import type { CharacterInput } from '~/domain/my-characters';
import type { CharacterShowcaseResult } from '~/domain/character-showcase';
import { readPublicShowcase, StaticShowcaseError } from '~/services/public-showcase';

const props = defineProps<{
  uid?: string;
  nickname?: string;
  disabled: boolean;
  hasShowcase?: (uid: string) => boolean;
  save: (uid: string, items: CharacterInput[]) => Promise<void>;
}>();
const emit = defineEmits<{open: [uid: string]}>();
const api = useRuntimeConfig().app.baseURL.replace(/\/$/, '') + '/api/showcase';
const input = ref('');
const uidInput = ref<HTMLInputElement>();
const busy = ref(false);
const error = ref('');
const offlineUid = ref('');
const pasted = ref('');
let request: AbortController | undefined;

watch(input, () => { offlineUid.value = ''; pasted.value = ''; error.value = ''; });
onBeforeUnmount(() => request?.abort());

async function readPasted(uid: string) {
  if (pasted.value.length > 4_000_000) throw new Error('展柜数据过大，请检查粘贴的内容。');
  let raw;
  try { raw = JSON.parse(pasted.value); }
  catch { throw new Error('请粘贴完整的展柜 JSON 数据。'); }
  if (String(raw?.uid) !== uid) throw new Error('展柜数据与输入的 UID 不一致。');
  const { normalizeShowcase } = await import('~/domain/normalize-showcase');
  return normalizeShowcase(raw, uid);
}
async function lookup() {
  if (busy.value || props.disabled) return;
  const uid = props.uid || input.value.trim();
  if (!/^\d{9,10}$/.test(uid)) {
    error.value = '请输入 9 或 10 位数字 UID。';
    uidInput.value?.focus();
    return;
  }
  error.value = '';
  if (!props.uid && props.hasShowcase?.(uid)) {
    emit('open', uid);
    return;
  }
  busy.value = true;
  const controller = new AbortController();
  request = controller;
  try {
    const data: CharacterShowcaseResult = offlineUid.value === uid
      ? await readPasted(uid) : await readPublicShowcase(api, uid, controller.signal);
    if (controller.signal.aborted) return;
    const items = data.members.flatMap(member => member.gear ? [{id:member.id, plans:[], showcase:member.gear}] : []);
    if (!items.length) throw new Error('未取得公开角色详情。请在游戏展柜中放入角色并开启「显示角色详情」。');
    await props.save(uid, items);
    if (controller.signal.aborted) return;
    pasted.value = '';
    offlineUid.value = '';
    if (!props.uid) emit('open', uid);
  } catch (e) {
    if (controller.signal.aborted) return;
    if (e instanceof StaticShowcaseError) offlineUid.value = uid;
    else error.value = e instanceof TypeError ? '连接失败，请重试。' : (e as Error).message;
  } finally { busy.value = false; }
}
defineExpose({lookup});
</script>

<template>
  <form :class="uid ? 'refresh-form' : 'import-form'" @submit.prevent="lookup">
    <header v-if="uid" class="uid-header">
      <h1><span dir="auto">{{ nickname }}</span><small>UID <span>{{ uid }}</span></small></h1>
      <button v-if="!offlineUid" type="submit" class="refresh" :disabled="busy || disabled" :aria-busy="busy" :aria-label="'更新 UID '+uid+' 的展柜'">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 10a8 8 0 0 0-14-4L3 9m0-6v6h6m-5 5a8 8 0 0 0 14 4l3-3m0 6v-6h-6"/></svg>{{ busy ? '更新中' : '更新' }}
      </button>
    </header>
    <div v-else class="uid-input">
      <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="7.5"/><path d="m16 16 5 5"/></svg>
      <input id="showcase-uid" ref="uidInput" v-model.trim="input" aria-label="游戏 UID" inputmode="numeric" enterkeyhint="search" maxlength="10" placeholder="输入 UID" autocomplete="off" :readonly="busy">
      <button v-if="!offlineUid" type="submit" :disabled="disabled || busy" :aria-busy="busy">{{ busy ? '查询中…' : '查看面板' }}</button>
    </div>
    <div v-if="offlineUid" class="offline">
      <p>当前站点支持手动导入公开展柜数据。</p>
      <a :href="'https://enka.network/api/uid/'+offlineUid" target="_blank" rel="noopener noreferrer">打开公开展柜数据 ↗</a>
      <label for="showcase-json">展柜数据</label>
      <textarea id="showcase-json" v-model="pasted" rows="4" placeholder="粘贴完整 JSON 数据" :readonly="busy" spellcheck="false"/>
    </div>
    <p v-if="error" class="failure" role="alert">{{ error }}</p>
    <button v-if="offlineUid" class="submit" :disabled="disabled || busy || !pasted.trim()">{{ busy ? '正在读取…' : '读取并保存' }}</button>
  </form>
</template>

<style scoped>
.uid-header{
  display:flex;align-items:center;justify-content:space-between;gap:11px;
  min-height:64px;padding:9px clamp(9px,3.25cqi,14px);border:1px solid var(--show-line);border-radius:10px;background:var(--detail-card-bg);
}
.uid-header h1{display:flex;align-items:center;gap:12px;min-width:0;margin:0;color:#233e33;font:inherit;font-size:18px;line-height:24px;font-weight:650;letter-spacing:.025em}
.uid-header h1>span{overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.uid-header small{
  flex:none;display:flex;align-items:baseline;gap:6px;padding-left:12px;border-left:1px solid #c8d3c2;
  color:#5a705e;font-size:11.5px;font-weight:400;line-height:18px;letter-spacing:.055em;white-space:nowrap;
}
.uid-header small span{font-size:12.5px;letter-spacing:.04em}
.refresh{
  position:relative;flex:none;display:inline-flex;align-items:center;justify-content:center;gap:5px;
  min-height:32px;padding:3px 12px;border-radius:7px;background:var(--green);color:#fffef9;font-size:13px;font-weight:500;
}
.refresh:enabled:hover{background:#345746}
.refresh::after{content:"";position:absolute;inset:-6px 0}
.refresh svg{width:14px;height:14px;stroke:currentColor;stroke-width:1.8;fill:none;stroke-linecap:round;stroke-linejoin:round}
@media(prefers-reduced-motion:no-preference){
  .refresh[aria-busy="true"] svg{animation:refresh-turn 1.1s linear infinite}
}
@keyframes refresh-turn{to{transform:rotate(360deg)}}
@container(max-width:370px){
  .uid-header{gap:8px}
  .uid-header h1{display:block}
  .uid-header h1>span{display:block}
  .uid-header small{margin-top:2px;padding:0;border:0}
}
@container(max-width:320px){
  .uid-header small{font-size:11px;gap:4px}
  .uid-header small span{font-size:12px;letter-spacing:.01em}
  .refresh{padding-inline:9px}
}
.uid-input{display:flex;align-items:center;gap:10px;padding:4px 4px 4px 14px;background:var(--detail-card-bg);border:1px solid #a5b6a5;border-radius:10px}
.uid-input:focus-within{border-color:var(--green);box-shadow:0 0 0 3px #3e655315}
.uid-input svg{width:18px;height:18px;flex:none;fill:none;stroke:#617b68;stroke-width:1.7;stroke-linecap:round}
.uid-input input{flex:1;min-width:0;height:42px;padding:0;border:0;outline:0;background:transparent;color:var(--ink);font:500 16px/1.4 system-ui,sans-serif;letter-spacing:.035em}
.uid-input input::placeholder{color:#68786b;font-size:14px;font-weight:400;letter-spacing:.015em}
.uid-input button{min-height:44px;padding:0 18px;border:0;border-radius:7px;background:var(--green);color:#fffef9;font-size:14px;font-weight:550;letter-spacing:.025em;white-space:nowrap}
.uid-input button:enabled:hover{background:#345646}
.uid-input button:enabled:active{background:#284638}
@container(max-width:320px){.uid-input{gap:7px;padding-left:10px}.uid-input button{padding-inline:12px}}
.offline{display:grid;gap:8px}
label{font-size:14px;font-weight:550}
textarea{box-sizing:border-box;width:100%;padding:9px 10px;border:1px solid var(--show-line);border-radius:7px;background:var(--show-card);color:inherit;font:inherit;resize:vertical}
p,.offline a{margin:0;font-size:12px;color:var(--show-muted)}.offline a{color:var(--green)}.offline{margin-top:10px}.failure{color:#993f35;margin-top:5px}
.submit{width:100%;margin-top:5px;min-height:44px;border:1px solid #c5d3bf;border-radius:8px;color:#405642;background:#e2ebdc;font:inherit;cursor:pointer}.submit:hover:enabled{background:#d6e3ce}
</style>
